/**
 * Local media ingestion, filmstrip & waveform extraction, procedural content library assets,
 * Web Audio PCM synthesis, and MediaDevices capture.
 */

import { saveMediaBlob, loadMediaBlob } from './project-store.js';

export function uid(prefix = 'id') {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

export function classifyMime(file) {
  const t = (file.type || '').toLowerCase();
  const n = (file.name || '').toLowerCase();
  if (t.startsWith('video/') || /\.(mp4|webm|mov|mkv|ogg)$/.test(n)) return 'video';
  if (t.startsWith('audio/') || /\.(mp3|wav|ogg|aac|m4a|flac)$/.test(n)) return 'audio';
  return 'image';
}

function createThumbSvg(label, colorA, colorB) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="320" height="180" viewBox="0 0 320 180">
    <defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0%" stop-color="${colorA}"/><stop offset="100%" stop-color="${colorB}"/></linearGradient></defs>
    <rect width="320" height="180" fill="url(#g)"/>
    <text x="160" y="96" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="16" font-weight="600">${label.replace(/[<>&]/g, '')}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function captureVideoFrame(videoEl) {
  try {
    const canvas = document.createElement('canvas');
    canvas.width = 240;
    canvas.height = 135;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.68);
  } catch {
    return null;
  }
}

function ensureHydrateHost() {
  if (typeof document === 'undefined' || !document.body) return null;
  let host = document.getElementById('media-hydrate-host');
  if (!host) {
    host = document.createElement('div');
    host.id = 'media-hydrate-host';
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0.001;pointer-events:none;overflow:hidden;z-index:-1;';
    document.body.appendChild(host);
  }
  return host;
}

async function extractAudioWaveform(blob, barCount = 44) {
  const fallback = Array.from({ length: barCount }, (_, i) => Math.round(25 + 60 * Math.abs(Math.sin(i * 0.48) * Math.cos(i * 0.19))));
  if (!blob || blob.size > 25 * 1024 * 1024) return fallback;
  let ctx = null;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return fallback;
    ctx = new AudioCtx();
    const buf = await blob.arrayBuffer();
    const decoded = await Promise.race([
      ctx.decodeAudioData(buf),
      new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 2000)),
    ]);
    const channel = decoded.getChannelData(0);
    const step = Math.max(1, Math.floor(channel.length / barCount));
    const peaks = [];
    for (let i = 0; i < barCount; i += 1) {
      let peak = 0;
      const start = i * step;
      for (let j = 0; j < step && start + j < channel.length; j += Math.max(1, Math.floor(step / 24))) {
        peak = Math.max(peak, Math.abs(channel[start + j]));
      }
      peaks.push(Math.max(12, Math.min(96, Math.round(peak * 100))));
    }
    return peaks;
  } catch {
    return fallback;
  } finally {
    ctx?.close?.().catch(() => {});
  }
}

export function hydrateMediaAsset(assetMeta, blob, onLateUpdate = null) {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const base = { ...assetMeta, objectUrl: url, blob };

    if (assetMeta.type === 'image') {
      const img = new Image();
      img.onload = () => {
        resolve({
          ...base,
          element: img,
          width: img.naturalWidth || 1280,
          height: img.naturalHeight || 720,
          duration: assetMeta.duration || 5,
          thumbnailUrl: url,
          filmstrip: [url],
        });
      };
      img.onerror = () => {
        const fb = createThumbSvg(assetMeta.name, '#3a5af4', '#22217c');
        resolve({ ...base, duration: 5, thumbnailUrl: fb, filmstrip: [fb] });
      };
      img.src = url;
      return;
    }

    if (assetMeta.type === 'audio') {
      const audio = document.createElement('audio');
      audio.preload = 'auto';
      ensureHydrateHost()?.appendChild(audio);
      let settled = false;
      let resolvedAudio = null;
      const finishAudio = async (dur) => {
        if (settled) {
          if (resolvedAudio && dur > 0 && Math.abs((resolvedAudio.duration || 0) - dur) > 0.1) {
            resolvedAudio.duration = dur;
            onLateUpdate?.(resolvedAudio);
          }
          return;
        }
        settled = true;
        const waveform = Array.isArray(assetMeta.waveform) && assetMeta.waveform.length
          ? assetMeta.waveform
          : await extractAudioWaveform(blob);
        resolvedAudio = {
          ...base,
          element: audio,
          duration: dur,
          thumbnailUrl: createThumbSvg('Audio Waveform', '#2f55d4', '#1a2d78'),
          waveform,
        };
        resolve(resolvedAudio);
      };
      audio.onloadedmetadata = () => {
        const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : (assetMeta.duration || 5);
        finishAudio(dur);
      };
      audio.onerror = () => finishAudio(assetMeta.duration || 5);
      setTimeout(() => finishAudio(assetMeta.duration || 5), 4000);
      audio.src = url;
      return;
    }

    const video = document.createElement('video');
    video.preload = 'auto';
    video.muted = true;
    video.playsInline = true;
    video.style.cssText = 'width:2px;height:2px;display:block;';
    ensureHydrateHost()?.appendChild(video);

    let settled = false;
    let resolvedAsset = null;
    let metaWidth = 0;
    let metaHeight = 0;
    let metaDuration = 0;
    let firstFrameThumb = null;

    const applyUpdate = (thumb) => {
      const rawDur = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : metaDuration;
      const dur = rawDur > 0 ? rawDur : (assetMeta.duration || 5);
      const t = thumb || firstFrameThumb || createThumbSvg(assetMeta.name, '#546bff', '#273ac1');
      if (!settled) {
        settled = true;
        resolvedAsset = {
          ...base,
          element: video,
          width: video.videoWidth || metaWidth || 1280,
          height: video.videoHeight || metaHeight || 720,
          duration: dur,
          thumbnailUrl: t,
          filmstrip: [t],
        };
        resolve(resolvedAsset);
      } else if (resolvedAsset) {
        let changed = false;
        if (video.videoWidth > 0 && resolvedAsset.width !== video.videoWidth) {
          resolvedAsset.width = video.videoWidth;
          resolvedAsset.height = video.videoHeight || resolvedAsset.height;
          changed = true;
        }
        if (dur > 0 && Math.abs((resolvedAsset.duration || 0) - dur) > 0.1) {
          resolvedAsset.duration = dur;
          changed = true;
        }
        if ((thumb || firstFrameThumb) && resolvedAsset.thumbnailUrl?.startsWith('data:image/svg+xml')) {
          const nextThumb = thumb || firstFrameThumb;
          resolvedAsset.thumbnailUrl = nextThumb;
          resolvedAsset.filmstrip = [nextThumb];
          changed = true;
        }
        if (changed) onLateUpdate?.(resolvedAsset);
      }
    };

    video.onloadedmetadata = () => {
      if (Number.isFinite(video.duration) && video.duration > 0) metaDuration = video.duration;
      if (video.videoWidth > 0) metaWidth = video.videoWidth;
      if (video.videoHeight > 0) metaHeight = video.videoHeight;
      if (settled) applyUpdate(null);
    };
    video.onloadeddata = () => {
      firstFrameThumb = captureVideoFrame(video) || firstFrameThumb;
      const target = Math.min(0.25, (video.duration || 1) / 4);
      if (target <= 0.01 || Math.abs((video.currentTime || 0) - target) <= 0.01) {
        applyUpdate(firstFrameThumb);
        return;
      }
      try {
        video.currentTime = target;
      } catch {
        applyUpdate(firstFrameThumb);
      }
    };
    video.onseeked = () => applyUpdate(captureVideoFrame(video));
    video.onerror = () => applyUpdate(null);
    setTimeout(() => applyUpdate(video.readyState >= 2 ? captureVideoFrame(video) : null), 6000);
    video.src = url;
  });
}

export async function importLocalFile(file, onLateUpdate = null) {
  const id = uid('asset');
  const type = classifyMime(file);
  const meta = {
    id,
    name: file.name || 'Imported media',
    type,
    mimeType: file.type || 'application/octet-stream',
    size: file.size || 0,
    addedAt: Date.now(),
    duration: 5,
  };
  const asset = await hydrateMediaAsset(meta, file, onLateUpdate);
  if (file.size <= 1024 * 1024 * 1024) {
    saveMediaBlob(id, file, { ...meta, duration: asset.duration, width: asset.width, height: asset.height }).catch(() => false);
  }
  return asset;
}

export async function restoreLibraryAssets(savedLibrary = [], onLateUpdate = null) {
  return Promise.all(savedLibrary.map(async (meta) => {
    const record = await loadMediaBlob(meta.id);
    if (record?.blob) {
      return hydrateMediaAsset(meta, record.blob, onLateUpdate);
    }
    const relinkThumb = createThumbSvg(`${meta.name} (Click to relink)`, '#664328', '#2a1a10');
    return {
      ...meta,
      missingBlob: true,
      element: null,
      thumbnailUrl: relinkThumb,
      filmstrip: [relinkThumb],
    };
  }));
}

export async function generateSampleVisualClip(preset = 'studio') {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');

  const palettes = {
    studio: ['#090911', '#450426', '#ad2647', 'Ramu Editor Scene'],
    sunset: ['#1e1965', '#7611f0', '#e560ff', 'Purple Studio Backdrop'],
    cyber: ['#001a12', '#007869', '#37ba9d', 'Emerald Horizon'],
    shapeRect: ['#191922', '#546bff', '#8893ff', 'Geometric Frame'],
  };
  const [c1, c2, c3, label] = palettes[preset] || palettes.studio;

  const grad = ctx.createRadialGradient(640, 360, 40, 640, 360, 700);
  grad.addColorStop(0, c3);
  grad.addColorStop(0.55, c2);
  grad.addColorStop(1, c1);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.fillStyle = 'rgba(255,255,255,0.08)';
  ctx.beginPath();
  ctx.arc(640, 360, 210, 0, Math.PI * 2);
  ctx.fill();

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  const file = new File([blob], `${label.toLowerCase().replace(/\s+/g, '-')}.png`, { type: 'image/png' });
  return importLocalFile(file);
}

export async function generateShapeStickerAsset(shape = 'badge') {
  const canvas = document.createElement('canvas');
  canvas.width = 600;
  canvas.height = 600;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 600, 600);

  if (shape === 'circle') {
    ctx.fillStyle = '#7c2ae8';
    ctx.beginPath();
    ctx.arc(300, 300, 200, 0, Math.PI * 2);
    ctx.fill();
  } else if (shape === 'arrow') {
    ctx.fillStyle = '#e560ff';
    ctx.beginPath();
    ctx.moveTo(100, 240);
    ctx.lineTo(360, 240);
    ctx.lineTo(360, 140);
    ctx.lineTo(520, 300);
    ctx.lineTo(360, 460);
    ctx.lineTo(360, 360);
    ctx.lineTo(100, 360);
    ctx.closePath();
    ctx.fill();
  } else {
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 18;
    ctx.beginPath();
    ctx.roundRect(100, 150, 400, 300, 28);
    ctx.stroke();
  }

  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
  const file = new File([blob], `shape-${shape}.png`, { type: 'image/png' });
  return importLocalFile(file);
}

export async function generateSynthAudioAsset(kind = 'ambient') {
  const sampleRate = 22050;
  const presets = {
    ambient: { title: 'Night drive (intro).wav', dur: 6.0 },
    pulse: { title: 'Studio Pulse Beat.wav', dur: 6.0 },
    chime: { title: 'Logo Chime Sting.wav', dur: 2.0 },
    whoosh: { title: 'Transition Whoosh.wav', dur: 1.5 },
  };
  const cfg = presets[kind] || presets.ambient;
  const numSamples = Math.floor(sampleRate * cfg.dur);
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (offset, str) => {
    for (let i = 0; i < str.length; i += 1) view.setUint8(offset + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  for (let i = 0; i < numSamples; i += 1) {
    const t = i / sampleRate;
    const env = Math.min(1, t / 0.12) * Math.min(1, (cfg.dur - t) / 0.2);
    let sample = 0;
    if (kind === 'ambient') {
      sample = (Math.sin(2 * Math.PI * 220 * t) + 0.6 * Math.sin(2 * Math.PI * 277.18 * t) + 0.5 * Math.sin(2 * Math.PI * 329.63 * t)) * 0.25;
    } else if (kind === 'pulse') {
      const beat = Math.max(0, 1 - ((t * 2) % 1) * 2.5);
      sample = (Math.sin(2 * Math.PI * 110 * t) * beat * 0.6) + (Math.sin(2 * Math.PI * 440 * t) * 0.15);
    } else if (kind === 'chime') {
      const decay = Math.exp(-t * 2.4);
      sample = (Math.sin(2 * Math.PI * 523.25 * t) + 0.7 * Math.sin(2 * Math.PI * 659.25 * t) + 0.5 * Math.sin(2 * Math.PI * 783.99 * t)) * decay * 0.35;
    } else {
      const noise = Math.random() * 2 - 1;
      const bell = Math.sin((Math.PI * t) / cfg.dur);
      sample = noise * bell * 0.3;
    }
    const clamped = Math.max(-1, Math.min(1, sample * env));
    view.setInt16(44 + i * 2, clamped * 0x7fff, true);
  }

  const blob = new Blob([buffer], { type: 'audio/wav' });
  const file = new File([blob], cfg.title, { type: 'audio/wav' });
  return importLocalFile(file);
}

export async function startLocalCapture(mode) {
  if (!navigator.mediaDevices) {
    throw new Error('navigator.mediaDevices is unavailable in this browser context.');
  }
  if (mode === 'screen') {
    return navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
  }
  if (mode === 'camera') {
    return navigator.mediaDevices.getUserMedia({ video: true, audio: true });
  }
  return navigator.mediaDevices.getUserMedia({ audio: true });
}
