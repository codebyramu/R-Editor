/**
 * Lightweight zero-dependency EBML / WebM muxer for WebCodecs EncodedVideoChunk (VP8/VP9)
 * and EncodedAudioChunk (Opus). Produces seekable WebM files with Cues and exact Duration.
 */

function vintBytes(value) {
  let bytes = 1;
  while (bytes < 8 && value >= (2 ** (7 * bytes) - 1)) bytes += 1;
  const out = new Uint8Array(bytes);
  let v = BigInt(value);
  for (let i = bytes - 1; i >= 0; i -= 1) {
    out[i] = Number(v & 0xffn);
    v >>= 8n;
  }
  out[0] |= 1 << (8 - bytes);
  return out;
}

function uintBytes(value) {
  if (value === 0) return new Uint8Array([0]);
  const arr = [];
  let v = BigInt(Math.max(0, Math.floor(value)));
  while (v > 0n) {
    arr.unshift(Number(v & 0xffn));
    v >>= 8n;
  }
  return new Uint8Array(arr);
}

function float64Bytes(value) {
  const buf = new ArrayBuffer(8);
  new DataView(buf).setFloat64(0, value, false);
  return new Uint8Array(buf);
}

function asciiBytes(str) {
  const out = new Uint8Array(str.length);
  for (let i = 0; i < str.length; i += 1) out[i] = str.charCodeAt(i) & 0xff;
  return out;
}

function concatBytes(parts) {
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

function ebmlEl(idBytes, payload) {
  return concatBytes([new Uint8Array(idBytes), vintBytes(payload.length), payload]);
}

function ebmlUint(idBytes, val) {
  return ebmlEl(idBytes, uintBytes(val));
}

function ebmlStr(idBytes, str) {
  return ebmlEl(idBytes, asciiBytes(str));
}

function ebmlFloat(idBytes, val) {
  return ebmlEl(idBytes, float64Bytes(val));
}

function buildOpusHead(channels = 2, sampleRate = 48000) {
  const buf = new ArrayBuffer(19);
  const view = new DataView(buf);
  const bytes = new Uint8Array(buf);
  bytes.set(asciiBytes('OpusHead'), 0);
  view.setUint8(8, 1); // version
  view.setUint8(9, channels);
  view.setUint16(10, 0, true); // pre-skip
  view.setUint32(12, sampleRate, true);
  view.setInt16(16, 0, true); // output gain
  view.setUint8(18, 0); // channel mapping family
  return bytes;
}

export class WebmMuxer {
  /**
   * @param {{ width: number, height: number, codec: 'V_VP9'|'V_VP8', hasAudio: boolean, audioSampleRate?: number, audioChannels?: number }} opts
   */
  constructor(opts) {
    this.width = opts.width;
    this.height = opts.height;
    this.videoCodecId = opts.codec || 'V_VP9';
    this.hasAudio = Boolean(opts.hasAudio);
    this.audioSampleRate = opts.audioSampleRate || 48000;
    this.audioChannels = opts.audioChannels || 2;

    this.chunks = [];
    this.byteLength = 0;
    this.segmentStartOffset = 0;
    this.segmentSizeOffset = 0;
    this.durationValueOffset = 0;

    this.clusterStartMs = -1;
    this.clusterBlocks = [];
    this.cuePoints = [];
    this.maxTimeMs = 0;

    this.writeHeader();
  }

  emit(u8) {
    this.chunks.push(u8);
    this.byteLength += u8.length;
  }

  writeHeader() {
    const ebmlHeader = ebmlEl([0x1a, 0x45, 0xdf, 0xa3], concatBytes([
      ebmlUint([0x42, 0x86], 1),
      ebmlUint([0x42, 0xf7], 1),
      ebmlUint([0x42, 0xf2], 4),
      ebmlUint([0x42, 0xf3], 8),
      ebmlStr([0x42, 0x82], 'webm'),
      ebmlUint([0x42, 0x87], 4),
      ebmlUint([0x42, 0x85], 2),
    ]));
    this.emit(ebmlHeader);

    // Segment ID + 8-byte size placeholder
    this.emit(new Uint8Array([0x18, 0x53, 0x80, 0x67]));
    this.segmentSizeOffset = this.byteLength;
    this.emit(new Uint8Array([0x01, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff, 0xff]));
    this.segmentStartOffset = this.byteLength;

    // Segment Info (with 8-byte Duration placeholder)
    const timecodeScale = ebmlUint([0x2a, 0xd7, 0xb1], 1_000_000);
    const muxApp = ebmlStr([0x4d, 0x80], 'RamuEditor');
    const writeApp = ebmlStr([0x57, 0x41], 'RamuWebCodecs');
    const durHead = concatBytes([new Uint8Array([0x44, 0x89]), vintBytes(8)]);
    const durPlaceholder = float64Bytes(0);
    const infoPayload = concatBytes([timecodeScale, muxApp, writeApp, durHead, durPlaceholder]);
    const infoHeader = concatBytes([new Uint8Array([0x15, 0x49, 0xa9, 0x66]), vintBytes(infoPayload.length)]);
    this.emit(infoHeader);
    this.durationValueOffset = this.byteLength + infoPayload.length - 8;
    this.emit(infoPayload);

    // Tracks
    const trackEntries = [];
    const videoEntry = ebmlEl([0xae], concatBytes([
      ebmlUint([0xd7], 1),
      ebmlUint([0x73, 0xc5], 1),
      ebmlUint([0x83], 1),
      ebmlUint([0x9c], 0),
      ebmlStr([0x86], this.videoCodecId),
      ebmlEl([0xe0], concatBytes([
        ebmlUint([0xb0], this.width),
        ebmlUint([0xba], this.height),
        ebmlUint([0x54, 0xb0], this.width),
        ebmlUint([0x54, 0xba], this.height),
      ])),
    ]));
    trackEntries.push(videoEntry);

    if (this.hasAudio) {
      const opusHead = buildOpusHead(this.audioChannels, this.audioSampleRate);
      const audioEntry = ebmlEl([0xae], concatBytes([
        ebmlUint([0xd7], 2),
        ebmlUint([0x73, 0xc5], 2),
        ebmlUint([0x83], 2),
        ebmlUint([0x9c], 0),
        ebmlStr([0x86], 'A_OPUS'),
        ebmlEl([0x63, 0xa2], opusHead),
        ebmlUint([0x56, 0xaa], 0),
        ebmlUint([0x56, 0xbb], 80_000_000),
        ebmlEl([0xe1], concatBytes([
          ebmlFloat([0xb5], this.audioSampleRate),
          ebmlUint([0x9f], this.audioChannels),
          ebmlUint([0x62, 0x64], 16),
        ])),
      ]));
      trackEntries.push(audioEntry);
    }

    const tracksEl = ebmlEl([0x16, 0x54, 0xae, 0x6b], concatBytes(trackEntries));
    this.emit(tracksEl);
  }

  flushCluster() {
    if (this.clusterBlocks.length === 0) return;
    const clusterPos = this.byteLength - this.segmentStartOffset;
    this.cuePoints.push({ timeMs: this.clusterStartMs, pos: clusterPos });
    const timecodeEl = ebmlUint([0xe7], this.clusterStartMs);
    const payload = concatBytes([timecodeEl, ...this.clusterBlocks]);
    this.emit(ebmlEl([0x1f, 0x43, 0xb6, 0x75], payload));
    this.clusterBlocks = [];
    this.clusterStartMs = -1;
  }

  addSample(trackNumber, data, timestampUs, isKeyFrame) {
    const timeMs = Math.max(0, Math.round(timestampUs / 1000));
    this.maxTimeMs = Math.max(this.maxTimeMs, timeMs);
    const shouldStartNew = this.clusterStartMs < 0
      || (trackNumber === 1 && isKeyFrame && timeMs > this.clusterStartMs)
      || (timeMs - this.clusterStartMs >= 2000);
    if (shouldStartNew) {
      this.flushCluster();
      this.clusterStartMs = timeMs;
    }

    const rel = Math.max(-32768, Math.min(32767, timeMs - this.clusterStartMs));
    const header = new Uint8Array(4);
    header[0] = 0x80 | trackNumber;
    header[1] = (rel >> 8) & 0xff;
    header[2] = rel & 0xff;
    header[3] = isKeyFrame ? 0x80 : 0x00;

    const payload = concatBytes([header, data]);
    const blockHead = concatBytes([new Uint8Array([0xa3]), vintBytes(payload.length)]);
    this.clusterBlocks.push(blockHead, payload);
  }

  addVideoChunk(chunk) {
    const data = new Uint8Array(chunk.byteLength);
    chunk.copyTo(data);
    this.addSample(1, data, chunk.timestamp, chunk.type === 'key');
  }

  addAudioChunk(data, timestampUs) {
    this.addSample(2, data, timestampUs, true);
  }

  finalize(totalDurationSec = 0) {
    this.flushCluster();

    if (this.cuePoints.length > 0) {
      const cueEls = this.cuePoints.map((c) => ebmlEl([0xbb], concatBytes([
        ebmlUint([0xb3], c.timeMs),
        ebmlEl([0xb7], concatBytes([
          ebmlUint([0xf7], 1),
          ebmlUint([0xf1], c.pos),
        ])),
      ])));
      this.emit(ebmlEl([0x1c, 0x53, 0xbb, 0x6b], concatBytes(cueEls)));
    }

    // Patch Segment size (chunks[2]) and Info.Duration (tail of chunks[4]) in place with zero extra buffer copy
    const segmentBodySize = BigInt(this.byteLength - this.segmentStartOffset);
    const segSizeChunk = this.chunks[2];
    const encodedSegSize = (1n << 56n) | segmentBodySize;
    for (let i = 0; i < 8; i += 1) {
      segSizeChunk[7 - i] = Number((encodedSegSize >> BigInt(i * 8)) & 0xffn);
    }

    const infoPayloadChunk = this.chunks[4];
    const durView = new DataView(infoPayloadChunk.buffer, infoPayloadChunk.byteOffset, infoPayloadChunk.byteLength);
    const durationMs = Math.max(this.maxTimeMs, Math.round(totalDurationSec * 1000));
    durView.setFloat64(infoPayloadChunk.length - 8, durationMs, false);

    return new Blob(this.chunks, { type: 'video/webm' });
  }
}
