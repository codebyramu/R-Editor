/**
 * Zero-dependency incremental ISOBMFF MP4 / Fragmented MP4 demuxer using Blob.slice().
 * Extracts WebCodecs VideoDecoder/AudioDecoder configs and compressed sample tables
 * without loading entire multi-GB files into memory.
 */

function readFourCC(bytes, off) {
  return String.fromCharCode(bytes[off], bytes[off + 1], bytes[off + 2], bytes[off + 3]);
}

function u64(view, off) {
  const hi = view.getUint32(off, false);
  const lo = view.getUint32(off + 4, false);
  return hi * 4294967296 + lo;
}

function hex2(n) {
  return (n & 0xff).toString(16).padStart(2, '0');
}

function iterBoxes(bytes, start, end) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const out = [];
  let pos = start;
  while (pos + 8 <= end) {
    let size = view.getUint32(pos, false);
    const type = readFourCC(bytes, pos + 4);
    let headSize = 8;
    if (size === 1) {
      if (pos + 16 > end) break;
      size = u64(view, pos + 8);
      headSize = 16;
    } else if (size === 0) {
      size = end - pos;
    }
    if (size < headSize || pos + size > end) break;
    out.push({ type, start: pos, payloadStart: pos + headSize, end: pos + size });
    pos += size;
  }
  return out;
}

function findBox(bytes, start, end, targetType) {
  return iterBoxes(bytes, start, end).find((b) => b.type === targetType) || null;
}

function readDescriptorLen(bytes, posRef) {
  let len = 0;
  for (let i = 0; i < 4 && posRef.pos < bytes.length; i += 1) {
    const b = bytes[posRef.pos++];
    len = (len << 7) | (b & 0x7f);
    if ((b & 0x80) === 0) break;
  }
  return len;
}

function parseEsds(bytes, start, end) {
  // FullBox (4 bytes version/flags) then descriptors
  let pos = start + 4;
  let objectTypeIndication = 0x40;
  let asc = null;
  while (pos + 2 < end) {
    const tag = bytes[pos++];
    const ref = { pos };
    const len = readDescriptorLen(bytes, ref);
    pos = ref.pos;
    if (tag === 0x03) {
      pos += 2; // ES_ID
      const flags = bytes[pos++];
      if (flags & 0x80) pos += 2;
      if (flags & 0x40) pos += 1 + bytes[pos];
      if (flags & 0x20) pos += 2;
    } else if (tag === 0x04) {
      objectTypeIndication = bytes[pos];
      pos += 13; // DecoderConfigDescriptor fixed body before sub-descriptors
    } else if (tag === 0x05) {
      asc = bytes.slice(pos, Math.min(end, pos + len));
      break;
    } else {
      pos += len;
    }
  }
  const aot = asc && asc.length > 0 ? (asc[0] >> 3) & 0x1f : 2;
  const codec = objectTypeIndication === 0x40 ? `mp4a.40.${aot || 2}` : `mp4a.${hex2(objectTypeIndication)}`;
  return { codec, description: asc };
}

function parseStsd(bytes, payloadStart, end) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (payloadStart + 8 > end) return null;
  const entries = iterBoxes(bytes, payloadStart + 8, end);
  if (entries.length === 0) return null;
  const entry = entries[0];
  const type = entry.type;

  if (type === 'avc1' || type === 'avc3' || type === 'hvc1' || type === 'hev1' || type === 'vp09' || type === 'av01') {
    const width = view.getUint16(entry.payloadStart + 24, false);
    const height = view.getUint16(entry.payloadStart + 26, false);
    const subStart = entry.payloadStart + 78;
    const subBoxes = subStart < entry.end ? iterBoxes(bytes, subStart, entry.end) : [];

    if (type === 'avc1' || type === 'avc3') {
      const avcC = subBoxes.find((b) => b.type === 'avcC');
      if (!avcC) return null;
      const desc = bytes.slice(avcC.payloadStart, avcC.end);
      const codec = `avc1.${hex2(desc[1])}${hex2(desc[2])}${hex2(desc[3])}`;
      return { kind: 'video', config: { codec, codedWidth: width, codedHeight: height, description: desc } };
    }
    if (type === 'hvc1' || type === 'hev1') {
      const hvcC = subBoxes.find((b) => b.type === 'hvcC');
      if (!hvcC) return null;
      const desc = bytes.slice(hvcC.payloadStart, hvcC.end);
      return { kind: 'video', config: { codec: `${type}.1.6.L93.B0`, codedWidth: width, codedHeight: height, description: desc } };
    }
    if (type === 'vp09') {
      const vpcC = subBoxes.find((b) => b.type === 'vpcC');
      const desc = vpcC ? bytes.slice(vpcC.payloadStart, vpcC.end) : undefined;
      const prof = desc && desc.length >= 7 ? hex2(desc[4]) : '00';
      const lvl = desc && desc.length >= 7 ? hex2(desc[5]) : '10';
      const bit = desc && desc.length >= 7 ? hex2((desc[6] >> 4) & 0x0f) : '08';
      return { kind: 'video', config: { codec: `vp09.${prof}.${lvl}.${bit}`, codedWidth: width, codedHeight: height, description: desc } };
    }
    if (type === 'av01') {
      const av1C = subBoxes.find((b) => b.type === 'av1C');
      const desc = av1C ? bytes.slice(av1C.payloadStart, av1C.end) : undefined;
      const seq = desc && desc.length >= 3 ? desc[1] : 0;
      const prof = (seq >> 5) & 0x07;
      const lvl = hex2(seq & 0x1f);
      return { kind: 'video', config: { codec: `av01.${prof}.${lvl}M.08`, codedWidth: width, codedHeight: height, description: desc } };
    }
  }

  if (type === 'mp4a' || type === 'Opus') {
    const channelCount = view.getUint16(entry.payloadStart + 16, false) || 2;
    const sampleRate = view.getUint16(entry.payloadStart + 24, false) || 48000;
    const subStart = entry.payloadStart + 28;
    const subBoxes = subStart < entry.end ? iterBoxes(bytes, subStart, entry.end) : [];
    if (type === 'mp4a') {
      const esds = subBoxes.find((b) => b.type === 'esds');
      const parsed = esds ? parseEsds(bytes, esds.payloadStart, esds.end) : { codec: 'mp4a.40.2', description: null };
      const config = { codec: parsed.codec, sampleRate, numberOfChannels: channelCount };
      if (parsed.description && parsed.description.length > 0) config.description = parsed.description;
      return { kind: 'audio', config };
    }
    const dOps = subBoxes.find((b) => b.type === 'dOps');
    const config = { codec: 'opus', sampleRate: 48000, numberOfChannels: channelCount };
    if (dOps) config.description = bytes.slice(dOps.payloadStart, dOps.end);
    return { kind: 'audio', config };
  }

  return null;
}

function parseTrack(moovBytes, trakBox, maxEndSec = Infinity) {
  const view = new DataView(moovBytes.buffer, moovBytes.byteOffset, moovBytes.byteLength);
  const tkhd = findBox(moovBytes, trakBox.payloadStart, trakBox.end, 'tkhd');
  const mdia = findBox(moovBytes, trakBox.payloadStart, trakBox.end, 'mdia');
  if (!tkhd || !mdia) return null;

  const tkhdVer = moovBytes[tkhd.payloadStart];
  const trackId = view.getUint32(tkhd.payloadStart + (tkhdVer === 1 ? 20 : 12), false);

  const mdhd = findBox(moovBytes, mdia.payloadStart, mdia.end, 'mdhd');
  const hdlr = findBox(moovBytes, mdia.payloadStart, mdia.end, 'hdlr');
  const minf = findBox(moovBytes, mdia.payloadStart, mdia.end, 'minf');
  if (!mdhd || !hdlr || !minf) return null;

  const mdhdVer = moovBytes[mdhd.payloadStart];
  const timescale = view.getUint32(mdhd.payloadStart + (mdhdVer === 1 ? 20 : 12), false) || 1000;
  const handler = readFourCC(moovBytes, hdlr.payloadStart + 8);
  if (handler !== 'vide' && handler !== 'soun') return null;

  const stbl = findBox(moovBytes, minf.payloadStart, minf.end, 'stbl');
  if (!stbl) return null;
  const stsd = findBox(moovBytes, stbl.payloadStart, stbl.end, 'stsd');
  const desc = stsd ? parseStsd(moovBytes, stsd.payloadStart, stsd.end) : null;
  if (!desc) return null;

  const track = {
    trackId,
    kind: handler === 'vide' ? 'video' : 'audio',
    timescale,
    config: desc.config,
    samples: [], // populated either from stbl or moof fragments
  };

  const stsz = findBox(moovBytes, stbl.payloadStart, stbl.end, 'stsz');
  const stts = findBox(moovBytes, stbl.payloadStart, stbl.end, 'stts');
  const stsc = findBox(moovBytes, stbl.payloadStart, stbl.end, 'stsc');
  const stco = findBox(moovBytes, stbl.payloadStart, stbl.end, 'stco');
  const co64 = findBox(moovBytes, stbl.payloadStart, stbl.end, 'co64');
  const ctts = findBox(moovBytes, stbl.payloadStart, stbl.end, 'ctts');
  const stss = findBox(moovBytes, stbl.payloadStart, stbl.end, 'stss');

  const rawSampleCount = stsz ? view.getUint32(stsz.payloadStart + 8, false) : 0;
  if (rawSampleCount > 0 && stts && stsc && (stco || co64)) {
    // Bound sample parsing by maxEndSec (+10s cushion) so multi-hour MP4s index in ~15ms instead of seconds
    const sttsCount = view.getUint32(stts.payloadStart + 4, false);
    const maxTs = Number.isFinite(maxEndSec) ? (maxEndSec + 25) * timescale : Infinity;
    let sampleCount = rawSampleCount;
    if (Number.isFinite(maxTs)) {
      let scanIdx = 0;
      let scanDts = 0;
      for (let i = 0; i < sttsCount && scanIdx < rawSampleCount; i += 1) {
        const cnt = view.getUint32(stts.payloadStart + 8 + i * 8, false);
        const delta = view.getUint32(stts.payloadStart + 12 + i * 8, false);
        if (delta > 0 && scanDts + cnt * delta >= maxTs) {
          const remain = Math.max(1, Math.ceil((maxTs - scanDts) / delta)) + 30;
          sampleCount = Math.min(rawSampleCount, scanIdx + remain);
          break;
        }
        scanDts += cnt * delta;
        scanIdx += cnt;
      }
    }

    const constSize = view.getUint32(stsz.payloadStart + 4, false);
    const sizes = new Uint32Array(sampleCount);
    if (constSize > 0) {
      sizes.fill(constSize);
    } else {
      for (let i = 0; i < sampleCount; i += 1) sizes[i] = view.getUint32(stsz.payloadStart + 12 + i * 4, false);
    }

    const dts = new Float64Array(sampleCount);
    const durs = new Float64Array(sampleCount);
    let idx = 0;
    let curDts = 0;
    for (let i = 0; i < sttsCount && idx < sampleCount; i += 1) {
      const cnt = view.getUint32(stts.payloadStart + 8 + i * 8, false);
      const delta = view.getUint32(stts.payloadStart + 12 + i * 8, false);
      for (let j = 0; j < cnt && idx < sampleCount; j += 1) {
        dts[idx] = curDts;
        durs[idx] = delta;
        curDts += delta;
        idx += 1;
      }
    }

    const pts = new Float64Array(dts);
    if (ctts) {
      const cttsVer = moovBytes[ctts.payloadStart];
      const cttsCount = view.getUint32(ctts.payloadStart + 4, false);
      let cIdx = 0;
      for (let i = 0; i < cttsCount && cIdx < sampleCount; i += 1) {
        const cnt = view.getUint32(ctts.payloadStart + 8 + i * 8, false);
        const cOff = cttsVer === 0
          ? view.getUint32(ctts.payloadStart + 12 + i * 8, false)
          : view.getInt32(ctts.payloadStart + 12 + i * 8, false);
        for (let j = 0; j < cnt && cIdx < sampleCount; j += 1) {
          pts[cIdx] += cOff;
          cIdx += 1;
        }
      }
    }

    const chunkCount = view.getUint32((stco || co64).payloadStart + 4, false);
    const chunkOffsets = new Float64Array(chunkCount);
    if (stco) {
      for (let i = 0; i < chunkCount; i += 1) chunkOffsets[i] = view.getUint32(stco.payloadStart + 8 + i * 4, false);
    } else {
      for (let i = 0; i < chunkCount; i += 1) chunkOffsets[i] = u64(view, co64.payloadStart + 8 + i * 8);
    }

    const stscCount = view.getUint32(stsc.payloadStart + 4, false);
    const stscEntries = [];
    for (let i = 0; i < stscCount; i += 1) {
      stscEntries.push({
        firstChunk: view.getUint32(stsc.payloadStart + 8 + i * 12, false) - 1,
        samplesPerChunk: view.getUint32(stsc.payloadStart + 12 + i * 12, false),
      });
    }

    const offsets = new Float64Array(sampleCount);
    let sIdx = 0;
    for (let c = 0; c < chunkCount && sIdx < sampleCount; c += 1) {
      let spc = 1;
      for (let k = stscEntries.length - 1; k >= 0; k -= 1) {
        if (c >= stscEntries[k].firstChunk) {
          spc = stscEntries[k].samplesPerChunk;
          break;
        }
      }
      let fileOff = chunkOffsets[c];
      for (let s = 0; s < spc && sIdx < sampleCount; s += 1) {
        offsets[sIdx] = fileOff;
        fileOff += sizes[sIdx];
        sIdx += 1;
      }
    }

    const isSync = new Uint8Array(sampleCount);
    if (track.kind === 'audio' || !stss) {
      isSync.fill(1);
    } else {
      const stssCount = view.getUint32(stss.payloadStart + 4, false);
      for (let i = 0; i < stssCount; i += 1) {
        const sNum = view.getUint32(stss.payloadStart + 8 + i * 4, false) - 1;
        if (sNum >= 0 && sNum < sampleCount) isSync[sNum] = 1;
      }
    }

    const usScale = 1_000_000 / timescale;
    const samples = new Array(sampleCount);
    for (let i = 0; i < sampleCount; i += 1) {
      samples[i] = {
        offset: offsets[i],
        size: sizes[i],
        ptsUs: Math.round(pts[i] * usScale),
        dtsUs: Math.round(dts[i] * usScale),
        durUs: Math.max(1, Math.round(durs[i] * usScale)),
        isSync: isSync[i] === 1,
      };
    }
    track.samples = samples;
  }

  return track;
}

function parseTrexDefaults(moovBytes, moovStart, moovEnd) {
  const defaults = new Map();
  const mvex = findBox(moovBytes, moovStart, moovEnd, 'mvex');
  if (!mvex) return defaults;
  const view = new DataView(moovBytes.buffer, moovBytes.byteOffset, moovBytes.byteLength);
  for (const box of iterBoxes(moovBytes, mvex.payloadStart, mvex.end)) {
    if (box.type !== 'trex') continue;
    const trackId = view.getUint32(box.payloadStart + 4, false);
    defaults.set(trackId, {
      dur: view.getUint32(box.payloadStart + 12, false),
      size: view.getUint32(box.payloadStart + 16, false),
      flags: view.getUint32(box.payloadStart + 20, false),
    });
  }
  return defaults;
}

function parseMoof(moofBytes, moofFileStart, trackMap, trexDefaults) {
  const view = new DataView(moofBytes.buffer, moofBytes.byteOffset, moofBytes.byteLength);
  const top = iterBoxes(moofBytes, 8, moofBytes.length);
  for (const box of top) {
    if (box.type !== 'traf') continue;
    const tfhd = findBox(moofBytes, box.payloadStart, box.end, 'tfhd');
    if (!tfhd) continue;
    const tfhdFlags = (moofBytes[tfhd.payloadStart + 1] << 16) | (moofBytes[tfhd.payloadStart + 2] << 8) | moofBytes[tfhd.payloadStart + 3];
    const trackId = view.getUint32(tfhd.payloadStart + 4, false);
    const track = trackMap.get(trackId);
    if (!track) continue;

    const trex = trexDefaults.get(trackId) || { dur: 0, size: 0, flags: 0 };
    let p = tfhd.payloadStart + 8;
    let baseDataOffset = moofFileStart;
    if (tfhdFlags & 0x01) { baseDataOffset = u64(view, p); p += 8; }
    if (tfhdFlags & 0x02) p += 4; // sample_description_index
    const defDur = (tfhdFlags & 0x08) ? (p += 4, view.getUint32(p - 4, false)) : trex.dur;
    const defSize = (tfhdFlags & 0x10) ? (p += 4, view.getUint32(p - 4, false)) : trex.size;
    const defFlags = (tfhdFlags & 0x20) ? (p += 4, view.getUint32(p - 4, false)) : trex.flags;

    const tfdt = findBox(moofBytes, box.payloadStart, box.end, 'tfdt');
    let curDts = 0;
    if (tfdt) {
      const ver = moofBytes[tfdt.payloadStart];
      curDts = ver === 1 ? u64(view, tfdt.payloadStart + 4) : view.getUint32(tfdt.payloadStart + 4, false);
    } else if (track.samples.length > 0) {
      const last = track.samples[track.samples.length - 1];
      curDts = Math.round(((last.dtsUs + last.durUs) * track.timescale) / 1_000_000);
    }

    const usScale = 1_000_000 / track.timescale;
    let runOff = baseDataOffset;
    for (const trun of iterBoxes(moofBytes, box.payloadStart, box.end).filter((b) => b.type === 'trun')) {
      const trunVer = moofBytes[trun.payloadStart];
      const trunFlags = (moofBytes[trun.payloadStart + 1] << 16) | (moofBytes[trun.payloadStart + 2] << 8) | moofBytes[trun.payloadStart + 3];
      const count = view.getUint32(trun.payloadStart + 4, false);
      let tp = trun.payloadStart + 8;
      if (trunFlags & 0x01) {
        runOff = baseDataOffset + view.getInt32(tp, false);
        tp += 4;
      }
      const firstFlags = (trunFlags & 0x04) ? (tp += 4, view.getUint32(tp - 4, false)) : null;

      for (let i = 0; i < count; i += 1) {
        const dur = (trunFlags & 0x100) ? (tp += 4, view.getUint32(tp - 4, false)) : defDur;
        const size = (trunFlags & 0x200) ? (tp += 4, view.getUint32(tp - 4, false)) : defSize;
        const sFlags = (trunFlags & 0x400)
          ? (tp += 4, view.getUint32(tp - 4, false))
          : (i === 0 && firstFlags !== null ? firstFlags : defFlags);
        const ctsOff = (trunFlags & 0x800)
          ? (tp += 4, trunVer === 0 ? view.getUint32(tp - 4, false) : view.getInt32(tp - 4, false))
          : 0;
        const dependsOn = (sFlags >>> 24) & 0x03;
        const isNonSyncFlag = (sFlags >>> 16) & 0x01;
        const isSync = track.kind === 'audio'
          ? true
          : (dependsOn === 2 || (dependsOn === 0 && isNonSyncFlag === 0));
        if (size > 0) {
          track.samples.push({
            offset: runOff,
            size,
            ptsUs: Math.round((curDts + ctsOff) * usScale),
            dtsUs: Math.round(curDts * usScale),
            durUs: Math.max(1, Math.round(dur * usScale)),
            isSync,
          });
        }
        runOff += size;
        curDts += dur;
      }
    }
  }
}

export async function parseMp4Tracks(blob, opts = {}) {
  if (!blob || blob.size < 16) return null;
  const maxEndSec = Number.isFinite(opts.maxEndSec) ? opts.maxEndSec : Infinity;
  const deadline = performance.now() + (opts.deadlineMs || 30000);
  const headerProbe = new Uint8Array(await blob.slice(0, Math.min(32, blob.size)).arrayBuffer());
  if (readFourCC(headerProbe, 4) !== 'ftyp') return null;

  let pos = 0;
  let moovBytes = null;
  let trackMap = null;
  let trexDefaults = null;
  let tracks = [];
  let firstPtsUs = null;
  const maxEndUs = Number.isFinite(maxEndSec) ? (maxEndSec + 4.0) * 1_000_000 : Infinity;
  const deferredMoofs = [];

  const ensureMoovParsed = () => {
    if (!moovBytes || trackMap) return;
    trackMap = new Map();
    const topBoxes = iterBoxes(moovBytes, 8, moovBytes.length);
    for (const box of topBoxes) {
      if (box.type === 'trak') {
        const track = parseTrack(moovBytes, box, maxEndSec);
        if (track) trackMap.set(track.trackId, track);
      }
    }
    tracks = [...trackMap.values()];
    trexDefaults = parseTrexDefaults(moovBytes, 8, moovBytes.length);
  };

  while (pos + 8 <= blob.size) {
    if (moovBytes && performance.now() > deadline) break;
    const hdrBuf = await blob.slice(pos, Math.min(pos + 16, blob.size)).arrayBuffer();
    const hdr = new Uint8Array(hdrBuf);
    const hv = new DataView(hdrBuf);
    let size = hv.getUint32(0, false);
    const type = readFourCC(hdr, 4);
    let headSize = 8;
    if (size === 1) {
      if (hdr.length < 16) break;
      size = u64(hv, 8);
      headSize = 16;
    } else if (size === 0) {
      size = blob.size - pos;
    }
    if (size < headSize || pos + size > blob.size) break;

    if (type === 'moov' && !moovBytes) {
      moovBytes = new Uint8Array(await blob.slice(pos, pos + size).arrayBuffer());
      ensureMoovParsed();
      // If standard non-fragmented MP4 already populated video samples, no need to scan further boxes
      if (tracks.some((t) => t.kind === 'video' && t.samples.length > 0)) break;
    } else if (type === 'moof') {
      if (moovBytes) {
        ensureMoovParsed();
        const moofBytes = new Uint8Array(await blob.slice(pos, pos + size).arrayBuffer());
        parseMoof(moofBytes, pos, trackMap, trexDefaults);
        const vid = tracks.find((t) => t.kind === 'video' && t.samples.length > 0);
        if (vid) {
          if (firstPtsUs === null) firstPtsUs = vid.samples[0].ptsUs;
          if (Number.isFinite(maxEndUs) && vid.samples[vid.samples.length - 1].ptsUs - firstPtsUs >= maxEndUs) {
            break;
          }
        }
      } else {
        deferredMoofs.push({ start: pos, size });
      }
    }
    pos += size;
  }

  if (!moovBytes) return null;
  ensureMoovParsed();
  if (tracks.length === 0) return null;

  const needsFragments = tracks.some((t) => t.samples.length === 0) && deferredMoofs.length > 0;
  if (needsFragments) {
    for (const loc of deferredMoofs) {
      if (performance.now() > deadline) break;
      const moofBytes = new Uint8Array(await blob.slice(loc.start, loc.start + loc.size).arrayBuffer());
      parseMoof(moofBytes, loc.start, trackMap, trexDefaults);
      const vid = tracks.find((t) => t.kind === 'video' && t.samples.length > 0);
      if (vid) {
        if (firstPtsUs === null) firstPtsUs = vid.samples[0].ptsUs;
        if (Number.isFinite(maxEndUs) && vid.samples[vid.samples.length - 1].ptsUs - firstPtsUs >= maxEndUs) {
          break;
        }
      }
    }
  }

  // Normalize tracks whose stream timestamps start far past 0 (e.g. live fMP4 tfdt offsets)
  for (const track of tracks) {
    if (track.samples.length === 0) continue;
    let minPts = track.samples[0].ptsUs;
    for (let i = 1; i < Math.min(16, track.samples.length); i += 1) {
      if (track.samples[i].ptsUs < minPts) minPts = track.samples[i].ptsUs;
    }
    if (minPts > 500_000) {
      for (const s of track.samples) {
        s.ptsUs -= minPts;
        s.dtsUs -= minPts;
      }
    }
  }

  return {
    video: tracks.find((t) => t.kind === 'video' && t.samples.length > 0) || null,
    audio: tracks.find((t) => t.kind === 'audio' && t.samples.length > 0) || null,
  };
}

/**
 * Find first sample index to feed decoder so targetStartSec is decodable (backs up to prior sync keyframe).
 */
export function findStartSampleIndex(samples, targetStartSec) {
  const targetUs = Math.max(0, targetStartSec * 1_000_000);
  // Find last sample with ptsUs <= targetUs (check slightly past target in case of B-frames)
  let lo = 0;
  let hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (samples[mid].dtsUs <= targetUs) lo = mid;
    else hi = mid - 1;
  }
  while (lo > 0 && !samples[lo].isSync) lo -= 1;
  return lo;
}

/**
 * Read compressed sample payloads in batched Blob slices (~1.5 MB per I/O op) up to targetEndSec.
 */
export async function* iterTrackSampleBatches(blob, track, startSec, endSec, maxBatchBytes = 4_194_304) {
  const samples = track?.samples;
  if (!samples?.length) return;
  const startIdx = findStartSampleIndex(samples, startSec);
  const endUs = endSec * 1_000_000 + 250_000;

  let i = startIdx;
  while (i < samples.length) {
    if (samples[i].dtsUs > endUs && samples[i].ptsUs > endUs) break;
    const batchStartIdx = i;
    const readStart = samples[i].offset;
    let readEnd = readStart + samples[i].size;
    i += 1;

    while (i < samples.length) {
      const s = samples[i];
      if (s.dtsUs > endUs && s.ptsUs > endUs) break;
      const gap = s.offset - readEnd;
      const nextEnd = Math.max(readEnd, s.offset + s.size);
      if (gap < 0 || gap > 524_288 || (nextEnd - readStart) > maxBatchBytes) break;
      readEnd = nextEnd;
      i += 1;
    }

    const buf = new Uint8Array(await blob.slice(readStart, readEnd).arrayBuffer());
    const batch = [];
    for (let k = batchStartIdx; k < i; k += 1) {
      const s = samples[k];
      const rel = s.offset - readStart;
      if (rel >= 0 && rel + s.size <= buf.length) {
        batch.push({
          sample: s,
          data: buf.subarray(rel, rel + s.size),
        });
      }
    }
    yield batch;
  }
}

export class Mp4VideoCursor {
  constructor(blob, videoTrack, startSrcSec, endSrcSec) {
    this.blob = blob;
    this.track = videoTrack;
    this.startSrcSec = Math.max(0, startSrcSec);
    this.endSrcSec = Math.max(this.startSrcSec + 0.05, endSrcSec);
    this.decoder = null;
    this.frames = [];
    this.decodedPtsUs = -1;
    this.decodeError = null;
    this.eof = false;
    this.batchIter = null;
    this.currentBatch = [];
    this.batchIdx = 0;
    this.waiters = [];
  }

  init() {
    this.decoder = new VideoDecoder({
      output: (frame) => {
        this.decodedPtsUs = frame.timestamp;
        this.frames.push(frame);
        this.notify();
      },
      error: (err) => {
        this.decodeError = err;
        this.notify();
      },
    });
    this.decoder.configure(this.track.config);
    this.batchIter = iterTrackSampleBatches(this.blob, this.track, this.startSrcSec, this.endSrcSec);
    this.currentBatch = [];
    this.batchIdx = 0;
  }

  notify() {
    while (this.waiters.length > 0) this.waiters.shift()();
  }

  waitOutput() {
    return new Promise((resolve) => this.waiters.push(resolve));
  }

  async nextSample() {
    while (this.batchIdx >= this.currentBatch.length) {
      const next = await this.batchIter.next();
      if (next.done) return null;
      this.currentBatch = next.value;
      this.batchIdx = 0;
    }
    return this.currentBatch[this.batchIdx++];
  }

  async stepTo(targetSrcSec) {
    const targetUs = Math.max(0, Math.round(targetSrcSec * 1_000_000));
    if (!this.decoder) this.init();

    if (this.frames.length > 0 && targetUs < this.frames[0].timestamp - 80_000) {
      this.closeFramesOnly();
      try { await this.decoder.reset(); } catch {}
      this.decoder.configure(this.track.config);
      this.startSrcSec = targetSrcSec;
      this.eof = false;
      this.decodedPtsUs = -1;
      this.batchIter = iterTrackSampleBatches(this.blob, this.track, this.startSrcSec, this.endSrcSec);
      this.currentBatch = [];
      this.batchIdx = 0;
    }

    while (!this.eof && !this.decodeError && this.decodedPtsUs < targetUs) {
      if (this.decoder.decodeQueueSize >= 6) {
        await this.waitOutput();
        while (this.frames.length >= 2 && this.frames[1].timestamp <= targetUs) {
          try { this.frames.shift().close(); } catch {}
        }
        continue;
      }

      const item = await this.nextSample();
      if (!item) {
        try { await this.decoder.flush(); } catch {}
        this.eof = true;
        break;
      }
      this.decoder.decode(new EncodedVideoChunk({
        type: item.sample.isSync ? 'key' : 'delta',
        timestamp: item.sample.ptsUs,
        duration: item.sample.durUs,
        data: item.data,
      }));
      while (this.frames.length >= 2 && this.frames[1].timestamp <= targetUs) {
        try { this.frames.shift().close(); } catch {}
      }
    }

    // Keep decoder queue primed a few frames ahead (within endSrcSec) so decoding overlaps with canvas/encoder work
    const lookaheadLimitUs = Math.min(Math.round(this.endSrcSec * 1_000_000) + 120_000, targetUs + 200_000);
    while (!this.eof && !this.decodeError && this.decoder.decodeQueueSize < 5 && this.frames.length < 10) {
      const item = await this.nextSample();
      if (!item) {
        try { await this.decoder.flush(); } catch {}
        this.eof = true;
        break;
      }
      this.decoder.decode(new EncodedVideoChunk({
        type: item.sample.isSync ? 'key' : 'delta',
        timestamp: item.sample.ptsUs,
        duration: item.sample.durUs,
        data: item.data,
      }));
      if (item.sample.ptsUs >= lookaheadLimitUs) break;
    }

    while (this.frames.length >= 2 && this.frames[1].timestamp <= targetUs) {
      const old = this.frames.shift();
      try { old.close(); } catch {}
    }

    if (this.decodeError) throw this.decodeError;
    if (!this.frames.length && this.eof && this.track.samples.length > 0) {
      await this.waitOutput();
    }
    return this.frames[0] || null;
  }

  closeFramesOnly() {
    while (this.frames.length > 0) {
      try { this.frames.shift().close(); } catch {}
    }
  }

  close() {
    this.closeFramesOnly();
    try { this.decoder?.close(); } catch {}
    this.decoder = null;
  }
}
