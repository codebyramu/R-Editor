/**
 * Zero-dependency incremental EBML / WebM demuxer using Blob.slice().
 * Extracts WebCodecs VideoDecoder/AudioDecoder configs (VP8, VP9, AV1, Opus, Vorbis)
 * and Cluster SimpleBlock/BlockGroup sample tables in the exact format used by Mp4VideoCursor.
 */

function readEbmlId(bytes, pos, limit) {
  if (pos >= limit) return null;
  const b0 = bytes[pos];
  if (b0 === 0) return null;
  let width = 1;
  let mask = 0x80;
  while (width <= 4 && (b0 & mask) === 0) {
    mask >>= 1;
    width += 1;
  }
  if (width > 4 || pos + width > limit) return null;
  let id = 0;
  for (let i = 0; i < width; i += 1) {
    id = (id * 256) + bytes[pos + i];
  }
  return { id, len: width };
}

function readEbmlVint(bytes, pos, limit) {
  if (pos >= limit) return null;
  const b0 = bytes[pos];
  if (b0 === 0) return null;
  let width = 1;
  let mask = 0x80;
  while (width <= 8 && (b0 & mask) === 0) {
    mask >>= 1;
    width += 1;
  }
  if (width > 8 || pos + width > limit) return null;
  let val = BigInt(b0 & (mask - 1));
  let allOnes = (b0 & (mask - 1)) === (mask - 1);
  for (let i = 1; i < width; i += 1) {
    const b = bytes[pos + i];
    if (b !== 0xff) allOnes = false;
    val = (val << 8n) | BigInt(b);
  }
  return { value: allOnes ? null : Number(val), len: width };
}

function readUintBe(bytes, pos, len) {
  let v = 0;
  for (let i = 0; i < len; i += 1) v = v * 256 + bytes[pos + i];
  return v;
}

function readFloatBe(bytes, pos, len) {
  const view = new DataView(bytes.buffer, bytes.byteOffset + pos, len);
  if (len === 4) return view.getFloat32(0, false);
  if (len === 8) return view.getFloat64(0, false);
  return 0;
}

function readAscii(bytes, pos, len) {
  let out = '';
  for (let i = 0; i < len; i += 1) {
    const c = bytes[pos + i];
    if (c === 0) break;
    out += String.fromCharCode(c);
  }
  return out;
}

function parseTrackEntries(bytes, start, end) {
  const entries = [];
  let pos = start;
  while (pos < end) {
    const elId = readEbmlId(bytes, pos, end);
    if (!elId) break;
    const sz = readEbmlVint(bytes, pos + elId.len, end);
    if (!sz || sz.value === null) break;
    const pStart = pos + elId.len + sz.len;
    const pEnd = Math.min(end, pStart + sz.value);
    if (elId.id === 0xae) {
      // TrackEntry
      const entry = {
        trackNumber: 0,
        trackType: 0,
        codecId: '',
        codecPrivate: null,
        width: 0,
        height: 0,
        sampleRate: 48000,
        channels: 2,
      };
      let tp = pStart;
      while (tp < pEnd) {
        const subId = readEbmlId(bytes, tp, pEnd);
        if (!subId) break;
        const subSz = readEbmlVint(bytes, tp + subId.len, pEnd);
        if (!subSz || subSz.value === null) break;
        const sp = tp + subId.len + subSz.len;
        const se = Math.min(pEnd, sp + subSz.value);
        if (subId.id === 0xd7) entry.trackNumber = readUintBe(bytes, sp, se - sp);
        else if (subId.id === 0x83) entry.trackType = readUintBe(bytes, sp, se - sp);
        else if (subId.id === 0x86) entry.codecId = readAscii(bytes, sp, se - sp);
        else if (subId.id === 0x63a2) entry.codecPrivate = bytes.slice(sp, se);
        else if (subId.id === 0xe0 || subId.id === 0xe1) {
          let vp = sp;
          while (vp < se) {
            const vid = readEbmlId(bytes, vp, se);
            if (!vid) break;
            const vsz = readEbmlVint(bytes, vp + vid.len, se);
            if (!vsz || vsz.value === null) break;
            const vsp = vp + vid.len + vsz.len;
            const vse = Math.min(se, vsp + vsz.value);
            if (vid.id === 0xb0) entry.width = readUintBe(bytes, vsp, vse - vsp);
            else if (vid.id === 0xba) entry.height = readUintBe(bytes, vsp, vse - vsp);
            else if (vid.id === 0xb5) entry.sampleRate = readFloatBe(bytes, vsp, vse - vsp) || 48000;
            else if (vid.id === 0x9f) entry.channels = readUintBe(bytes, vsp, vse - vsp) || 2;
            vp = vse;
          }
        }
        tp = se;
      }
      entries.push(entry);
    }
    pos = pEnd;
  }
  return entries;
}

function buildTrackMeta(entry) {
  if (entry.trackType === 1) {
    let codec = null;
    if (entry.codecId === 'V_VP8') codec = 'vp8';
    else if (entry.codecId === 'V_VP9') codec = 'vp09.00.10.08';
    else if (entry.codecId === 'V_AV1') codec = 'av01.0.04M.08';
    if (!codec || !entry.width || !entry.height) return null;
    const config = { codec, codedWidth: entry.width, codedHeight: entry.height };
    if (entry.codecPrivate?.length && entry.codecId !== 'V_VP8') config.description = entry.codecPrivate;
    return { kind: 'video', trackId: entry.trackNumber, isWebm: true, config, samples: [] };
  }
  if (entry.trackType === 2) {
    let codec = null;
    if (entry.codecId === 'A_OPUS') codec = 'opus';
    else if (entry.codecId === 'A_VORBIS') codec = 'vorbis';
    if (!codec) return null;
    const config = {
      codec,
      sampleRate: Math.round(entry.sampleRate || 48000),
      numberOfChannels: entry.channels || 2,
    };
    if (entry.codecPrivate?.length) config.description = entry.codecPrivate;
    return { kind: 'audio', trackId: entry.trackNumber, isWebm: true, config, samples: [] };
  }
  return null;
}

function parseClusterBytes(bytes, clusterPayloadFileOffset, timecodeScaleNs, trackMap) {
  let clusterTimecode = 0;
  let pos = 0;
  const end = bytes.length;

  const pushBlockSamples = (blockBytes, blockPayloadFileOffset, isSimpleBlock) => {
    const tn = readEbmlVint(blockBytes, 0, blockBytes.length);
    if (!tn || tn.value === null || tn.len + 3 > blockBytes.length) return;
    const track = trackMap.get(tn.value);
    if (!track) return;

    const p = tn.len;
    const relTime = (blockBytes[p] << 8) | blockBytes[p + 1];
    const relSigned = relTime >= 0x8000 ? relTime - 0x10000 : relTime;
    const flags = blockBytes[p + 2];
    const lacing = (flags >> 1) & 0x03;
    const isSync = track.kind === 'audio' ? true : (isSimpleBlock && (flags & 0x80) !== 0);
    const ptsUs = Math.round((clusterTimecode + relSigned) * (timecodeScaleNs / 1000));
    const headerLen = p + 3;
    const dataOffset = blockPayloadFileOffset + headerLen;
    const dataSize = blockBytes.length - headerLen;
    if (dataSize <= 0) return;

    if (lacing === 0) {
      track.samples.push({
        offset: dataOffset,
        size: dataSize,
        ptsUs,
        dtsUs: ptsUs,
        durUs: track.kind === 'video' ? 33_333 : 20_000,
        isSync,
      });
    } else if (lacing === 2) {
      // Fixed-size lacing
      const frameCount = blockBytes[headerLen] + 1;
      const payloadStart = headerLen + 1;
      const frameSize = Math.floor((blockBytes.length - payloadStart) / Math.max(1, frameCount));
      if (frameSize > 0) {
        for (let i = 0; i < frameCount; i += 1) {
          track.samples.push({
            offset: blockPayloadFileOffset + payloadStart + i * frameSize,
            size: frameSize,
            ptsUs: ptsUs + i * 20_000,
            dtsUs: ptsUs + i * 20_000,
            durUs: 20_000,
            isSync: i === 0 ? isSync : (track.kind === 'audio'),
          });
        }
      }
    } else {
      // Xiph / EBML laced audio packet fallback: emit whole slice if single-packet compatible or parse sizes
      let lp = headerLen + 1;
      const numFrames = blockBytes[headerLen] + 1;
      const sizes = [];
      let sum = 0;
      let ok = true;
      for (let i = 0; i < numFrames - 1 && ok; i += 1) {
        if (lacing === 1) {
          let s = 0;
          while (lp < blockBytes.length) {
            const b = blockBytes[lp++];
            s += b;
            if (b !== 255) break;
          }
          sizes.push(s);
          sum += s;
        } else {
          const v = readEbmlVint(blockBytes, lp, blockBytes.length);
          if (!v || v.value === null) { ok = false; break; }
          lp += v.len;
          let frameSz = v.value;
          if (i > 0) {
            const bias = Math.pow(2, 7 * v.len - 1) - 1;
            frameSz = sizes[i - 1] + (v.value - bias);
          }
          sizes.push(frameSz);
          sum += frameSz;
        }
      }
      if (ok && blockBytes.length - lp - sum > 0) {
        sizes.push(blockBytes.length - lp - sum);
        let fOff = blockPayloadFileOffset + lp;
        for (let i = 0; i < sizes.length; i += 1) {
          if (sizes[i] > 0) {
            track.samples.push({
              offset: fOff,
              size: sizes[i],
              ptsUs: ptsUs + i * 20_000,
              dtsUs: ptsUs + i * 20_000,
              durUs: 20_000,
              isSync: i === 0 ? isSync : (track.kind === 'audio'),
            });
            fOff += sizes[i];
          }
        }
      }
    }
  };

  while (pos < end) {
    const idRes = readEbmlId(bytes, pos, end);
    if (!idRes) break;
    const szRes = readEbmlVint(bytes, pos + idRes.len, end);
    if (!szRes || szRes.value === null) break;
    const pStart = pos + idRes.len + szRes.len;
    const pEnd = Math.min(end, pStart + szRes.value);
    if (idRes.id === 0x1f43b675) {
      return pos;
    }
    if (idRes.id === 0xe7) {
      clusterTimecode = readUintBe(bytes, pStart, pEnd - pStart);
    } else if (idRes.id === 0xa3) {
      pushBlockSamples(bytes.subarray(pStart, pEnd), clusterPayloadFileOffset + pStart, true);
    } else if (idRes.id === 0xa0) {
      let gp = pStart;
      let groupDuration = null;
      let hadRef = false;
      while (gp < pEnd) {
        const gid = readEbmlId(bytes, gp, pEnd);
        if (!gid) break;
        const gsz = readEbmlVint(bytes, gp + gid.len, pEnd);
        if (!gsz || gsz.value === null) break;
        const gsp = gp + gid.len + gsz.len;
        const gse = Math.min(pEnd, gsp + gsz.value);
        if (gid.id === 0x9b) groupDuration = readUintBe(bytes, gsp, gse - gsp);
        else if (gid.id === 0xfb) hadRef = true;
        else if (gid.id === 0xa1) {
          pushBlockSamples(bytes.subarray(gsp, gse), clusterPayloadFileOffset + gsp, !hadRef);
        }
        gp = gse;
      }
      if (groupDuration !== null) {
        for (const t of trackMap.values()) {
          if (t.samples.length) t.samples[t.samples.length - 1].durUs = Math.max(1000, Math.round(groupDuration * (timecodeScaleNs / 1000)));
        }
      }
    }
    pos = pEnd;
  }
}

export async function parseWebmTracks(blob, opts = {}) {
  if (!blob || blob.size < 32) return null;
  const maxEndSec = Number.isFinite(opts.maxEndSec) ? opts.maxEndSec : Infinity;
  const deadline = performance.now() + (opts.deadlineMs || 30000);
  const head = new Uint8Array(await blob.slice(0, Math.min(64, blob.size)).arrayBuffer());
  if (head[0] !== 0x1a || head[1] !== 0x45 || head[2] !== 0xdf || head[3] !== 0xa3) return null;

  const ebmlSz = readEbmlVint(head, 4, head.length);
  if (!ebmlSz || ebmlSz.value === null) return null;
  let pos = 4 + ebmlSz.len + ebmlSz.value;

  const segHdr = new Uint8Array(await blob.slice(pos, Math.min(pos + 16, blob.size)).arrayBuffer());
  const segId = readEbmlId(segHdr, 0, segHdr.length);
  if (!segId || segId.id !== 0x18538067) return null;
  const segSz = readEbmlVint(segHdr, segId.len, segHdr.length);
  if (!segSz) return null;
  pos += segId.len + segSz.len;
  const segEnd = segSz.value !== null ? Math.min(blob.size, pos + segSz.value) : blob.size;

  let timecodeScaleNs = 1_000_000;
  const trackMap = new Map();
  let firstPtsUs = null;
  const maxEndUs = Number.isFinite(maxEndSec) ? (maxEndSec + 10) * 1_000_000 : Infinity;

  while (pos + 4 < segEnd) {
    if (performance.now() > deadline && trackMap.size > 0) break;
    const probe = new Uint8Array(await blob.slice(pos, Math.min(pos + 16, segEnd)).arrayBuffer());
    const elId = readEbmlId(probe, 0, probe.length);
    if (!elId) break;
    const elSz = readEbmlVint(probe, elId.len, probe.length);
    if (!elSz) break;
    const pStart = pos + elId.len + elSz.len;

    if (elSz.value === null) {
      // Unknown-size Cluster (e.g. live MediaRecorder WebM): stop scan if past maxEndUs or advance into it up to next Cluster/EOF
      if (elId.id !== 0x1f43b675) break;
      const chunkLen = Math.min(16 * 1024 * 1024, segEnd - pStart);
      const chunkBytes = new Uint8Array(await blob.slice(pStart, pStart + chunkLen).arrayBuffer());
      parseClusterBytes(chunkBytes, pStart, timecodeScaleNs, trackMap);
      break;
    }

    const pEnd = Math.min(segEnd, pStart + elSz.value);
    if (elId.id === 0x1549a966) {
      // Info
      const infoBytes = new Uint8Array(await blob.slice(pStart, pEnd).arrayBuffer());
      let ip = 0;
      while (ip < infoBytes.length) {
        const iid = readEbmlId(infoBytes, ip, infoBytes.length);
        if (!iid) break;
        const isz = readEbmlVint(infoBytes, ip + iid.len, infoBytes.length);
        if (!isz || isz.value === null) break;
        const isp = ip + iid.len + isz.len;
        const ise = Math.min(infoBytes.length, isp + isz.value);
        if (iid.id === 0x2ad7b1) timecodeScaleNs = readUintBe(infoBytes, isp, ise - isp) || 1_000_000;
        ip = ise;
      }
    } else if (elId.id === 0x1654ae6b) {
      // Tracks
      const trBytes = new Uint8Array(await blob.slice(pStart, pEnd).arrayBuffer());
      const entries = parseTrackEntries(trBytes, 0, trBytes.length);
      for (const e of entries) {
        const meta = buildTrackMeta(e);
        if (meta) trackMap.set(meta.trackId, meta);
      }
    } else if (elId.id === 0x1f43b675 && trackMap.size > 0) {
      // Cluster
      const cBytes = new Uint8Array(await blob.slice(pStart, pEnd).arrayBuffer());
      parseClusterBytes(cBytes, pStart, timecodeScaleNs, trackMap);
      const vid = [...trackMap.values()].find((t) => t.kind === 'video' && t.samples.length > 0);
      if (vid) {
        if (firstPtsUs === null) firstPtsUs = vid.samples[0].ptsUs;
        if (Number.isFinite(maxEndUs) && vid.samples[vid.samples.length - 1].ptsUs - firstPtsUs >= maxEndUs) {
          break;
        }
      }
    }
    pos = pEnd;
  }

  const tracks = [...trackMap.values()];
  for (const track of tracks) {
    if (!track.samples.length) continue;
    track.samples.sort((a, b) => a.ptsUs - b.ptsUs);
    const minPts = track.samples[0].ptsUs;
    if (minPts > 500_000 || minPts < 0) {
      for (const s of track.samples) {
        s.ptsUs -= minPts;
        s.dtsUs -= minPts;
      }
    }
    for (let i = 0; i < track.samples.length - 1; i += 1) {
      const delta = track.samples[i + 1].ptsUs - track.samples[i].ptsUs;
      if (delta > 0 && delta < 1_000_000) track.samples[i].durUs = delta;
    }
  }

  const video = tracks.find((t) => t.kind === 'video' && t.samples.length > 0) || null;
  const audio = tracks.find((t) => t.kind === 'audio' && t.samples.length > 0) || null;
  return video || audio ? { video, audio } : null;
}
