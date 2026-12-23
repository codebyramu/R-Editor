/**
 * High-speed offline WebCodecs + OfflineAudioContext WebM video export engine,
 * using parallel Worker sharding + incremental MP4 Blob.slice() demuxing,
 * with single-thread and MediaRecorder fallbacks.
 */

import { audioEngine } from './audio-engine.js';
import { evaluateKeyframes } from './animations-engine.js';
import { motionTime, valueAt } from './composition.js';
import { getEffectStack } from './effect-stacks.js';
import { parseMp4Tracks, iterTrackSampleBatches, Mp4VideoCursor } from './mp4-demuxer.js';
import { parseWebmTracks } from './webm-demuxer.js';
import { WebmMuxer } from './webm-muxer.js';
import { Mp4Muxer } from './mp4-muxer.js';

export function pickSupportedWebmMime() {
  const candidates = [
    'video/webm;codecs=vp9,opus',
    'video/webm;codecs=vp8,opus',
    'video/webm;codecs=vp9',
    'video/webm;codecs=vp8',
    'video/webm',
  ];
  if (typeof MediaRecorder === 'undefined') return null;
  return candidates.find((c) => MediaRecorder.isTypeSupported(c)) || '';
}

const yieldToUi = () => new Promise((resolve) => setTimeout(resolve, 0));

function collectAudioLeaves(clips, tracks, parentStart = 0, parentGain = 1, parentMuted = false, out = []) {
  for (const c of clips || []) {
    const start = parentStart + (c.start || 0);
    const muted = parentMuted || !!c.muted || !!c.sourceTrackMeta?.muted || !!tracks?.[c.track]?.muted || !!c.audioDsp?.mute;
    if (c.children?.length) {
      collectAudioLeaves(
        c.children,
        tracks,
        start - (c.trimStart || 0),
        parentGain * valueAt(c, 'volume', motionTime(c, start)),
        muted,
        out,
      );
      continue;
    }
    if (!muted && c.assetId && (c.mediaType === 'audio' || c.mediaType === 'video')) {
      out.push({ clip: c, start, parentGain });
    }
  }
  return out;
}

function collectUsedAssetRanges(clips, out = new Map(), parentSpeed = 1) {
  for (const c of clips || []) {
    const spd = Math.max(0.25, (c.speed ?? 1) * parentSpeed);
    if (c.children?.length) {
      collectUsedAssetRanges(c.children, out, spd);
      continue;
    }
    if (!c.assetId || c.elementData) continue;
    const endSec = (c.trimStart || 0) + c.duration * spd;
    const entry = out.get(c.assetId) || { isVideo: false, isAudio: false, isImage: false, maxEndSec: 0 };
    if (c.mediaType === 'video') entry.isVideo = true;
    else if (c.mediaType === 'audio') entry.isAudio = true;
    else if (c.mediaType === 'image') entry.isImage = true;
    entry.maxEndSec = Math.max(entry.maxEndSec, endSec);
    out.set(c.assetId, entry);
  }
  return out;
}

class FallbackDomVideoCursor {
  constructor(asset) {
    this.video = document.createElement('video');
    this.video.muted = true;
    this.video.playsInline = true;
    this.video.preload = 'auto';
    // Non-occluded compositor-active box so Chromium updates GPU video texture cleanly after seeks
    this.video.style.cssText = 'position:fixed;left:0;top:0;width:64px;height:36px;opacity:0.002;pointer-events:none;z-index:9999;';
    document.body?.appendChild(this.video);
    this.video.src = asset.objectUrl || asset.element?.currentSrc || asset.element?.src || '';
    this.scratch = document.createElement('canvas');
    this.scratchCtx = this.scratch.getContext('2d');
    this.hasFrame = false;
    this.forceSequentialPlay = false;
    this.readyPromise = new Promise((resolve) => {
      if (!this.video.src) { resolve(); return; }
      if (this.video.readyState >= 2) { resolve(); return; }
      const done = () => resolve();
      this.video.addEventListener('loadeddata', done, { once: true });
      this.video.addEventListener('error', done, { once: true });
      setTimeout(done, 8000);
    });
  }

  captureCurrent() {
    if (this.video.readyState < 2 || !this.video.videoWidth || !this.video.videoHeight) return null;
    if (this.scratch.width !== this.video.videoWidth || this.scratch.height !== this.video.videoHeight) {
      this.scratch.width = this.video.videoWidth;
      this.scratch.height = this.video.videoHeight;
    }
    this.scratchCtx.drawImage(this.video, 0, 0);
    this.hasFrame = true;
    return this.scratch;
  }

  async advanceSequentialTo(clamped) {
    if (this.video.currentTime >= clamped - 0.014) {
      try { if (!this.video.paused) this.video.pause(); } catch {}
      return;
    }
    const gap = clamped - this.video.currentTime;
    this.video.playbackRate = gap > 2.0 ? 4.0 : gap > 0.5 ? 2.5 : 1.5;
    await new Promise((resolve) => {
      let settled = false;
      const done = () => {
        if (settled) return;
        settled = true;
        try { if (!this.video.paused) this.video.pause(); } catch {}
        resolve();
      };
      const check = () => {
        if (settled) return;
        if (this.video.currentTime >= clamped - 0.016 || this.video.ended) {
          done();
          return;
        }
        if (typeof this.video.requestVideoFrameCallback === 'function') {
          this.video.requestVideoFrameCallback(check);
        } else {
          requestAnimationFrame(check);
        }
      };
      setTimeout(done, Math.min(8000, Math.max(800, Math.round(gap * 1800))));
      this.video.play().then(check).catch(done);
    });
  }

  async stepTo(targetSrcSec) {
    await this.readyPromise;
    if (this.video.readyState < 2) return this.hasFrame ? this.scratch : null;
    const dur = Number.isFinite(this.video.duration) && this.video.duration > 0 ? this.video.duration : targetSrcSec;
    const clamped = Math.max(0, Math.min(dur, targetSrcSec));
    if (this.forceSequentialPlay && clamped >= this.video.currentTime - 0.05) {
      await this.advanceSequentialTo(clamped);
    } else if (Math.abs(this.video.currentTime - clamped) > 0.014) {
      await new Promise((resolve) => {
        let settled = false;
        const finish = () => {
          if (settled) return;
          settled = true;
          this.video.removeEventListener('seeked', onSeeked);
          resolve();
        };
        const onSeeked = () => {
          if (typeof this.video.requestVideoFrameCallback === 'function') {
            this.video.requestVideoFrameCallback(() => finish());
            setTimeout(finish, 40);
          } else {
            requestAnimationFrame(() => finish());
          }
        };
        this.video.addEventListener('seeked', onSeeked);
        setTimeout(finish, 2500);
        try { this.video.currentTime = clamped; } catch { finish(); }
      });
      // If unindexed WebM/MP4 seek snapped back toward 0, switch to monotonic forward sequential decode
      if (clamped > 0.5 && this.video.currentTime < clamped - 0.45) {
        this.forceSequentialPlay = true;
        await this.advanceSequentialTo(clamped);
      }
    }
    return this.captureCurrent() || (this.hasFrame ? this.scratch : null);
  }

  close() {
    try {
      this.video.pause();
      this.video.removeAttribute('src');
      this.video.load();
      this.video.remove();
    } catch {}
  }
}

/**
 * Pure-JS Hanning-windowed OLA time-stretcher preserving musical pitch/tone when clip speed !== 1.
 */
function stretchAudioBufferPreservePitch(offCtx, buffer, offsetSec, sourcePlayDurSec, speed) {
  const sr = buffer.sampleRate;
  const chCount = Math.min(2, buffer.numberOfChannels);
  const startSample = Math.max(0, Math.floor(offsetSec * sr));
  const inFrames = Math.max(256, Math.min(buffer.length - startSample, Math.floor(sourcePlayDurSec * sr)));
  const outFrames = Math.max(256, Math.round(inFrames / speed));
  const outBuf = offCtx.createBuffer(chCount, outFrames, sr);

  const winSize = 2048;
  const synHop = 512;
  const anaHop = Math.max(16, Math.round(synHop * speed));
  const win = new Float32Array(winSize);
  for (let i = 0; i < winSize; i += 1) {
    win[i] = 0.5 * (1 - Math.cos((2 * Math.PI * i) / (winSize - 1)));
  }

  for (let ch = 0; ch < chCount; ch += 1) {
    const src = buffer.getChannelData(ch);
    const dst = outBuf.getChannelData(ch);
    const norm = new Float32Array(outFrames);

    let inPos = 0;
    for (let outPos = 0; outPos < outFrames; outPos += synHop) {
      for (let k = 0; k < winSize; k += 1) {
        const dstIdx = outPos + k;
        const srcIdx = startSample + Math.round(inPos) + k;
        if (dstIdx >= outFrames || srcIdx >= buffer.length) break;
        const w = win[k];
        dst[dstIdx] += src[srcIdx] * w;
        norm[dstIdx] += w;
      }
      inPos += anaHop;
      if (inPos >= inFrames) break;
    }
    for (let i = 0; i < outFrames; i += 1) {
      if (norm[i] > 1e-4) dst[i] /= norm[i];
    }
  }
  return outBuf;
}

async function decodeMp4AudioRangeToBuffer(offCtx, blob, audioTrack, startSec, endSec) {
  if (!audioTrack || typeof AudioDecoder === 'undefined') return null;
  const sup = await AudioDecoder.isConfigSupported(audioTrack.config).catch(() => ({ supported: false }));
  if (!sup.supported) return null;

  const pcmChunks = [];
  let outRate = audioTrack.config.sampleRate || 48000;
  let outCh = audioTrack.config.numberOfChannels || 2;
  let err = null;
  const decoder = new AudioDecoder({
    output: (audioData) => {
      outRate = audioData.sampleRate;
      outCh = audioData.numberOfChannels;
      const frames = audioData.numberOfFrames;
      const planar = new Array(outCh);
      for (let ch = 0; ch < outCh; ch += 1) {
        const buf = new Float32Array(frames);
        try {
          audioData.copyTo(buf, { planeIndex: ch, format: 'f32-planar' });
        } catch {
          const inter = new Float32Array(frames * outCh);
          audioData.copyTo(inter, { planeIndex: 0, format: 'f32' });
          for (let i = 0; i < frames; i += 1) buf[i] = inter[i * outCh + ch];
        }
        planar[ch] = buf;
      }
      pcmChunks.push({ ptsUs: audioData.timestamp, frames, planar });
      audioData.close();
    },
    error: (e) => { err = e; },
  });
  decoder.configure(audioTrack.config);

  for await (const batch of iterTrackSampleBatches(blob, audioTrack, startSec, endSec)) {
    if (err) break;
    for (const { sample, data } of batch) {
      decoder.decode(new EncodedAudioChunk({
        type: 'key',
        timestamp: sample.ptsUs,
        duration: sample.durUs,
        data,
      }));
    }
  }
  try { await decoder.flush(); } catch {}
  decoder.close();
  if (err || pcmChunks.length === 0) return null;

  const firstPtsUs = pcmChunks[0].ptsUs;
  const totalFrames = pcmChunks.reduce((acc, c) => acc + c.frames, 0);
  const buffer = offCtx.createBuffer(outCh, Math.max(1, totalFrames), outRate);
  let writeIdx = 0;
  for (const chunk of pcmChunks) {
    for (let ch = 0; ch < outCh; ch += 1) {
      buffer.getChannelData(ch).set(chunk.planar[ch], writeIdx);
    }
    writeIdx += chunk.frames;
  }
  return { buffer, startOffsetSec: firstPtsUs / 1_000_000 };
}

async function renderOfflineAudioMix(project, totalDuration, assetMap, mp4TrackCache) {
  const sampleRate = 48000;
  const leaves = collectAudioLeaves(project.clips, project.tracks);
  if (leaves.length === 0) return null;

  const totalFrames = Math.max(1, Math.ceil(totalDuration * sampleRate));
  const offCtx = new OfflineAudioContext(2, totalFrames, sampleRate);
  const decodedFullCache = new Map();

  const neededRanges = new Map();
  for (const { clip } of leaves) {
    const srcStart = Math.max(0, clip.trimStart || 0);
    const srcEnd = srcStart + clip.duration * Math.max(0.25, clip.speed ?? 1) + 0.25;
    const prev = neededRanges.get(clip.assetId);
    if (!prev) neededRanges.set(clip.assetId, { minStart: srcStart, maxEnd: srcEnd });
    else {
      prev.minStart = Math.min(prev.minStart, srcStart);
      prev.maxEnd = Math.max(prev.maxEnd, srcEnd);
    }
  }

  let scheduledCount = 0;
  for (const { clip, start, parentGain } of leaves) {
    const asset = assetMap.get(clip.assetId);
    if (!asset) continue;

    let decoded = decodedFullCache.get(asset.id);
    if (!decoded) {
      try {
        const blob = asset.blob;
        if (blob && blob.size > 90 * 1024 * 1024 && mp4TrackCache.get(asset.id)?.audio) {
          const range = neededRanges.get(asset.id) || { minStart: 0, maxEnd: totalDuration };
          decoded = await decodeMp4AudioRangeToBuffer(offCtx, blob, mp4TrackCache.get(asset.id).audio, range.minStart, range.maxEnd);
        } else {
          const ab = blob
            ? await blob.arrayBuffer()
            : await (await fetch(asset.objectUrl || asset.element?.currentSrc || asset.element?.src)).arrayBuffer();
          const buf = await offCtx.decodeAudioData(ab);
          decoded = { buffer: buf, startOffsetSec: 0 };
        }
      } catch {
        decoded = null;
      }
      decodedFullCache.set(asset.id, decoded);
    }
    if (!decoded?.buffer) continue;

    const speed = Math.max(0.25, Math.min(4, clip.speed ?? 1));
    const pitchRatio = (clip.audioDsp?.pitch ?? 0) !== 0 ? Math.pow(2, (clip.audioDsp?.pitch ?? 0) / 12) : 1;

    const bufOffset = Math.max(0, (clip.trimStart || 0) - decoded.startOffsetSec);
    if (bufOffset >= decoded.buffer.duration) continue;

    const playDur = Math.min(clip.duration, (decoded.buffer.duration - bufOffset) / speed);
    if (playDur <= 0.005) continue;

    const src = offCtx.createBufferSource();
    if (Math.abs(speed - 1) > 0.01) {
      src.buffer = stretchAudioBufferPreservePitch(offCtx, decoded.buffer, bufOffset, playDur * speed, speed);
      src.playbackRate.value = pitchRatio;
    } else {
      src.buffer = decoded.buffer;
      src.playbackRate.value = pitchRatio;
    }

    const envGain = offCtx.createGain();
    if (audioEngine.hasActiveDsp(clip)) {
      const dspChain = audioEngine.buildDspNodes(offCtx, offCtx.destination, envGain);
      audioEngine.applyDspParams(offCtx, dspChain, clip, 1, false, 0);
    } else {
      envGain.connect(offCtx.destination);
    }

    const steps = Math.max(2, Math.min(400, Math.ceil(clip.duration * 30)));
    const curve = new Float32Array(steps);
    const fadeIn = Math.max(0, clip.fadeIn || 0);
    const fadeOut = Math.max(0, clip.fadeOut || 0);
    for (let i = 0; i < steps; i += 1) {
      const localT = (i / (steps - 1)) * clip.duration;
      let fadeAlpha = 1;
      if (fadeIn > 0 && localT < fadeIn) fadeAlpha *= Math.max(0, localT / fadeIn);
      if (fadeOut > 0 && clip.duration - localT < fadeOut) fadeAlpha *= Math.max(0, (clip.duration - localT) / fadeOut);
      const rawVol = evaluateKeyframes(clip.keyframes?.volume, localT + (clip.motionOffset || 0), clip.volume ?? 1);
      const kfVol = rawVol > 2 ? rawVol / 100 : rawVol;
      curve[i] = Math.max(0, Math.min(2, kfVol * fadeAlpha * parentGain));
    }
    envGain.gain.setValueCurveAtTime(curve, Math.max(0, start), Math.max(0.01, clip.duration));

    src.connect(envGain);
    if (Math.abs(speed - 1) > 0.01) {
      src.start(Math.max(0, start), 0, playDur * pitchRatio);
    } else {
      src.start(Math.max(0, start), bufOffset, playDur * pitchRatio);
    }
    scheduledCount += 1;
  }

  if (scheduledCount === 0) return null;
  return offCtx.startRendering();
}

async function encodeAudioBufferToChunks(audioBuffer, format = 'mp4', onCheckAbort) {
  const sampleRate = audioBuffer.sampleRate;
  const chCount = Math.min(2, audioBuffer.numberOfChannels);
  const totalFrames = audioBuffer.length;
  const ch0 = audioBuffer.getChannelData(0);
  const ch1 = chCount > 1 ? audioBuffer.getChannelData(1) : ch0;

  let encCodec = 'opus';
  let muxCodec = 'Opus';
  if (format === 'mp4') {
    const aacSup = await AudioEncoder.isConfigSupported({ codec: 'mp4a.40.2', sampleRate, numberOfChannels: 2, bitrate: 128_000 }).catch(() => ({ supported: false }));
    if (aacSup.supported) {
      encCodec = 'mp4a.40.2';
      muxCodec = 'mp4a';
    }
  }
  const sup = await AudioEncoder.isConfigSupported({ codec: encCodec, sampleRate, numberOfChannels: 2, bitrate: 128_000 }).catch(() => ({ supported: false }));
  if (!sup.supported) return { chunks: [], muxCodec, description: null };

  const chunks = [];
  let audioDescription = null;
  let encError = null;
  const encoder = new AudioEncoder({
    output: (chunk, metadata) => {
      if (!audioDescription && metadata?.decoderConfig?.description) {
        const raw = metadata.decoderConfig.description;
        audioDescription = raw instanceof Uint8Array ? new Uint8Array(raw) : new Uint8Array(raw);
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      chunks.push({ data, timestampUs: chunk.timestamp, durationUs: chunk.duration || 20_000 });
    },
    error: (err) => { encError = err; },
  });
  encoder.configure({ codec: encCodec, sampleRate, numberOfChannels: 2, bitrate: 128_000 });

  const blockFrames = encCodec === 'mp4a.40.2' ? 1024 : 960;
  for (let offset = 0; offset < totalFrames; offset += blockFrames) {
    onCheckAbort?.();
    if (encError) break;
    const count = Math.min(blockFrames, totalFrames - offset);
    const planar = new Float32Array(count * 2);
    planar.set(ch0.subarray(offset, offset + count), 0);
    planar.set(ch1.subarray(offset, offset + count), count);
    const ad = new AudioData({
      format: 'f32-planar',
      sampleRate,
      numberOfFrames: count,
      numberOfChannels: 2,
      timestamp: Math.round((offset / sampleRate) * 1_000_000),
      data: planar,
    });
    encoder.encode(ad);
    ad.close();
  }
  await encoder.flush();
  encoder.close();
  if (encError) throw encError;
  return { chunks, muxCodec, description: audioDescription };
}

async function pickWebCodecsVideoConfig(width, height, fps, targetHeight, format = 'mp4') {
  const bitrate = targetHeight >= 1080 ? 6_000_000 : targetHeight >= 720 ? 3_500_000 : 1_800_000;
  const mp4Options = [
    { codec: 'avc1.64002a', muxCodec: 'avc1', format: 'mp4', avc: { format: 'avc' } },
    { codec: 'avc1.4d002a', muxCodec: 'avc1', format: 'mp4', avc: { format: 'avc' } },
    { codec: 'avc1.42001f', muxCodec: 'avc1', format: 'mp4', avc: { format: 'avc' } },
  ];
  const webmOptions = [
    { codec: 'vp8', muxCodec: 'V_VP8', format: 'webm' },
    { codec: 'vp09.00.10.08', muxCodec: 'V_VP9', format: 'webm' },
  ];
  const ordered = format === 'mp4' ? [...mp4Options, ...webmOptions] : webmOptions;
  for (const opt of ordered) {
    const cfg = { codec: opt.codec, width, height, bitrate, framerate: fps, ...(opt.avc ? { avc: opt.avc } : {}) };
    const sup = await VideoEncoder.isConfigSupported(cfg).catch(() => ({ supported: false }));
    if (sup.supported) return { cfg, muxCodec: opt.muxCodec, format: opt.format };
  }
  return null;
}

async function exportParallelWorkers({
  project,
  stageRenderer,
  totalDuration,
  totalFrames,
  width,
  height,
  fps,
  videoChoice,
  mp4TrackCache,
  mp4VideoSupportMap,
  audioPromise,
  onProgress,
  signal,
}) {
  const cores = typeof navigator !== 'undefined' ? (navigator.hardwareConcurrency || 4) : 4;
  const workerCount = Math.min(3, Math.max(2, Math.floor(cores / 4) || 2));
  const stageVisualizerMode = stageRenderer.getState?.()?.stageVisualizerMode || 'none';

  // Clone serializable project metadata + Blobs (images + videos) for zero-DOM worker execution
  const workerMedia = [];
  for (const a of project.mediaLibrary || []) {
    if (a.type === 'image') {
      let imgBlob = a.blob || null;
      if (!imgBlob && a.element) {
        try {
          const w = a.element.naturalWidth || a.width || 640;
          const h = a.element.naturalHeight || a.height || 360;
          const tc = document.createElement('canvas');
          tc.width = w;
          tc.height = h;
          tc.getContext('2d').drawImage(a.element, 0, 0, w, h);
          imgBlob = await new Promise((res) => tc.toBlob(res, 'image/png'));
        } catch {}
      }
      workerMedia.push({ id: a.id, type: a.type, name: a.name, width: a.width, height: a.height, duration: a.duration, blob: imgBlob });
    } else if (a.type === 'video' && a.blob) {
      workerMedia.push({ id: a.id, type: a.type, name: a.name, width: a.width, height: a.height, duration: a.duration, blob: a.blob });
    } else {
      workerMedia.push({ id: a.id, type: a.type, name: a.name, width: a.width, height: a.height, duration: a.duration });
    }
  }
  const workerProject = {
    ...project,
    mediaLibrary: workerMedia,
  };
  const mp4VideoTracks = [];
  for (const [aid, tracks] of mp4TrackCache.entries()) {
    if (tracks?.video && mp4VideoSupportMap.get(aid)) {
      mp4VideoTracks.push([aid, tracks.video]);
    }
  }

  const workers = [];
  const abortHandler = () => {
    for (const w of workers) try { w.terminate(); } catch {}
  };
  signal?.addEventListener('abort', abortHandler, { once: true });

  try {
    const donePerShard = new Array(workerCount).fill(0);
    const workerUrl = new URL('./export-worker.js', import.meta.url);
    const baseSpan = Math.ceil(totalFrames / workerCount);

    const shardPromises = Array.from({ length: workerCount }, (_, idx) => {
      const startFrame = idx * baseSpan;
      const endFrame = Math.min(totalFrames, (idx + 1) * baseSpan);
      if (startFrame >= endFrame) return Promise.resolve({ chunks: [], decoderDescription: null });

      return new Promise((resolve, reject) => {
        const w = new Worker(workerUrl, { type: 'module' });
        workers.push(w);
        w.onmessage = (ev) => {
          const msg = ev.data;
          if (msg.type === 'progress') {
            donePerShard[msg.shardIndex] = msg.done;
            const totalDone = donePerShard.reduce((a, b) => a + b, 0);
            onProgress?.(0.08 + (0.89 * totalDone) / totalFrames, (totalDone / totalFrames) * totalDuration, `Encoding parallel shards (${workerCount}×)…`);
          } else if (msg.type === 'done') {
            w.terminate();
            resolve({ chunks: msg.chunks, decoderDescription: msg.decoderDescription || null });
          } else if (msg.type === 'error') {
            w.terminate();
            reject(new Error(msg.message));
          }
        };
        w.onerror = (err) => {
          w.terminate();
          reject(err?.error || new Error(err?.message || 'Export worker failed'));
        };

        // Note: ImageBitmap cannot be transferred to >1 worker, so only video blobs + metadata need zero-transfer clone,
        // and each worker clones its own ImageBitmap slice via blob/element when present
        w.postMessage({
          shardIndex: idx,
          project: workerProject,
          mp4VideoTracks,
          width,
          height,
          fps,
          totalDuration,
          startFrame,
          endFrame,
          videoConfig: videoChoice.cfg,
          stageVisualizerMode,
        });
      });
    });

    const [shardResults, audioEnc] = await Promise.all([Promise.all(shardPromises), audioPromise]);
    if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
    const audioChunks = audioEnc?.chunks || [];

    if (videoChoice.format === 'mp4') {
      const muxer = new Mp4Muxer({
        width,
        height,
        hasAudio: audioChunks.length > 0,
        audioCodec: audioEnc?.muxCodec || 'Opus',
        audioSampleRate: 48000,
        audioChannels: 2,
      });
      if (audioEnc?.description) muxer.setAudioDescription(audioEnc.description);
      for (const sh of shardResults) {
        if (sh.decoderDescription) muxer.setVideoDescription(sh.decoderDescription);
        for (const vc of sh.chunks) {
          muxer.addSample(true, new Uint8Array(vc.buffer), vc.timestamp, vc.duration || Math.round(1_000_000 / fps), vc.type === 'key');
        }
      }
      for (const ac of audioChunks) {
        muxer.addAudioChunk(ac.data, ac.timestampUs, ac.durationUs || 20_000);
      }
      return muxer.finalize(totalDuration);
    }

    const muxer = new WebmMuxer({
      width,
      height,
      codec: videoChoice.muxCodec,
      hasAudio: audioChunks.length > 0,
      audioSampleRate: 48000,
      audioChannels: 2,
    });

    let audioIdx = 0;
    for (const sh of shardResults) {
      for (const vc of sh.chunks) {
        while (audioIdx < audioChunks.length && audioChunks[audioIdx].timestampUs <= vc.timestamp) {
          muxer.addAudioChunk(audioChunks[audioIdx].data, audioChunks[audioIdx].timestampUs);
          audioIdx += 1;
        }
        muxer.addSample(1, new Uint8Array(vc.buffer), vc.timestamp, vc.type === 'key');
      }
    }
    while (audioIdx < audioChunks.length) {
      muxer.addAudioChunk(audioChunks[audioIdx].data, audioChunks[audioIdx].timestampUs);
      audioIdx += 1;
    }

    return muxer.finalize(totalDuration);
  } finally {
    signal?.removeEventListener('abort', abortHandler);
    for (const w of workers) try { w.terminate(); } catch {}
  }
}

async function exportViaWebCodecs({
  project,
  stageRenderer,
  totalDuration,
  targetHeight,
  fps,
  aspectRatio,
  format = 'mp4',
  onProgress,
  signal,
}) {
  const ratio = aspectRatio.width / aspectRatio.height;
  const height = targetHeight & ~1;
  const width = Math.max(2, Math.round((height * ratio) / 2) * 2);
  const videoChoice = await pickWebCodecsVideoConfig(width, height, fps, targetHeight, format);
  if (!videoChoice) throw new Error('WebCodecs VideoEncoder unavailable');
  const resolvedFmt = videoChoice.format;
  const outMime = resolvedFmt === 'mp4' ? 'video/mp4' : 'video/webm';

  const checkAbort = () => {
    if (signal?.aborted) throw new DOMException('Export cancelled', 'AbortError');
  };

  const tStartWall = performance.now();
  const assetMap = new Map((project.mediaLibrary || []).map((a) => [a.id, a]));
  const usedAssetRanges = collectUsedAssetRanges(project.clips);
  const mp4TrackCache = new Map();
  const mp4VideoSupportMap = new Map();

  onProgress?.(0.02, 0, 'Indexing source media…');
  for (const [assetId, info] of usedAssetRanges.entries()) {
    checkAbort();
    const asset = assetMap.get(assetId);
    if (!asset?.blob) continue;
    // Skip parsing audio-only files or < 90MB audio-only tracks; decodeAudioData handles those directly
    const needsMp4Index = info.isVideo || (info.isAudio && asset.blob.size > 90 * 1024 * 1024);
    if (!needsMp4Index) continue;
    let tracks = await parseMp4Tracks(asset.blob, { maxEndSec: info.maxEndSec, deadlineMs: 30000 }).catch(() => null);
    if (!tracks || (!tracks.video?.samples?.length && !tracks.audio?.samples?.length)) {
      tracks = await parseWebmTracks(asset.blob, { maxEndSec: info.maxEndSec, deadlineMs: 30000 }).catch(() => null);
    }
    if (tracks) {
      mp4TrackCache.set(asset.id, tracks);
      if (tracks.video?.samples?.length) {
        const vdSup = await VideoDecoder.isConfigSupported(tracks.video.config).catch(() => ({ supported: false }));
        mp4VideoSupportMap.set(asset.id, vdSup.supported);
      }
    }
  }

  const encodeAudioPromise = (async () => {
    const mixedAudioBuffer = await renderOfflineAudioMix(project, totalDuration, assetMap, mp4TrackCache);
    checkAbort();
    let enc = { chunks: [], muxCodec: 'Opus', description: null };
    if (mixedAudioBuffer && typeof AudioEncoder !== 'undefined') {
      enc = await encodeAudioBufferToChunks(mixedAudioBuffer, resolvedFmt, checkAbort);
    }
    return { mixedAudioBuffer, ...enc };
  })();

  const totalFrames = Math.max(1, Math.round(totalDuration * fps));
  const usedVideoIds = [...usedAssetRanges.entries()].filter(([, v]) => v.isVideo).map(([id]) => id);
  const allVideosWorkerReady = usedVideoIds.every((id) => mp4VideoSupportMap.get(id) === true);
  const stageVisualizerMode = stageRenderer.getState?.()?.stageVisualizerMode || 'none';
  const hasVisualizer = stageVisualizerMode !== 'none'
    || (project.clips || []).some((c) => c.elementData?.kind === 'visualizer');

  // Parallel Web Worker sharding for multi-core speedup whenever >= 3s and videos are WebCodecs-decodable
  if (typeof Worker !== 'undefined' && typeof OffscreenCanvas !== 'undefined' && totalFrames >= 90 && allVideosWorkerReady && !hasVisualizer) {
    onProgress?.(0.06, 0, 'Mixing audio & encoding parallel shards…');
    const blob = await exportParallelWorkers({
      project,
      stageRenderer,
      totalDuration,
      totalFrames,
      width,
      height,
      fps,
      videoChoice,
      mp4TrackCache,
      mp4VideoSupportMap,
      audioPromise: encodeAudioPromise,
      onProgress,
      signal,
    });
    const elapsedSec = Math.max(0.05, (performance.now() - tStartWall) / 1000);
    onProgress?.(1, totalDuration, 'Complete');
    return {
      blob,
      width,
      height,
      mimeType: outMime,
      format: resolvedFmt,
      elapsedSec,
      speedup: totalDuration / elapsedSec,
      mode: 'webcodecs-parallel',
    };
  }

  onProgress?.(0.06, 0, 'Mixing offline audio…');
  const { mixedAudioBuffer, chunks: audioChunks, muxCodec: audioMuxCodec, description: audioDescription } = await encodeAudioPromise;

  if (mixedAudioBuffer) audioEngine.setOfflineExportAudio(mixedAudioBuffer, 0);

  const muxer = resolvedFmt === 'mp4'
    ? new Mp4Muxer({
      width,
      height,
      hasAudio: audioChunks.length > 0,
      audioCodec: audioMuxCodec || 'Opus',
      audioSampleRate: 48000,
      audioChannels: 2,
    })
    : new WebmMuxer({
      width,
      height,
      codec: videoChoice.muxCodec,
      hasAudio: audioChunks.length > 0,
      audioSampleRate: 48000,
      audioChannels: 2,
    });
  if (resolvedFmt === 'mp4' && audioDescription) muxer.setAudioDescription(audioDescription);

  let audioIdx = 0;
  let encodeError = null;
  const videoEncoder = new VideoEncoder({
    output: (chunk, metadata) => {
      if (resolvedFmt === 'mp4') {
        muxer.addVideoChunk(chunk, metadata);
      } else {
        while (audioIdx < audioChunks.length && audioChunks[audioIdx].timestampUs <= chunk.timestamp) {
          muxer.addAudioChunk(audioChunks[audioIdx].data, audioChunks[audioIdx].timestampUs);
          audioIdx += 1;
        }
        muxer.addVideoChunk(chunk);
      }
    },
    error: (err) => { encodeError = err; },
  });
  videoEncoder.configure({ ...videoChoice.cfg, latencyMode: 'realtime' });

  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d', { alpha: false });

  const cursors = new Map();
  const overrides = new Map();
  stageRenderer.setExportFrameOverrides(overrides);

  try {
    const frameDurUs = Math.round(1_000_000 / fps);
    const keyInterval = Math.max(15, fps * 2);

    const resolveActiveVideoClips = (clips, clock, list = []) => {
      for (const c of clips || []) {
        if (clock < c.start || clock >= c.start + c.duration) continue;
        if (c.children?.length) resolveActiveVideoClips(c.children, clock - c.start + (c.trimStart || 0), list);
        else if (c.mediaType === 'video' && c.assetId && !c.elementData) list.push(c);
      }
      return list;
    };

    let lastYield = performance.now();
    for (let f = 0; f < totalFrames; f += 1) {
      checkAbort();
      if (encodeError) throw encodeError;

      const t = Math.min(totalDuration - 1e-4, f / fps);
      const activeVideos = resolveActiveVideoClips(project.clips, t);
      const activeIds = new Set(activeVideos.map((c) => c.id));

      for (const [cid, cur] of cursors.entries()) {
        if (!activeIds.has(cid)) {
          cur.close();
          cursors.delete(cid);
          overrides.delete(cid);
        }
      }

      for (const clip of activeVideos) {
        const asset = assetMap.get(clip.assetId);
        if (!asset) continue;
        const speed = Math.max(0.25, Math.min(4, clip.speed ?? 1));
        const freeze = getEffectStack(clip).includes('frameFreeze');
        const localT = freeze ? 0 : Math.max(0, t - clip.start);
        const srcTime = (clip.trimStart || 0) + localT * speed;

        let cursor = cursors.get(clip.id);
        if (!cursor) {
          const mp4Tracks = mp4TrackCache.get(asset.id);
          if (mp4Tracks?.video && mp4VideoSupportMap.get(asset.id) && asset.blob) {
            const clipSrcStart = Math.max(clip.trimStart || 0, srcTime - 0.05);
            const clipSrcEnd = (clip.trimStart || 0) + clip.duration * speed + 0.5;
            cursor = new Mp4VideoCursor(asset.blob, mp4Tracks.video, clipSrcStart, clipSrcEnd);
          }
          if (!cursor) cursor = new FallbackDomVideoCursor(asset);
          cursors.set(clip.id, cursor);
        }

        let frame = null;
        try {
          frame = await cursor.stepTo(srcTime);
        } catch (decErr) {
          if (cursor instanceof Mp4VideoCursor) {
            console.warn('Mp4VideoCursor error on clip, switching clip to DOM fallback:', decErr);
            cursor.close();
            cursor = new FallbackDomVideoCursor(asset);
            cursors.set(clip.id, cursor);
            frame = await cursor.stepTo(srcTime);
          }
        }
        if (frame) overrides.set(clip.id, frame);
      }

      audioEngine.setOfflineExportAudio(mixedAudioBuffer, t);
      stageRenderer.renderFrameAt(t, ctx, width, height);

      while (videoEncoder.encodeQueueSize > 8 && !encodeError) {
        await yieldToUi();
      }
      checkAbort();
      if (encodeError) throw encodeError;

      const vf = new VideoFrame(offscreen, { timestamp: f * frameDurUs, duration: frameDurUs });
      videoEncoder.encode(vf, { keyFrame: f % keyInterval === 0 });
      vf.close();

      const now = performance.now();
      if (now - lastYield > 80 || f === totalFrames - 1) {
        lastYield = now;
        onProgress?.(0.08 + (0.89 * (f + 1)) / totalFrames, t, `Encoding fast ${resolvedFmt.toUpperCase()}…`);
        await yieldToUi();
      }
    }

    await videoEncoder.flush();
    while (audioIdx < audioChunks.length) {
      if (resolvedFmt === 'mp4') {
        muxer.addAudioChunk(audioChunks[audioIdx].data, audioChunks[audioIdx].timestampUs, audioChunks[audioIdx].durationUs || 20_000);
      } else {
        muxer.addAudioChunk(audioChunks[audioIdx].data, audioChunks[audioIdx].timestampUs);
      }
      audioIdx += 1;
    }

    const blob = muxer.finalize(totalDuration);
    const elapsedSec = Math.max(0.05, (performance.now() - tStartWall) / 1000);
    onProgress?.(1, totalDuration, 'Complete');
    return {
      blob,
      width,
      height,
      mimeType: outMime,
      format: resolvedFmt,
      elapsedSec,
      speedup: totalDuration / elapsedSec,
      mode: 'webcodecs',
    };
  } finally {
    stageRenderer.setExportFrameOverrides(null);
    audioEngine.setOfflineExportAudio(null, 0);
    for (const cur of cursors.values()) cur.close();
    cursors.clear();
    overrides.clear();
    try { videoEncoder.close(); } catch {}
  }
}

async function exportViaMediaRecorder({
  project,
  stageRenderer,
  totalDuration,
  targetHeight = 720,
  fps = 30,
  aspectRatio,
  onProgress,
  signal,
}) {
  const mimeType = pickSupportedWebmMime();
  if (mimeType === null) {
    throw new Error('MediaRecorder API is unavailable in this browser.');
  }

  const ratio = aspectRatio.width / aspectRatio.height;
  const height = targetHeight;
  const width = Math.round((height * ratio) / 2) * 2;

  const offscreen = document.createElement('canvas');
  offscreen.width = width;
  offscreen.height = height;
  const ctx = offscreen.getContext('2d');

  const videoStream = offscreen.captureStream(fps);
  const combinedTracks = [...videoStream.getVideoTracks()];
  try {
    const audioStream = audioEngine.getExportAudioStream();
    combinedTracks.push(...audioStream.getAudioTracks());
  } catch {}

  const stream = new MediaStream(combinedTracks);
  const chunks = [];
  const recorderOpts = mimeType ? { mimeType, videoBitsPerSecond: targetHeight >= 1080 ? 5_000_000 : 2_500_000 } : {};
  const recorder = new MediaRecorder(stream, recorderOpts);

  recorder.ondataavailable = (ev) => {
    if (ev.data && ev.data.size > 0) chunks.push(ev.data);
  };

  const stopPromise = new Promise((resolve, reject) => {
    recorder.onstop = () => resolve(new Blob(chunks, { type: mimeType || 'video/webm' }));
    recorder.onerror = (ev) => reject(ev.error || new Error('MediaRecorder export failed.'));
  });

  recorder.start(250);
  const startWall = performance.now();

  return new Promise((resolve, reject) => {
    const cleanupMedia = () => {
      stageRenderer.syncMediaElements(project, 0, false, true);
    };

    const tick = () => {
      if (signal?.aborted) {
        try { recorder.stop(); } catch {}
        cleanupMedia();
        reject(new DOMException('Export cancelled', 'AbortError'));
        return;
      }

      const elapsed = (performance.now() - startWall) / 1000;
      const t = Math.min(totalDuration, elapsed);

      stageRenderer.syncMediaElements(project, t, true, false);
      stageRenderer.renderFrameAt(t, ctx, width, height);
      onProgress?.(Math.min(0.99, t / totalDuration), t);

      if (elapsed >= totalDuration) {
        cleanupMedia();
        setTimeout(() => {
          try {
            recorder.stop();
          } catch (err) {
            reject(err);
            return;
          }
          stopPromise.then((blob) => {
            const elapsedSec = Math.max(0.05, (performance.now() - startWall) / 1000);
            onProgress?.(1, totalDuration);
            resolve({
              blob,
              width,
              height,
              mimeType: mimeType || 'video/webm',
              elapsedSec,
              speedup: totalDuration / elapsedSec,
              mode: 'mediarecorder',
            });
          }, reject);
        }, 180);
        return;
      }
      setTimeout(tick, Math.round(1000 / fps));
    };

    tick();
  });
}

export async function exportTimelineToVideo(options) {
  const { totalDuration } = options;
  if (totalDuration <= 0.05) {
    throw new Error('Add at least one clip to the timeline before exporting.');
  }
  const hasWebCodecs = typeof VideoEncoder !== 'undefined' && typeof VideoFrame !== 'undefined';
  if (hasWebCodecs) {
    try {
      return await exportViaWebCodecs({ format: 'mp4', ...options });
    } catch (err) {
      if (err?.name === 'AbortError') throw err;
      console.warn('WebCodecs export failed, falling back to MediaRecorder:', err);
    }
  }
  return exportViaMediaRecorder(options);
}

export const exportTimelineToWebm = exportTimelineToVideo;
