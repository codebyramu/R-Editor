/**
 * Module Web Worker for parallel shard rendering & WebCodecs encoding during video export.
 * Renders a contiguous range [startFrame, endFrame) using StageRenderer on OffscreenCanvas.
 */

import { StageRenderer } from './stage-renderer.js';
import { Mp4VideoCursor } from './mp4-demuxer.js';
import { getEffectStack } from './effect-stacks.js';

function resolveActiveVideoClips(clips, clock, list = []) {
  for (const c of clips || []) {
    if (clock < c.start || clock >= c.start + c.duration) continue;
    if (c.children?.length) resolveActiveVideoClips(c.children, clock - c.start + (c.trimStart || 0), list);
    else if (c.mediaType === 'video' && c.assetId && !c.elementData) list.push(c);
  }
  return list;
}

self.onmessage = async (ev) => {
  const {
    shardIndex,
    project,
    mp4VideoTracks,
    width,
    height,
    fps,
    totalDuration,
    startFrame,
    endFrame,
    videoConfig,
    stageVisualizerMode,
  } = ev.data;

  // Hydrate image blobs locally per worker into ImageBitmap for zero-DOM rendering
  const bitmaps = [];
  for (const a of project.mediaLibrary || []) {
    if (a.type === 'image' && a.blob) {
      a.element = await createImageBitmap(a.blob).catch(() => null);
      if (a.element) bitmaps.push(a.element);
    }
  }

  const assetMap = new Map((project.mediaLibrary || []).map((a) => [a.id, a]));
  const mp4Map = new Map(mp4VideoTracks || []);
  const cursors = new Map();
  const overrides = new Map();
  const renderer = new StageRenderer(null, () => ({ project, stageVisualizerMode }));
  renderer.setExportFrameOverrides(overrides);

  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext('2d', { alpha: false });

  const encodedChunks = [];
  const transferBuffers = [];
  let decoderDescription = null;
  let encodeError = null;
  let encWaiters = [];
  const encoder = new VideoEncoder({
    output: (chunk, metadata) => {
      if (!decoderDescription && metadata?.decoderConfig?.description) {
        const raw = metadata.decoderConfig.description;
        const copy = raw instanceof Uint8Array ? new Uint8Array(raw) : new Uint8Array(raw);
        decoderDescription = copy.buffer;
      }
      const data = new Uint8Array(chunk.byteLength);
      chunk.copyTo(data);
      encodedChunks.push({ buffer: data.buffer, timestamp: chunk.timestamp, duration: chunk.duration || 0, type: chunk.type });
      transferBuffers.push(data.buffer);
    },
    error: (err) => {
      encodeError = err;
      while (encWaiters.length) encWaiters.shift()();
    },
  });
  encoder.ondequeue = () => {
    while (encWaiters.length) encWaiters.shift()();
  };
  encoder.configure({ ...videoConfig, latencyMode: 'realtime' });

  try {
    const frameDurUs = Math.round(1_000_000 / fps);
    const keyInterval = Math.max(15, fps * 2);
    let lastReport = 0;

    for (let f = startFrame; f < endFrame; f += 1) {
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
          const vTrack = mp4Map.get(asset.id);
          if (vTrack && asset.blob) {
            // Start decoding directly at this shard's initial srcTime instead of clip.trimStart=0
            const clipSrcStart = Math.max(clip.trimStart || 0, srcTime - 0.05);
            const clipSrcEnd = (clip.trimStart || 0) + clip.duration * speed + 0.5;
            cursor = new Mp4VideoCursor(asset.blob, vTrack, clipSrcStart, clipSrcEnd);
            cursors.set(clip.id, cursor);
          }
        }
        if (cursor) {
          const frame = await cursor.stepTo(srcTime);
          if (frame) overrides.set(clip.id, frame);
        }
      }

      renderer.renderFrameAt(t, ctx, width, height);

      while (encoder.encodeQueueSize > 8 && !encodeError) {
        await new Promise((r) => encWaiters.push(r));
      }
      if (encodeError) throw encodeError;

      const vf = new VideoFrame(canvas, { timestamp: f * frameDurUs, duration: frameDurUs });
      encoder.encode(vf, { keyFrame: f === startFrame || ((f - startFrame) % keyInterval === 0) });
      vf.close();

      const now = performance.now();
      if (now - lastReport > 120 || f === endFrame - 1) {
        lastReport = now;
        self.postMessage({ type: 'progress', shardIndex, done: (f - startFrame) + 1 });
      }
    }

    await encoder.flush();
    if (decoderDescription) transferBuffers.push(decoderDescription);
    self.postMessage({ type: 'done', shardIndex, chunks: encodedChunks, decoderDescription }, transferBuffers);
  } catch (err) {
    self.postMessage({ type: 'error', shardIndex, message: err?.message || String(err) });
  } finally {
    for (const cur of cursors.values()) cur.close();
    cursors.clear();
    overrides.clear();
    for (const b of bitmaps) try { b.close(); } catch {}
    try { encoder.close(); } catch {}
  }
};
