/**
 * Lightweight zero-dependency ISO-BMFF MP4 muxer for WebCodecs
 * H.264 / AVC (`avc1`) video + AAC (`mp4a`) or Opus (`Opus`) audio.
 */

function concatU8(parts) {
  let total = 0;
  for (const p of parts) total += p.length;
  const out = new Uint8Array(total);
  let off = 0;
  for (const p of parts) {
    out.set(p, off);
    off += p.length;
  }
  return out;
}

function u8str(s) {
  const b = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i += 1) b[i] = s.charCodeAt(i) & 0xff;
  return b;
}

function u16(v) {
  return new Uint8Array([(v >>> 8) & 0xff, v & 0xff]);
}

function u32(v) {
  return new Uint8Array([(v >>> 24) & 0xff, (v >>> 16) & 0xff, (v >>> 8) & 0xff, v & 0xff]);
}

function u64(v) {
  const big = BigInt(Math.max(0, Math.floor(v)));
  const out = new Uint8Array(8);
  const view = new DataView(out.buffer);
  view.setBigUint64(0, big, false);
  return out;
}

function box(type, ...payloads) {
  const body = payloads.length === 1 ? payloads[0] : concatU8(payloads);
  return concatU8([u32(8 + body.length), u8str(type), body]);
}

function fullBox(type, version, flags, ...payloads) {
  return box(type, new Uint8Array([version & 0xff, (flags >>> 16) & 0xff, (flags >>> 8) & 0xff, flags & 0xff]), ...payloads);
}

const IDENTITY_MATRIX = new Uint8Array([
  0x00, 0x01, 0x00, 0x00, 0, 0, 0, 0, 0, 0, 0, 0,
  0, 0, 0, 0, 0x00, 0x01, 0x00, 0x00, 0, 0, 0, 0,
  0, 0, 0, 0, 0, 0, 0, 0, 0x40, 0x00, 0x00, 0x00,
]);

function buildDinf() {
  const url = fullBox('url ', 0, 1);
  const dref = fullBox('dref', 0, 0, u32(1), url);
  return box('dinf', dref);
}

function buildEsds(ascBytes) {
  const asc = ascBytes?.length ? ascBytes : new Uint8Array([0x11, 0x90]); // default 48kHz stereo AAC-LC
  const decSpecific = concatU8([new Uint8Array([0x05, asc.length]), asc]);
  const decConfig = concatU8([
    new Uint8Array([0x04, 13 + decSpecific.length, 0x40, 0x15, 0x00, 0x18, 0x00]),
    u32(128000),
    u32(128000),
    decSpecific,
  ]);
  const slConfig = new Uint8Array([0x06, 0x01, 0x02]);
  const esDesc = concatU8([
    new Uint8Array([0x03, 3 + decConfig.length + slConfig.length, 0x00, 0x02, 0x00]),
    decConfig,
    slConfig,
  ]);
  return fullBox('esds', 0, 0, esDesc);
}

function buildDOps(channels = 2, sampleRate = 48000, preSkip = 312) {
  const out = new Uint8Array(11);
  const view = new DataView(out.buffer);
  out[0] = 0; // version
  out[1] = channels;
  view.setUint16(2, preSkip, false);
  view.setUint32(4, sampleRate, false);
  view.setInt16(8, 0, false);
  out[10] = 0; // channel mapping family
  return box('dOps', out);
}

function buildStbl(stsdBox, samples, timescale, isVideo) {
  const n = samples.length;
  const sttsPairs = [];
  for (let i = 0; i < n; i += 1) {
    const s = samples[i];
    const nextTs = i + 1 < n ? samples[i + 1].ts : (s.ts + s.dur);
    const delta = Math.max(1, nextTs - s.ts);
    if (sttsPairs.length && sttsPairs[sttsPairs.length - 1].delta === delta) {
      sttsPairs[sttsPairs.length - 1].count += 1;
    } else {
      sttsPairs.push({ count: 1, delta });
    }
  }
  const sttsBuf = new Uint8Array(4 + sttsPairs.length * 8);
  const sttsView = new DataView(sttsBuf.buffer);
  sttsView.setUint32(0, sttsPairs.length, false);
  for (let i = 0; i < sttsPairs.length; i += 1) {
    sttsView.setUint32(4 + i * 8, sttsPairs[i].count, false);
    sttsView.setUint32(8 + i * 8, sttsPairs[i].delta, false);
  }
  const stts = fullBox('stts', 0, 0, sttsBuf);

  // 1 sample per chunk for O(1) deterministic offset table
  const stsc = fullBox('stsc', 0, 0, u32(1), u32(1), u32(1), u32(1));

  const stszBuf = new Uint8Array(8 + n * 4);
  const stszView = new DataView(stszBuf.buffer);
  stszView.setUint32(0, 0, false);
  stszView.setUint32(4, n, false);
  for (let i = 0; i < n; i += 1) stszView.setUint32(8 + i * 4, samples[i].size, false);
  const stsz = fullBox('stsz', 0, 0, stszBuf);

  const co64Buf = new Uint8Array(4 + n * 8);
  const co64View = new DataView(co64Buf.buffer);
  co64View.setUint32(0, n, false);
  for (let i = 0; i < n; i += 1) co64View.setBigUint64(4 + i * 8, BigInt(samples[i].offset), false);
  const co64 = fullBox('co64', 0, 0, co64Buf);

  const children = [stsdBox, stts, stsc, stsz, co64];
  if (isVideo) {
    const syncNums = [];
    for (let i = 0; i < n; i += 1) {
      if (samples[i].isKey) syncNums.push(i + 1);
    }
    if (!syncNums.length && n > 0) syncNums.push(1);
    const stssBuf = new Uint8Array(4 + syncNums.length * 4);
    const stssView = new DataView(stssBuf.buffer);
    stssView.setUint32(0, syncNums.length, false);
    for (let i = 0; i < syncNums.length; i += 1) stssView.setUint32(4 + i * 4, syncNums[i], false);
    children.push(fullBox('stss', 0, 0, stssBuf));
  }

  return box('stbl', ...children);
}

export class Mp4Muxer {
  /**
   * @param {{ width: number, height: number, hasAudio: boolean, audioCodec?: 'mp4a'|'Opus', audioSampleRate?: number, audioChannels?: number }} opts
   */
  constructor(opts) {
    this.width = opts.width;
    this.height = opts.height;
    this.hasAudio = Boolean(opts.hasAudio);
    this.audioCodec = opts.audioCodec || 'Opus';
    this.audioSampleRate = opts.audioSampleRate || 48000;
    this.audioChannels = opts.audioChannels || 2;
    this.videoDescription = null;
    this.audioDescription = null;

    this.videoTimescale = 90000;
    this.audioTimescale = this.audioSampleRate;
    this.videoSamples = [];
    this.audioSamples = [];
    this.mdatChunks = [];
    this.mdatDataBytes = 0;

    this.ftyp = box(
      'ftyp',
      u8str('isom'),
      u32(512),
      u8str('isom'),
      u8str('iso2'),
      u8str('avc1'),
      u8str('mp41'),
    );
    this.mdatHeaderOffset = this.ftyp.length;
    this.dataStartOffset = this.ftyp.length + 16; // 8-byte header + 8-byte 64-bit size
  }

  setVideoDescription(desc) {
    if (desc && !this.videoDescription) {
      this.videoDescription = desc instanceof Uint8Array ? desc : new Uint8Array(desc);
    }
  }

  setAudioDescription(desc) {
    if (desc && !this.audioDescription) {
      this.audioDescription = desc instanceof Uint8Array ? desc : new Uint8Array(desc);
    }
  }

  addSample(isVideo, data, timestampUs, durationUs, isKeyFrame) {
    const offset = this.dataStartOffset + this.mdatDataBytes;
    const u8 = data instanceof Uint8Array ? data : new Uint8Array(data);
    this.mdatChunks.push(u8);
    this.mdatDataBytes += u8.length;

    const tsScale = isVideo ? this.videoTimescale : this.audioTimescale;
    const ts = Math.max(0, Math.round((timestampUs / 1_000_000) * tsScale));
    const dur = Math.max(1, Math.round(((durationUs || 33_333) / 1_000_000) * tsScale));
    const list = isVideo ? this.videoSamples : this.audioSamples;
    list.push({ offset, size: u8.length, ts, dur, isKey: Boolean(isKeyFrame) });
  }

  addVideoChunk(chunk, metadata = null) {
    if (metadata?.decoderConfig?.description) {
      this.setVideoDescription(metadata.decoderConfig.description);
    }
    const data = new Uint8Array(chunk.byteLength);
    chunk.copyTo(data);
    this.addSample(true, data, chunk.timestamp, chunk.duration || 33_333, chunk.type === 'key');
  }

  addAudioChunk(data, timestampUs, durationUs = 20_000, metadata = null) {
    if (metadata?.decoderConfig?.description) {
      this.setAudioDescription(metadata.decoderConfig.description);
    }
    this.addSample(false, data, timestampUs, durationUs, true);
  }

  finalize(totalDurationSec = 0) {
    const vLast = this.videoSamples.at(-1);
    const vDurSec = vLast ? (vLast.ts + vLast.dur) / this.videoTimescale : 0;
    const aLast = this.audioSamples.at(-1);
    const aDurSec = aLast ? (aLast.ts + aLast.dur) / this.audioTimescale : 0;
    const movieDurSec = Math.max(totalDurationSec || 0, vDurSec, aDurSec);
    const mvhdDur = Math.max(1, Math.round(movieDurSec * 1000));

    const mvhd = fullBox(
      'mvhd',
      0,
      0,
      u32(0), u32(0),
      u32(1000),
      u32(mvhdDur),
      u32(0x00010000),
      u16(0x0100),
      new Uint8Array(10),
      IDENTITY_MATRIX,
      new Uint8Array(24),
      u32(this.audioSamples.length ? 3 : 2),
    );

    const avcC = this.videoDescription
      ? box('avcC', this.videoDescription)
      : box('avcC', new Uint8Array([1, 0x42, 0x00, 0x1f, 0xff, 0xe1, 0, 0, 1, 0, 0]));
    const avc1 = box(
      'avc1',
      new Uint8Array(6),
      u16(1),
      new Uint8Array(16),
      u16(this.width),
      u16(this.height),
      u32(0x00480000),
      u32(0x00480000),
      u32(0),
      u16(1),
      new Uint8Array(32),
      u16(0x0018),
      u16(0xffff),
      avcC,
    );
    const vStsd = fullBox('stsd', 0, 0, u32(1), avc1);
    const vDur = Math.max(1, Math.round(Math.max(movieDurSec, vDurSec) * this.videoTimescale));
    const vTkhd = fullBox(
      'tkhd',
      0,
      3,
      u32(0), u32(0),
      u32(1),
      u32(0),
      u32(Math.max(1, Math.round(Math.max(movieDurSec, vDurSec) * 1000))),
      new Uint8Array(8),
      u16(0), u16(0), u16(0), u16(0),
      IDENTITY_MATRIX,
      u32(this.width << 16),
      u32(this.height << 16),
    );
    const vMdhd = fullBox('mdhd', 0, 0, u32(0), u32(0), u32(this.videoTimescale), u32(vDur), u16(0x55c4), u16(0));
    const vHdlr = fullBox('hdlr', 0, 0, u32(0), u8str('vide'), new Uint8Array(12), u8str('VideoHandler\0'));
    const vmhd = fullBox('vmhd', 0, 1, new Uint8Array(8));
    const vStbl = buildStbl(vStsd, this.videoSamples, this.videoTimescale, true);
    const vMinf = box('minf', vmhd, buildDinf(), vStbl);
    const vMdia = box('mdia', vMdhd, vHdlr, vMinf);
    const vTrak = box('trak', vTkhd, vMdia);

    const moovChildren = [mvhd, vTrak];

    if (this.hasAudio && this.audioSamples.length > 0) {
      const aDur = Math.max(1, Math.round(Math.max(movieDurSec, aDurSec) * this.audioTimescale));
      const aTkhd = fullBox(
        'tkhd',
        0,
        3,
        u32(0), u32(0),
        u32(2),
        u32(0),
        u32(Math.max(1, Math.round(Math.max(movieDurSec, aDurSec) * 1000))),
        new Uint8Array(8),
        u16(0), u16(0), u16(0x0100), u16(0),
        IDENTITY_MATRIX,
        u32(0),
        u32(0),
      );
      const aMdhd = fullBox('mdhd', 0, 0, u32(0), u32(0), u32(this.audioTimescale), u32(aDur), u16(0x55c4), u16(0));
      const aHdlr = fullBox('hdlr', 0, 0, u32(0), u8str('soun'), new Uint8Array(12), u8str('SoundHandler\0'));
      const smhd = fullBox('smhd', 0, 0, u32(0));

      const codecFourCC = this.audioCodec === 'mp4a' ? 'mp4a' : 'Opus';
      const codecSubBox = this.audioCodec === 'mp4a'
        ? buildEsds(this.audioDescription)
        : buildDOps(this.audioChannels, this.audioSampleRate);
      const aEntry = box(
        codecFourCC,
        new Uint8Array(6),
        u16(1),
        new Uint8Array(8),
        u16(this.audioChannels),
        u16(16),
        u16(0),
        u16(0),
        u32(this.audioSampleRate << 16),
        codecSubBox,
      );
      const aStsd = fullBox('stsd', 0, 0, u32(1), aEntry);
      const aStbl = buildStbl(aStsd, this.audioSamples, this.audioTimescale, false);
      const aMinf = box('minf', smhd, buildDinf(), aStbl);
      const aMdia = box('mdia', aMdhd, aHdlr, aMinf);
      moovChildren.push(box('trak', aTkhd, aMdia));
    }

    const moov = box('moov', ...moovChildren);
    const mdatHeader = concatU8([u32(1), u8str('mdat'), u64(16 + this.mdatDataBytes)]);

    return new Blob([this.ftyp, mdatHeader, ...this.mdatChunks, moov], { type: 'video/mp4' });
  }
}
