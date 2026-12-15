/**
 * Browser-native Canvas + Web Audio API muxed WebM video export engine.
 */

import { audioEngine } from './audio-engine.js';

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

export async function exportTimelineToWebm({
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
  if (totalDuration <= 0.05) {
    throw new Error('Add at least one clip to the timeline before exporting.');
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

      // Unmute media into Web Audio graph during live export capture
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
            onProgress?.(1, totalDuration);
            resolve({ blob, width, height, mimeType: mimeType || 'video/webm' });
          }, reject);
        }, 180);
        return;
      }
      setTimeout(tick, Math.round(1000 / fps));
    };

    tick();
  });
}
