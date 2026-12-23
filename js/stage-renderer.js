/**
 * Real-time Canvas 2D compositor supporting:
 * - Dynamic tracks & 26 track blend modes
 * - Per-clip combinable In / Loop / Out animations (0.2s - 5.0s)
 * - Keyframe interpolation & Custom Bezier / Easing evaluation + Speed Ramp
 * - Full 8-category Transitions + Outro transitions + Audio Crossfade
 * - Built-in Elements (1,199 Animated Emojis, 17 Callouts, 5 .rawr Intro Overlays)
 * - Rich / Vector / Secondary Text + 5 Live Audio Visualizers
 * - Web Audio DSP routing & per-clip media sync without asset collision
 */

import {
  EFFECTS,
  EFFECT_CATEGORIES,
  FILTERS,
  buildClipCssFilter,
  drawStyledVisual,
} from './effects-catalog.js';
import {
  evaluateClipAnimations,
  evaluateKeyframes,
  evaluateSpeedRamp,
} from './animations-engine.js';
import {
  TRANSITIONS,
  applyTransitionClip,
  computeTransitionState,
} from './transitions-catalog.js';
import { audioEngine, drawAudioVisualizer } from './audio-engine.js';
import {
  drawAnimatedIntroTemplate,
  drawCalloutGraphic,
  drawViralHudElement,
} from './elements-library.js';

import { valueAt, motionTime } from './composition.js';
import { getEffectStack } from './effect-stacks.js';

export { EFFECTS, EFFECT_CATEGORIES, FILTERS };

export const TRANSITION_PRESETS = Object.fromEntries(
  TRANSITIONS.map((t) => [t.id, { label: t.label, group: t.group }]),
);

function applyCrop(ctx, crop, width, height) {
  if (!crop) return;
  ctx.beginPath();
  ctx.rect(width * (crop.left / 100 - .5), height * (crop.top / 100 - .5),
    width * (1 - (crop.left + crop.right)/100), height * (1 - (crop.top + crop.bottom)/100));
  ctx.clip();
}

function drawTexturedTriangle(ctx, source, sourcePoints, targetPoints, width, height) {
  const [s0, s1, s2] = sourcePoints;
  const [t0, t1, t2] = targetPoints;
  const denominator = s0.x * (s1.y - s2.y) + s1.x * (s2.y - s0.y) + s2.x * (s0.y - s1.y);
  if (Math.abs(denominator) < 0.0001) return;

  const a = (t0.x * (s1.y - s2.y) + t1.x * (s2.y - s0.y) + t2.x * (s0.y - s1.y)) / denominator;
  const c = (t0.x * (s2.x - s1.x) + t1.x * (s0.x - s2.x) + t2.x * (s1.x - s0.x)) / denominator;
  const e = (t0.x * (s1.x * s2.y - s2.x * s1.y) + t1.x * (s2.x * s0.y - s0.x * s2.y) + t2.x * (s0.x * s1.y - s1.x * s0.y)) / denominator;
  const b = (t0.y * (s1.y - s2.y) + t1.y * (s2.y - s0.y) + t2.y * (s0.y - s1.y)) / denominator;
  const d = (t0.y * (s2.x - s1.x) + t1.y * (s0.x - s2.x) + t2.y * (s1.x - s0.x)) / denominator;
  const f = (t0.y * (s1.x * s2.y - s2.x * s1.y) + t1.y * (s2.x * s0.y - s0.x * s2.y) + t2.y * (s0.x * s1.y - s1.x * s0.y)) / denominator;

  ctx.save();
  ctx.beginPath();
  ctx.moveTo(t0.x, t0.y);
  ctx.lineTo(t1.x, t1.y);
  ctx.lineTo(t2.x, t2.y);
  ctx.closePath();
  ctx.clip();
  ctx.transform(a, b, c, d, e, f);
  ctx.drawImage(source, 0, 0, width, height);
  ctx.restore();
}

function drawCameraPOV(ctx, source, clip, localTime, width, height, layerDepth = 0, clear = true) {
  const zoom = Math.max(0.01, valueAt(clip, 'zoom', localTime));
  const x = width * valueAt(clip, 'cameraX', localTime) / 100;
  const y = height * valueAt(clip, 'cameraY', localTime) / 100;
  const z = valueAt(clip, 'cameraZ', localTime);
  const pitch = valueAt(clip, 'cameraPitch', localTime) * Math.PI / 180;
  const yaw = valueAt(clip, 'cameraYaw', localTime) * Math.PI / 180;
  const roll = valueAt(clip, 'roll', localTime) * Math.PI / 180;
  const focalLength = width * 1.5;
  const cameraDistance = Math.max(width * 0.35, focalLength - (z + layerDepth) * width * 0.006);
  if (clear) ctx.clearRect(0, 0, width, height);

  if (Math.abs(pitch) < 0.0001 && Math.abs(yaw) < 0.0001) {
    ctx.save();
    ctx.translate(width / 2 + x, height / 2 + y);
    ctx.rotate(roll);
    ctx.scale(zoom * focalLength / cameraDistance, zoom * focalLength / cameraDistance);
    ctx.translate(-width / 2, -height / 2);
    ctx.drawImage(source, 0, 0, width, height);
    ctx.restore();
    return;
  }

  const cosPitch = Math.cos(pitch), sinPitch = Math.sin(pitch);
  const cosYaw = Math.cos(yaw), sinYaw = Math.sin(yaw);
  const cosRoll = Math.cos(roll), sinRoll = Math.sin(roll);
  const project = (px, py) => {
    const worldX = px - width / 2;
    const worldY = py - height / 2;
    const yawX = worldX * cosYaw;
    const yawZ = -worldX * sinYaw;
    const pitchY = worldY * cosPitch - yawZ * sinPitch;
    const pitchZ = worldY * sinPitch + yawZ * cosPitch;
    const rotatedX = yawX * cosRoll - pitchY * sinRoll;
    const rotatedY = yawX * sinRoll + pitchY * cosRoll;
    const perspective = focalLength / Math.max(width * 0.15, cameraDistance + pitchZ);
    return {
      x: width / 2 + x + rotatedX * perspective * zoom,
      y: height / 2 + y + rotatedY * perspective * zoom,
    };
  };
  const columns = 10, rows = 6;
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const x0 = column * width / columns, x1 = (column + 1) * width / columns;
      const y0 = row * height / rows, y1 = (row + 1) * height / rows;
      const p00 = { x: x0, y: y0 }, p10 = { x: x1, y: y0 };
      const p01 = { x: x0, y: y1 }, p11 = { x: x1, y: y1 };
      drawTexturedTriangle(ctx, source, [p00, p10, p11], [project(x0, y0), project(x1, y0), project(x1, y1)], width, height);
      drawTexturedTriangle(ctx, source, [p00, p11, p01], [project(x0, y0), project(x1, y1), project(x0, y1)], width, height);
    }
  }
}

function computeClipEnvelope(clip, time) {
  let localTime = time - clip.start;
  const effectIds = getEffectStack(clip);
  const speed = (clip.effectSpeed ?? 50) / 50;
  const intensity = (clip.effectIntensity ?? 50) / 50;

  for (const effId of effectIds) {
    if (effId === 'frameFreeze') localTime = 0;
    else if (effId === 'frameSkipping' || effId === 'choppyEffect') {
      const step = 1 / Math.max(2, Math.round((effId === 'choppyEffect' ? 4 : 6) * speed));
      localTime = Math.floor(localTime / step) * step;
    }
  }

  let alpha = evaluateKeyframes(clip.keyframes?.opacity, localTime, clip.opacity ?? 1);
  const fadeIn = Math.max(0, clip.fadeIn || 0);
  const fadeOut = Math.max(0, clip.fadeOut || 0);
  if (fadeIn > 0 && localTime < fadeIn) alpha *= Math.max(0, localTime / fadeIn);
  if (fadeOut > 0 && clip.duration - localTime < fadeOut) alpha *= Math.max(0, (clip.duration - localTime) / fadeOut);

  let offsetX = 0;
  let offsetY = 0;
  let scaleX = 1;
  let scaleY = 1;
  let rotBoost = 0;
  let extraBlur = 0;

  // Effect motion/camera transforms
  for (const effId of effectIds) {
    if (effId === 'rotate') rotBoost += clip.effectAngle ?? 12;
    else if (effId === 'pulse') {
      const s = 1 + 0.08 * Math.sin(localTime * 6 * speed);
      scaleX *= s;
      scaleY *= s;
    } else if (effId === 'flash') {
      alpha *= 0.62 + 0.38 * Math.abs(Math.sin(localTime * 10 * speed));
    } else if (effId === 'strobe') {
      alpha *= Math.sin(localTime * 28 * speed) > 0 ? 1 : 0.15;
    } else if (effId === 'spin') {
      rotBoost += localTime * 45 * speed;
    } else if (effId === 'slowZoom' || effId === 'cameraZoom' || effId === 'cameraDolly') {
      const zoom = 1 + Math.min(0.38, localTime * 0.055 * speed);
      scaleX *= zoom;
      scaleY *= zoom;
    } else if (effId === 'slowZoomRandom' || effId === 'parallax') {
      const zoom = 1 + Math.min(0.32, localTime * 0.045 * speed);
      scaleX *= zoom;
      scaleY *= zoom;
      offsetX += Math.sin(localTime * 0.7 * speed) * 0.035;
      offsetY += Math.cos(localTime * 0.6 * speed) * 0.035;
    } else if (effId === 'crashZoom') {
      const dur = Math.max(0.15, 0.45 / speed);
      const zoom = localTime < dur ? 1.55 - 0.55 * (localTime / dur) : 1;
      scaleX *= zoom;
      scaleY *= zoom;
    } else if (effId === 'cameraShake' || effId === 'camera25dShake' || effId === 'frameJitter') {
      const amp = (effId === 'frameJitter' ? 0.008 : 0.018) * intensity;
      offsetX += Math.sin(localTime * 34) * amp;
      offsetY += Math.cos(localTime * 41) * amp;
      rotBoost += Math.sin(localTime * 27) * 1.4 * intensity;
    } else if (effId === 'earthquakeShake') {
      offsetX += Math.sin(localTime * 58) * 0.045 * intensity;
      offsetY += Math.cos(localTime * 63) * 0.04 * intensity;
      rotBoost += Math.sin(localTime * 47) * 3.2 * intensity;
    } else if (effId === 'horizontalShake') {
      offsetX += Math.sin(localTime * 48) * 0.04 * intensity;
    } else if (effId === 'verticalShake') {
      offsetY += Math.sin(localTime * 48) * 0.04 * intensity;
    } else if (effId === 'velocityShake') {
      const cycle = (localTime * 2.2 * speed) % 1;
      const decay = Math.exp(-cycle * 7.5);
      const kick = 1 + 0.18 * decay * intensity;
      scaleX *= kick;
      scaleY *= kick;
      offsetX += Math.sin(localTime * 54) * 0.032 * decay * intensity;
      offsetY += Math.cos(localTime * 61) * 0.026 * decay * intensity;
      rotBoost += Math.sin(localTime * 44) * 3.8 * decay * intensity;
      extraBlur += 7 * decay * intensity;
    } else if (effId === 'bassPulse') {
      const beat = (localTime * 1.8 * speed) % 1;
      const thump = Math.pow(1 - beat, 4.2);
      const pump = 1 + 0.15 * thump * intensity;
      scaleX *= pump;
      scaleY *= pump;
      offsetY += Math.sin(localTime * 36) * 0.012 * thump * intensity;
    } else if (effId === 'bounce') {
      offsetY -= Math.abs(Math.sin(localTime * 4.5 * speed)) * 0.08;
    } else if (effId === 'swing') {
      rotBoost += Math.sin(localTime * 3.5 * speed) * 10;
    } else if (effId === 'wiggle') {
      offsetX += Math.sin(localTime * 11 * speed) * 0.018;
      offsetY += Math.cos(localTime * 13 * speed) * 0.018;
      rotBoost += Math.sin(localTime * 9 * speed) * 3.5;
    } else if (effId === 'floating') {
      offsetY += Math.sin(localTime * 2.2 * speed) * 0.04;
    } else if (effId === 'breathing') {
      offsetY += Math.sin(localTime * 1.8 * speed) * 0.02;
      const scale = 1 + 0.03 * Math.sin(localTime * 1.8 * speed);
      scaleX *= scale;
      scaleY *= scale;
    } else if (effId === 'stretch') {
      const d = 0.16 * Math.sin(localTime * 5 * speed);
      scaleX *= 1 + d;
      scaleY *= 1 - d * 0.5;
    } else if (effId === 'squash') {
      const d = 0.16 * Math.sin(localTime * 5 * speed);
      scaleY *= 1 + d;
      scaleX *= 1 - d * 0.5;
    } else if (effId === 'cameraPan') {
      offsetX += Math.sin(localTime * 0.9 * speed) * 0.09;
      scaleX *= 1.15;
      scaleY *= 1.15;
    } else if (effId === 'cameraTilt') {
      offsetY += Math.sin(localTime * 0.9 * speed) * 0.09;
      scaleX *= 1.15;
      scaleY *= 1.15;
    } else if (effId === 'cameraRoll') {
      rotBoost += Math.sin(localTime * 1.6 * speed) * 6;
      scaleX *= 1.12;
      scaleY *= 1.12;
    } else if (effId === 'cameraOrbit') {
      offsetX += Math.sin(localTime * 1.4 * speed) * 0.05;
      offsetY += Math.cos(localTime * 1.4 * speed) * 0.03;
      scaleX *= 1.1;
      scaleY *= 1.1;
    } else if (effId === 'depth25d') {
      scaleX *= 1.08 + 0.04 * Math.sin(localTime * 1.5);
      scaleY *= 1.08 + 0.04 * Math.sin(localTime * 1.5);
    } else if (effId === 'rotation3d') {
      scaleX *= Math.cos(localTime * 2.4 * speed);
    } else if (effId === 'orthographicProjection') {
      scaleX *= 0.88;
      scaleY *= 0.88;
    } else if (effId === 'perspectiveProjection') {
      scaleX *= 1.06;
      scaleY *= 0.94;
    } else if (effId === 'autoVideoFade') {
      if (localTime < 0.5) alpha *= localTime / 0.5;
      if (clip.duration - localTime < 0.5) alpha *= Math.max(0, (clip.duration - localTime) / 0.5);
    }
  }

  // Combinable Per-Clip Preset Animations (In + Loop + Out)
  const anim = evaluateClipAnimations(clip, localTime);
  alpha *= anim.alpha;
  offsetX += anim.dx;
  offsetY += anim.dy;
  scaleX *= anim.scale;
  scaleY *= anim.scale;
  rotBoost += anim.rot;
  extraBlur += anim.blurPx;

  // Full Transitions Engine (begin / between / end)
  const trans = computeTransitionState(clip, localTime);
  let clipMode = null;
  let flashOverlay = null;
  if (trans) {
    alpha *= trans.alpha;
    offsetX += trans.dx;
    offsetY += trans.dy;
    scaleX *= trans.scaleX;
    scaleY *= trans.scaleY;
    rotBoost += trans.rot;
    extraBlur += trans.blurPx;
    clipMode = trans.clipMode;
    flashOverlay = trans.flashOverlay;
  }

  return { localTime, alpha, offsetX, offsetY, scaleX, scaleY, rotBoost, extraBlur, clipMode, flashOverlay };
}

function createScratchCanvas(w = 1, h = 1) {
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return c;
  }
  return new OffscreenCanvas(w, h);
}

export class StageRenderer {
  constructor(canvas, getState, onNeedsRender = null) {
    this.canvas = canvas || null;
    this.ctx = canvas ? canvas.getContext('2d') : null;
    this.getState = getState;
    this.onNeedsRender = onNeedsRender;
    this.pendingRenderFrame = null;
    this.mediaHost = null;
    this.trailMap = new Map();
    this.clipMediaCache = new Map(); // clipId -> { assetId, srcUrl, el, ... }
    this.exportFrameOverrides = null;
  }

  setExportFrameOverrides(mapOrNull) {
    this.exportFrameOverrides = mapOrNull || null;
  }

  clearForceMuted() {
    for (const cached of this.clipMediaCache.values()) {
      cached.forceMuted = false;
    }
  }

  bindUnmuteOnGesture(cached, el) {
    if (typeof window === 'undefined' || cached._unmuteBound) return;
    cached._unmuteBound = true;
    const retry = () => {
      cached._unmuteBound = false;
      window.removeEventListener('pointerdown', retry, true);
      window.removeEventListener('keydown', retry, true);
      if (!cached.forceMuted) return;
      cached.forceMuted = false;
      const { previewMuted = false, isPlaying = false } = this.getState?.() || {};
      if (isPlaying && !previewMuted && el) {
        el.muted = false;
        audioEngine.ensureContext?.();
      }
    };
    window.addEventListener('pointerdown', retry, { capture: true, passive: true });
    window.addEventListener('keydown', retry, { capture: true, passive: true });
  }

  ensureMediaHost() {
    if (this.mediaHost && this.mediaHost.isConnected) return this.mediaHost;
    const parent = this.canvas?.parentElement || document.body;
    if (!parent) return null;
    const existing = parent.querySelector?.('#stage-media-host');
    if (existing) {
      this.mediaHost = existing;
      return existing;
    }
    const host = document.createElement('div');
    host.id = 'stage-media-host';
    host.setAttribute('aria-hidden', 'true');
    host.style.cssText = 'position:absolute;left:0;top:0;width:2px;height:2px;opacity:0.001;pointer-events:none;overflow:hidden;z-index:0;';
    parent.prepend(host);
    this.mediaHost = host;
    return host;
  }

  mountMediaElement(el) {
    if (!el || el.isConnected) return;
    const host = this.ensureMediaHost();
    if (!host) return;
    el.style.cssText = 'width:2px;height:2px;display:block;';
    host.appendChild(el);
  }

  scheduleMediaRedraw() {
    if (!this.onNeedsRender || this.pendingRenderFrame !== null) return;
    this.pendingRenderFrame = requestAnimationFrame(() => {
      this.pendingRenderFrame = null;
      this.onNeedsRender?.();
    });
  }

  capturePosterFrame(cached, el) {
    if (!cached || !el || el.readyState < 2 || !el.videoWidth || !el.videoHeight) return;
    if (!cached.posterCanvas) {
      cached.posterCanvas = document.createElement('canvas');
      cached.posterCtx = cached.posterCanvas.getContext('2d');
    }
    if (cached.posterCanvas.width !== el.videoWidth || cached.posterCanvas.height !== el.videoHeight) {
      cached.posterCanvas.width = el.videoWidth;
      cached.posterCanvas.height = el.videoHeight;
    }
    try {
      cached.posterCtx.drawImage(el, 0, 0, el.videoWidth, el.videoHeight);
    } catch {}
  }

  attachElementListeners(cached, el, asset) {
    if (el.__ramuBound) return;
    el.__ramuBound = true;

    const applyPendingSeek = () => {
      const entry = el.__ramuCacheEntry;
      if (!entry || entry.pendingSeekTime === null || el.readyState < 1) return;
      const maxDur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : (asset.duration || entry.pendingSeekTime);
      const target = Math.max(0, Math.min(maxDur, entry.pendingSeekTime));
      entry.pendingSeekTime = null;
      entry.lastSeekTarget = target;
      entry.lastSeekStartedAt = performance.now();
      try { el.currentTime = target; } catch {}
    };

    const onFrameReady = () => {
      const entry = el.__ramuCacheEntry;
      applyPendingSeek();
      if (entry?.playingPending && el.paused && el.readyState >= 1) {
        el.play().catch((err) => {
          if (err?.name === 'NotAllowedError') {
            entry.forceMuted = true;
            el.muted = true;
            el.play().catch(() => {});
          }
        });
      }
      if (el.readyState >= 2) this.scheduleMediaRedraw();
    };

    el.addEventListener('loadedmetadata', applyPendingSeek);
    el.addEventListener('loadeddata', onFrameReady);
    el.addEventListener('canplay', onFrameReady);
    el.addEventListener('seeked', onFrameReady);
      el.addEventListener('error', () => {
      const entry = el.__ramuCacheEntry;
      if (entry && el !== asset.element && asset.element && !asset.element.error) {
        entry.el = asset.element;
        asset.element.__ramuCacheEntry = entry;
        this.mountMediaElement(asset.element);
        this.attachElementListeners(entry, asset.element, asset);
        if (audioEngine.nodes.has(entry.clipId)) {
          audioEngine.disconnectClip(entry.clipId);
          audioEngine.connectElement(entry.clipId, asset.element);
        }
        this.scheduleMediaRedraw();
      }
    });
  }

  getPlayableElement(clip, asset, activeIds = null, connectAudio = false) {
    if (!asset?.element) return null;
    if (asset.type !== 'video' && asset.type !== 'audio') return asset.element;
    const srcUrl = asset.objectUrl || asset.element.currentSrc || asset.element.src;
    // Key by clipId so detached audio & video referencing the same assetId never fight over currentTime/mute
    let cached = this.clipMediaCache.get(clip.id);
    if (cached && cached.el?.error && cached.el !== asset.element && !asset.element.error) {
      cached.el = asset.element;
      asset.element.__ramuCacheEntry = cached;
      this.mountMediaElement(asset.element);
      this.attachElementListeners(cached, asset.element, asset);
      if (audioEngine.nodes.has(clip.id)) {
        audioEngine.disconnectClip(clip.id);
        audioEngine.connectElement(clip.id, asset.element);
      }
    }
    if (!cached || cached.assetId !== asset.id || cached.srcUrl !== srcUrl) {
      if (cached?.el) {
        try { cached.el.pause(); } catch {}
        audioEngine.disconnectClip(clip.id);
      }

      // Reuse asset.element if no other active clip currently owns it
      let ownerToReclaim = null;
      let elementInUse = false;
      for (const [otherId, entry] of this.clipMediaCache.entries()) {
        if (otherId !== clip.id && entry.el === asset.element) {
          const otherActive = activeIds ? activeIds.has(otherId) : (!entry.el.paused || entry.playingPending);
          if (!otherActive) {
            ownerToReclaim = otherId;
          } else {
            elementInUse = true;
            break;
          }
        }
      }
      if (!elementInUse && ownerToReclaim) {
        audioEngine.disconnectClip(ownerToReclaim);
        this.clipMediaCache.delete(ownerToReclaim);
      }

      let el;
      if (!elementInUse && !asset.element.error) {
        el = asset.element;
      } else {
        el = document.createElement(asset.type === 'audio' ? 'audio' : 'video');
        el.preload = 'auto';
        if (asset.type === 'video') el.playsInline = true;
        if (asset.element.crossOrigin) el.crossOrigin = asset.element.crossOrigin;
        if (srcUrl) {
          el.src = srcUrl;
          el.load();
        }
      }

      cached = {
        clipId: clip.id,
        assetId: asset.id,
        srcUrl,
        el,
        pendingSeekTime: null,
        lastSeekTarget: null,
        lastSeekStartedAt: 0,
        stalledSince: 0,
        posterCanvas: null,
        posterCtx: null,
        playingPending: false,
        forceMuted: false,
      };
      el.__ramuCacheEntry = cached;
      this.clipMediaCache.set(clip.id, cached);
      this.mountMediaElement(el);
      this.attachElementListeners(cached, el, asset);
      if (connectAudio || audioEngine.sourceNodes.has(el)) audioEngine.connectElement(clip.id, el);
    } else {
      this.mountMediaElement(cached.el);
      if ((connectAudio || audioEngine.sourceNodes.has(cached.el)) && !audioEngine.nodes.has(clip.id)) {
        audioEngine.connectElement(clip.id, cached.el);
      }
    }
    return cached.el;
  }

  captureTrailFrame(clipId, sourceEl) {
    let list = this.trailMap.get(clipId);
    if (!list) {
      list = [];
      this.trailMap.set(clipId, list);
    }
    const c = createScratchCanvas(160, 90);
    try {
      c.getContext('2d').drawImage(sourceEl, 0, 0, 160, 90);
      list.push(c);
      if (list.length > 4) list.shift();
    } catch {}
    return list;
  }

  getActiveClipsByTrack(project, time) {
    const byTrack = new Map();
    for (const tId of (project.trackOrder || ['text', 'overlay', 'video', 'audio'])) {
      byTrack.set(tId, []);
    }
    for (const clip of project.clips) {
      if (time >= clip.start && time < clip.start + clip.duration) {
        if (!byTrack.has(clip.track)) byTrack.set(clip.track, []);
        byTrack.get(clip.track).push(clip);
      }
    }
    return byTrack;
  }

  drawElementClip(ctx, clip, time, width, height, trackBlend = 'source-over') {
    const env = computeClipEnvelope(clip, time);
    if (env.alpha <= 0.002) return;

    const kfX = evaluateKeyframes(clip.keyframes?.x, env.localTime, clip.x ?? 0);
    const kfY = evaluateKeyframes(clip.keyframes?.y, env.localTime, clip.y ?? 0);
    const kfScale = evaluateKeyframes(clip.keyframes?.scale, env.localTime, (clip.scale ?? 100) / 100);
    const kfRot = evaluateKeyframes(clip.keyframes?.rotation, env.localTime, clip.rotation ?? 0);

    const posX = width / 2 + (kfX / 100) * width + env.offsetX * width;
    const posY = height / 2 + (kfY / 100) * height + env.offsetY * height;
    const ed = clip.elementData;

    ctx.save();
    if (env.clipMode) applyTransitionClip(ctx, env.clipMode, width, height);
    ctx.globalCompositeOperation = clip.blendMode || trackBlend || 'source-over';
    ctx.globalAlpha = Math.max(0, Math.min(1, env.alpha));
    if (env.extraBlur > 0.2) ctx.filter = `blur(${env.extraBlur.toFixed(1)}px)`;
    ctx.translate(posX, posY);
    ctx.rotate(((kfRot + env.rotBoost) * Math.PI) / 180);
    ctx.scale(env.scaleX * kfScale, env.scaleY * kfScale);

    applyCrop(ctx,clip.crop,width,height);
    if (ed.kind === 'emoji') {
      const bounce = 1 + 0.1 * Math.sin(env.localTime * 6);
      ctx.scale(bounce, bounce);
      const sz = Math.round(height * 0.28);
      ctx.font = `${sz}px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ed.char, 0, 0);
    } else if (ed.kind === 'callout') {
      drawCalloutGraphic(ctx, ed.graphicId, width * 0.36, height * 0.36, env.localTime);
    } else if (ed.kind === 'introRawr') {
      drawAnimatedIntroTemplate(ctx, ed.templateId, width, height, env.localTime, clip.duration);
    } else if (ed.kind === 'viralHud') {
      drawViralHudElement(ctx, ed, width, height, env.localTime, clip.duration);
    } else if (ed.kind === 'visualizer') {
      drawAudioVisualizer(ctx, ed.mode || 'spectrum', width, height, env.localTime, ed.color || '#974cff');
    }
    ctx.restore();
  }

  drawLayer(ctx, source, assets, time, width, height, blend, depth = 0) {
    const clip = {...source};
    const local = motionTime(clip, time);
    for (const prop of Object.keys(clip.keyframes || {})) {
      if (['exposure','contrast','saturation','effectIntensity','effectSpeed','effectAngle','chromaThreshold','bwThreshold','filterIntensity'].includes(prop)) clip[prop] = valueAt(clip, prop, local);
    }
    if (clip.motionOffset) {
      clip.keyframes = Object.fromEntries(Object.entries(clip.keyframes || {}).map(([p,keys]) =>
        [p, keys.map(k => ({...k, time:k.time - clip.motionOffset}))]));
    }
    if (clip.children) {
      this.buffers ??= [];
      const buffer = this.buffers[depth] ??= createScratchCanvas(width, height);
      if (buffer.width !== width || buffer.height !== height) {buffer.width = width; buffer.height = height;}
      const inner = buffer.getContext('2d');
      inner.clearRect(0,0,width,height);
      const t = time - clip.start + (clip.trimStart || 0);
      this.layerBuffers ??= [];
      const layerBuffers = this.layerBuffers[depth] ??= new Map();
      for (let i = clip.children.length-1; i >= 0; i--) {
        const child = clip.children[i];
        if (child.sourceTrackMeta?.hidden || t < child.start || t >= child.start + child.duration) continue;
        let layerBuffer = layerBuffers.get(child.id);
        if (!layerBuffer) {
          layerBuffer = createScratchCanvas(width, height);
          layerBuffers.set(child.id, layerBuffer);
        }
        if (layerBuffer.width !== width || layerBuffer.height !== height) {
          layerBuffer.width = width;
          layerBuffer.height = height;
        }
        const layerCtx = layerBuffer.getContext('2d');
        layerCtx.clearRect(0, 0, width, height);
        this.drawLayer(layerCtx, child, assets, t, width, height, 'source-over', depth + 1);
        inner.save();
        inner.globalCompositeOperation = child.blendMode || child.sourceTrackMeta?.blendMode || 'source-over';
        drawCameraPOV(
          inner,
          layerBuffer,
          source,
          local,
          width,
          height,
          valueAt(child, 'z', motionTime(child, t)),
          false,
        );
        inner.restore();
      }
      clip.focusBlur = valueAt(source,'focus',local);
      this.drawVisualClip(ctx, clip, {element:buffer,width,height}, time,width,height,blend);
    } else if (clip.text || clip.track.startsWith('text')) {
      this.drawTextClip(ctx,clip,time,width,height,blend);
    } else if (clip.mediaType !== 'audio') {
      this.drawVisualClip(ctx,clip,assets.get(clip.assetId),time,width,height,blend);
    }
  }

  drawVisualClip(ctx, clip, asset, time, width, height, trackBlend = 'source-over') {
    if (clip.elementData) {
      this.drawElementClip(ctx, clip, time, width, height, trackBlend);
      return;
    }
    if (this.exportFrameOverrides) {
      const overrideFrame = this.exportFrameOverrides.get(clip.id) || null;
      if (!overrideFrame) return;
      const el = overrideFrame;
      const srcW = asset?.width || el.displayWidth || el.codedWidth || el.videoWidth || el.naturalWidth || el.width || width;
      const srcH = asset?.height || el.displayHeight || el.codedHeight || el.videoHeight || el.naturalHeight || el.height || height;
      if (!srcW || !srcH) return;
      return this.#drawResolvedVisual(ctx, clip, el, srcW, srcH, time, width, height, trackBlend);
    }

    const el = asset?.type === 'video' ? this.getPlayableElement(clip, asset) : asset?.element;
    if (!el) return;
    let drawableEl = el;
    if (asset?.type === 'video' && el.readyState < 2) {
      const cached = this.clipMediaCache.get(clip.id);
      if (cached?.posterCanvas && cached.posterCanvas.width > 0) {
        drawableEl = cached.posterCanvas;
      } else if (asset.element && asset.element !== el && asset.element.readyState >= 2) {
        drawableEl = asset.element;
      } else {
        return;
      }
    }
    const srcW = asset.width || el.displayWidth || el.codedWidth || el.videoWidth || el.naturalWidth || drawableEl.width || width;
    const srcH = asset.height || el.displayHeight || el.codedHeight || el.videoHeight || el.naturalHeight || drawableEl.height || height;
    if (!srcW || !srcH) return;
    return this.#drawResolvedVisual(ctx, clip, drawableEl, srcW, srcH, time, width, height, trackBlend);
  }

  #drawResolvedVisual(ctx, clip, drawableEl, srcW, srcH, time, width, height, trackBlend) {

    const env = computeClipEnvelope(clip, time);
    if (env.alpha <= 0.002) return;

    const fitScale = Math.min(width / srcW, height / srcH);
    const kfScale = evaluateKeyframes(clip.keyframes?.scale, env.localTime, (clip.scale ?? 100) / 100);
    const kfX = evaluateKeyframes(clip.keyframes?.x, env.localTime, clip.x ?? 0);
    const kfY = evaluateKeyframes(clip.keyframes?.y, env.localTime, clip.y ?? 0);
    const kfRot = evaluateKeyframes(clip.keyframes?.rotation, env.localTime, clip.rotation ?? 0);

    const drawW = srcW * fitScale * kfScale;
    const drawH = srcH * fitScale * kfScale;
    const posX = width / 2 + (kfX / 100) * width + env.offsetX * width;
    const posY = height / 2 + (kfY / 100) * height + env.offsetY * height;
    const rad = ((kfRot + env.rotBoost) * Math.PI) / 180;

    const needsTrail = getEffectStack(clip).some((id) => ['motionTrail', 'ghosting', 'echo', 'timeEcho'].includes(id));
    const trailFrames = needsTrail ? this.captureTrailFrame(clip.id, drawableEl) : null;

    ctx.save();
    if (env.clipMode) applyTransitionClip(ctx, env.clipMode, width, height);
    const blend = clip.blendMode || trackBlend || 'source-over';
    if (blend !== 'source-over') ctx.globalCompositeOperation = blend;
    if (env.alpha < 0.999) ctx.globalAlpha = Math.max(0, env.alpha);
    const baseFilter = buildClipCssFilter(clip, env.localTime);
    env.extraBlur += clip.focusBlur || 0;
    if (env.extraBlur > 0.2) {
      ctx.filter = `${baseFilter === 'none' ? '' : `${baseFilter} `}blur(${env.extraBlur.toFixed(1)}px)`;
    } else if (baseFilter !== 'none') {
      ctx.filter = baseFilter;
    }
    ctx.translate(posX, posY);
    if (Math.abs(rad) > 0.0005) ctx.rotate(rad);
    if (Math.abs(env.scaleX - 1) > 0.0005 || Math.abs(env.scaleY - 1) > 0.0005) ctx.scale(env.scaleX, env.scaleY);

    applyCrop(ctx,clip.crop,drawW,drawH);
    drawStyledVisual({
      ctx,
      sourceEl: drawableEl,
      clip,
      localTime: env.localTime,
      drawW,
      drawH,
      stageW: width,
      stageH: height,
      trailFrames,
    });

    ctx.restore();

    if (env.flashOverlay) {
      ctx.save();
      ctx.fillStyle = env.flashOverlay;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  drawTextClip(ctx, clip, time, width, height, trackBlend = 'source-over') {
    const env = computeClipEnvelope(clip, time);
    if (env.alpha <= 0.002) return;

    const textCfg = clip.text || {};
    let textStr = textCfg.content ?? 'Text';
    const anim = textCfg.animation || 'none';
    const animDur = 0.55;
    let animOffsetY = 0;
    let animScale = 1;
    let animAlpha = 1;

    if (anim !== 'none' && env.localTime < animDur) {
      const p = Math.max(0, Math.min(1, env.localTime / animDur));
      const eased = 1 - Math.pow(1 - p, 3);
      if (anim === 'fade') animAlpha = eased;
      else if (anim === 'slideUp') { animAlpha = eased; animOffsetY = (1 - eased) * 32; }
      else if (anim === 'zoom') { animAlpha = eased; animScale = 0.75 + 0.25 * eased; }
      else if (anim === 'typewriter') {
        const len = Math.max(1, Math.floor(textStr.length * p));
        textStr = `${textStr.slice(0, len)}${Math.floor(env.localTime * 6) % 2 === 0 ? '|' : ''}`;
      }
    } else if (textCfg.stylePreset === 'typewriter' && env.localTime < 2.2) {
      const p = Math.min(1, env.localTime / 1.8);
      textStr = `${textStr.slice(0, Math.max(1, Math.floor(textStr.length * p)))}${Math.floor(env.localTime * 5) % 2 === 0 ? '|' : ''}`;
    }

    const scaleRatio = width / 1280;
    const fontSize = ((textCfg.fontSize || 48) * width) / 1280;
    const fontWeight = textCfg.fontWeight || '700';
    const fontStyle = textCfg.italic ? 'italic' : 'normal';
    const fontFamily = textCfg.fontFamily || '"Segoe UI Variable", "Segoe UI", sans-serif';
    const align = textCfg.align || 'center';
    const lines = textStr.split('\n');
    const lineHeight = fontSize * (textCfg.lineHeight || 1.24);

    const kfX = evaluateKeyframes(clip.keyframes?.x, env.localTime, clip.x ?? 0);
    const kfY = evaluateKeyframes(clip.keyframes?.y, env.localTime, clip.y ?? 0);
    const kfScale = evaluateKeyframes(clip.keyframes?.scale, env.localTime, (clip.scale ?? 100) / 100);
    const kfRot = evaluateKeyframes(clip.keyframes?.rotation, env.localTime, clip.rotation ?? 0);

    const posX = width / 2 + (kfX / 100) * width + env.offsetX * width;
    const posY = height / 2 + (kfY / 100) * height + animOffsetY + env.offsetY * height;

    ctx.save();
    ctx.globalCompositeOperation = clip.blendMode || trackBlend || 'source-over';
    ctx.globalAlpha = Math.max(0, Math.min(1, env.alpha * animAlpha));
    ctx.filter = buildClipCssFilter(clip, env.localTime);
    ctx.translate(posX, posY);
    ctx.rotate(((kfRot + env.rotBoost) * Math.PI) / 180);
    ctx.scale(animScale * env.scaleX * kfScale, animScale * env.scaleY * kfScale);
    ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.miterLimit = 2;

    const blockH = lines.length * lineHeight;
    const maxLineW = Math.max(...lines.map((l) => ctx.measureText(l).width), 60);

    applyCrop(ctx,clip.crop,maxLineW,blockH);
    if (textCfg.bgEnabled && textCfg.bgColor) {
      const padX = fontSize * 0.48;
      const padY = fontSize * 0.28;
      ctx.fillStyle = textCfg.bgColor;
      const boxX = align === 'left' ? -padX : align === 'right' ? -maxLineW - padX : -maxLineW / 2 - padX;
      ctx.beginPath();
      ctx.roundRect(boxX, -blockH / 2 - padY, maxLineW + padX * 2, blockH + padY * 2, textCfg.stylePreset === 'circular' ? 999 : 8);
      ctx.fill();
    }

    if (textCfg.shadowBlur > 0) {
      ctx.shadowColor = 'rgba(0,0,0,0.78)';
      ctx.shadowBlur = Math.max(1, textCfg.shadowBlur * scaleRatio);
      ctx.shadowOffsetY = 2 * scaleRatio;
    }

    const hasHtml = textCfg.richHtml && /<\/?(b|i|u|span)/i.test(textStr);
    lines.forEach((line, idx) => {
      const y = (idx - (lines.length - 1) / 2) * lineHeight;
      if (!hasHtml || typeof DOMParser === 'undefined') {
        const plain = hasHtml ? line.replace(/<[^>]+>/g, '') : line;
        if ((textCfg.outlineWidth || 0) > 0) {
          ctx.lineWidth = Math.max(0.75, textCfg.outlineWidth * scaleRatio);
          ctx.strokeStyle = textCfg.outlineColor || '#090911';
          ctx.strokeText(plain, 0, y);
        }
        ctx.fillStyle = textCfg.color || '#ffffff';
        ctx.fillText(plain, 0, y);
      } else {
        // Parse lightweight inline Rich Text spans (<b>, <i>, <span style="color:...">)
        const doc = new DOMParser().parseFromString(`<div>${line}</div>`, 'text/html');
        const runs = [];
        const walk = (n, cur) => {
          if (n.nodeType === 3) {
            if (n.textContent) runs.push({ txt: n.textContent, ...cur });
          } else if (n.nodeType === 1) {
            const tag = n.tagName;
            const next = {
              bold: cur.bold || tag === 'B' || tag === 'STRONG',
              italic: cur.italic || tag === 'I' || tag === 'EM',
              color: (tag === 'SPAN' && n.style?.color) ? n.style.color : cur.color,
            };
            n.childNodes.forEach((ch) => walk(ch, next));
          }
        };
        walk(doc.body.firstChild, { bold: fontWeight === '700' || fontWeight === '800', italic: Boolean(textCfg.italic), color: textCfg.color || '#ffffff' });
        const widths = runs.map((r) => {
          ctx.font = `${r.italic ? 'italic' : 'normal'} ${r.bold ? '800' : '500'} ${fontSize}px ${fontFamily}`;
          return ctx.measureText(r.txt).width;
        });
        const tot = widths.reduce((a, b) => a + b, 0);
        let curX = align === 'left' ? 0 : align === 'right' ? -tot : -tot / 2;
        ctx.textAlign = 'left';
        runs.forEach((r, ri) => {
          ctx.font = `${r.italic ? 'italic' : 'normal'} ${r.bold ? '800' : '500'} ${fontSize}px ${fontFamily}`;
          ctx.fillStyle = r.color;
          ctx.fillText(r.txt, curX, y);
          curX += widths[ri];
        });
        ctx.textAlign = align;
      }
    });

    if (textCfg.secondaryText) {
      const secLines = String(textCfg.secondaryText).split('\n');
      const secSize = Math.round(fontSize * 0.56);
      const secLineH = secSize * 1.24;
      ctx.font = `500 ${secSize}px ${fontFamily}`;
      ctx.fillStyle = textCfg.secondaryColor || '#c5b8e8';
      secLines.forEach((secLine, idx) => {
        ctx.fillText(secLine, 0, (blockH / 2) + fontSize * 0.45 + idx * secLineH);
      });
    }
    ctx.restore();
  }

  measureTextBoxPct(clip, scale = 1, width = this.canvas.width, height = this.canvas.height) {
    const textCfg = clip?.text || {};
    const fontSize = ((textCfg.fontSize || 48) * width) / 1280;
    const fontWeight = textCfg.fontWeight || '700';
    const fontStyle = textCfg.italic ? 'italic' : 'normal';
    const fontFamily = textCfg.fontFamily || '"Segoe UI Variable", "Segoe UI", sans-serif';
    const lines = (textCfg.content ?? 'Text').split('\n');
    const lineHeight = fontSize * (textCfg.lineHeight || 1.24);
    this.ctx.save();
    this.ctx.font = `${fontStyle} ${fontWeight} ${fontSize}px ${fontFamily}`;
    let maxW = Math.max(...lines.map((l) => this.ctx.measureText(l).width), 60);
    let totalH = Math.max(1, lines.length) * lineHeight;
    if (textCfg.secondaryText) {
      const secLines = String(textCfg.secondaryText).split('\n');
      const secSize = Math.round(fontSize * 0.56);
      this.ctx.font = `500 ${secSize}px ${fontFamily}`;
      maxW = Math.max(maxW, ...secLines.map((l) => this.ctx.measureText(l).width));
      totalH += fontSize * 0.45 + secLines.length * (secSize * 1.24);
    }
    this.ctx.restore();
    const padX = fontSize * 0.72;
    const padY = fontSize * 0.42;
    const wPct = Math.max(10, ((maxW + padX * 2) * scale / Math.max(1, width)) * 100);
    const hPct = Math.max(8, ((totalH + padY * 2) * scale / Math.max(1, height)) * 100);
    return { wPct, hPct };
  }

  getIsolatedRoot(project) {
    const st = this.getState?.() || {};
    if (!st.workspaceMode || st.workspaceMode === 'timeline' || !st.rootId) return null;
    const findNode = (clips, parentStart = 0) => {
      for (const c of clips || []) {
        const absStart = parentStart + (c.start || 0);
        if (c.id === st.rootId) return { clip: c, absStart };
        if (c.children?.length) {
          const hit = findNode(c.children, absStart - (c.trimStart || 0));
          if (hit) return hit;
        }
      }
      return null;
    };
    return findNode(project?.clips || []);
  }

  flattenActiveClips(clips, clock, muted = false, gain = 1, rootTime = clock, isCompoundChild = false, tracks = {}) {
    return clips.flatMap((c) => {
      if (clock < c.start || clock >= c.start + c.duration) return [];
      const silent = muted || c.muted || c.sourceTrackMeta?.muted;
      if (c.children) {
        return this.flattenActiveClips(
          c.children,
          clock - c.start + (c.trimStart || 0),
          silent || tracks[c.track]?.muted,
          gain * valueAt(c, 'volume', motionTime(c, clock)),
          rootTime,
          true,
          tracks,
        );
      }
      return [{ ...c, start: rootTime - (clock - c.start), muted: silent, parentGain: gain, isCompoundChild }];
    });
  }

  getActiveClipsForPlayback(project, clock) {
    const isolated = this.getIsolatedRoot(project);
    if (isolated) {
      const shifted = { ...isolated.clip, start: isolated.absStart };
      return this.flattenActiveClips([shifted], clock, false, 1, clock, false, project.tracks || {});
    }
    return this.flattenActiveClips(project.clips || [], clock, false, 1, clock, false, project.tracks || {});
  }

  advancePlaybackTime(project, currentTime, dt) {
    if (!project) return currentTime + dt;
    const assetMap = new Map((project.mediaLibrary || []).map((a) => [a.id, a]));
    const active = this.getActiveClipsForPlayback(project, currentTime);
    let primaryMediaTime = null;
    const now = performance.now();

    for (const clip of active) {
      if (!clip.assetId) continue;
      const asset = assetMap.get(clip.assetId);
      if (!asset || (asset.type !== 'video' && asset.type !== 'audio')) continue;
      const cached = this.clipMediaCache.get(clip.id);
      const el = cached?.el;
      if (!el || el.error) continue;
      if (getEffectStack(clip).includes('frameFreeze')) continue;

      if (el.readyState >= 1 && el.seeking) {
        if (!cached.stalledSince) cached.stalledSince = now;
        if (asset.type === 'video' && now - cached.stalledSince < 1200) {
          return currentTime;
        }
        continue;
      }
      if (el.readyState < 2) {
        if (!cached.stalledSince) cached.stalledSince = now;
        if (asset.type === 'video' && el.readyState >= 1 && now - cached.stalledSince < 1200) {
          return currentTime;
        }
        continue;
      }
      cached.stalledSince = 0;

      if (
        primaryMediaTime === null
        && asset.type === 'video'
        && !clip.isCompoundChild
        && (!clip.speedRamp || clip.speedRamp === 'none')
        && !el.paused
        && Number.isFinite(el.currentTime)
      ) {
        const mediaTime = clip.start + (el.currentTime - (clip.trimStart || 0)) / (clip.speed ?? 1);
        if (mediaTime >= currentTime - 0.05 && mediaTime <= currentTime + 0.25 && mediaTime < clip.start + clip.duration) {
          primaryMediaTime = mediaTime;
        }
      }
    }

    return primaryMediaTime !== null ? primaryMediaTime : currentTime + dt;
  }

  syncMediaElements(project, time, isPlaying, previewMuted) {
    const assetMap = new Map(project.mediaLibrary.map((a) => [a.id, a]));
    const activeClips = this.getActiveClipsForPlayback(project, time);
    const activeIds = new Set(activeClips.map((c) => c.id));
    const activeElements = new Set();

    // Mark inactive entries before reclaiming elements so split clips hand off seamlessly without pause/reload
    for (const [clipId, cached] of this.clipMediaCache.entries()) {
      if (!activeIds.has(clipId)) {
        cached.playingPending = false;
        cached.forceMuted = false;
        cached.stalledSince = 0;
      }
    }

    const stageVisualizerMode = this.getState?.()?.stageVisualizerMode || 'none';
    if (isPlaying && !previewMuted && stageVisualizerMode !== 'none') {
      audioEngine.ensureContext();
    }

    for (const clip of activeClips) {
      if (!clip.assetId) continue;
      const asset = assetMap.get(clip.assetId);
      if (!asset || (asset.type !== 'video' && asset.type !== 'audio')) continue;
      const { alpha, localTime } = computeClipEnvelope(clip, time);
      const rawVol = evaluateKeyframes(clip.keyframes?.volume, localTime + (clip.motionOffset || 0), clip.volume ?? 1);
      const kfVol = rawVol > 2 ? rawVol / 100 : rawVol;
      const trackMuted = project.tracks?.[clip.track]?.muted;
      const shouldMute = previewMuted || trackMuted || !!clip.muted || !isPlaying;
      const effectiveGain = shouldMute ? 0 : Math.max(0, Math.min(2, kfVol * alpha * clip.parentGain));
      const wantsWebAudio = !shouldMute && (
        audioEngine.hasActiveDsp(clip)
        || effectiveGain > 1.001
        || stageVisualizerMode !== 'none'
      );

      const el = this.getPlayableElement(clip, asset, activeIds, wantsWebAudio);
      if (!el) continue;

      const isActive = time >= clip.start && time < clip.start + clip.duration;
      if (!isActive) {
        if (!el.paused) el.pause();
        continue;
      }
      activeElements.add(el);

      const cached = this.clipMediaCache.get(clip.id);
      if (wantsWebAudio && !audioEngine.nodes.has(clip.id)) {
        audioEngine.connectElement(clip.id, el);
      }
      if ((wantsWebAudio || audioEngine.sourceNodes.has(el)) && audioEngine.ctx?.state === 'suspended' && !shouldMute) {
        audioEngine.ensureContext();
      }

      // Keep HTMLMediaElement audible directly unless Web Audio DSP / >100% gain / visualizer owns this element
      if (audioEngine.nodes.has(clip.id)) {
        el.muted = Boolean(cached?.forceMuted);
        el.volume = 1;
        audioEngine.applyClipDsp(clip, effectiveGain, shouldMute || Boolean(cached?.forceMuted));
      } else {
        el.muted = shouldMute || Boolean(cached?.forceMuted);
        el.volume = Math.max(0, Math.min(1, effectiveGain));
      }

      const pitchSt = clip.audioDsp?.pitch ?? 0;
      const pitchRatio = pitchSt !== 0 ? Math.pow(2, pitchSt / 12) : 1;
      if ('preservesPitch' in el) el.preservesPitch = pitchSt === 0;
      const speed = evaluateSpeedRamp(clip, localTime) * pitchRatio;
      if (Math.abs(el.playbackRate - speed) > 0.02) el.playbackRate = Math.max(0.25, Math.min(4, speed));

      const targetMediaTime = (clip.trimStart || 0) + localTime * (clip.speed ?? 1);
      const rawMediaDur = Number.isFinite(el.duration) && el.duration > 0 ? el.duration : (asset.duration || targetMediaTime);
      const clipSourceEnd = (clip.trimStart || 0) + clip.duration * (clip.speed ?? 1);
      const maxDur = Math.min(rawMediaDur, clipSourceEnd);
      const clampedTarget = Number.isFinite(targetMediaTime)
        ? Math.max(0, Math.min(maxDur, targetMediaTime))
        : 0;
      const drift = Math.abs((el.currentTime || 0) - clampedTarget);

      const seekElement = (target) => {
        if (!Number.isFinite(target)) return;
        if (el.readyState < 1) {
          if (cached) cached.pendingSeekTime = target;
          return;
        }
        const alreadyTargeting = cached
          && cached.lastSeekTarget !== null
          && Math.abs(cached.lastSeekTarget - target) < 0.02;
        if (el.seeking && cached && Math.abs((cached.lastSeekTarget ?? target) - target) < 1.5 && (performance.now() - cached.lastSeekStartedAt) < 3000) {
          return;
        }
        if (!isPlaying && !el.seeking && alreadyTargeting && drift < 0.12) {
          return;
        }
        if (asset.type === 'video') this.capturePosterFrame(cached, el);
        if (cached) {
          cached.pendingSeekTime = null;
          cached.lastSeekTarget = target;
          cached.lastSeekStartedAt = performance.now();
        }
        try { el.currentTime = target; } catch {}
      };

      if (getEffectStack(clip).includes('frameFreeze')) {
        if (cached) { cached.playingPending = false; cached.forceMuted = false; }
        if (!el.paused) el.pause();
        if (drift > 0.04) seekElement(clampedTarget);
        continue;
      }

      if (isPlaying) {
        if (cached) cached.playingPending = true;
        const seekThreshold = el.paused ? 0.12 : 0.45;
        if ((el.ended && clampedTarget < rawMediaDur - 0.08) || drift > seekThreshold) {
          seekElement(clampedTarget);
        }
        if (el.paused && el.readyState >= 1) {
          el.play().catch((err) => {
            if (err?.name === 'NotAllowedError') {
              if (cached) {
                cached.forceMuted = true;
                this.bindUnmuteOnGesture(cached, el);
              }
              el.muted = true;
              el.play().catch(() => {});
            }
          });
        }
      } else {
        if (cached) { cached.playingPending = false; cached.forceMuted = false; cached.stalledSince = 0; }
        if (!el.paused) el.pause();
        if (drift > 0.04) seekElement(clampedTarget);
      }
    }

    // Pause any cached elements for inactive or deleted clips
    const knownClipIds = new Set();
    const collectClipIds = (clips) => {
      for (const c of clips) {
        knownClipIds.add(c.id);
        if (c.children) collectClipIds(c.children);
      }
    };
    collectClipIds(project.clips || []);

    for (const [clipId, cached] of this.clipMediaCache.entries()) {
      if (!activeIds.has(clipId)) {
        if (cached.el && !activeElements.has(cached.el) && !cached.el.paused) cached.el.pause();
      }
      if (!knownClipIds.has(clipId)) {
        if (cached.el) {
          cached.el.__ramuCacheEntry = null;
          if (cached.el.parentNode === this.mediaHost && !activeElements.has(cached.el)) cached.el.remove();
        }
        audioEngine.disconnectClip(clipId);
        this.clipMediaCache.delete(clipId);
      }
    }
  }

  renderFrameAt(time, targetCtx = this.ctx, width = this.canvas?.width || 1280, height = this.canvas?.height || 720) {
    const { project, stageVisualizerMode = 'none' } = this.getState();
    if (!project) return;

    targetCtx.save();
    targetCtx.fillStyle = project.backgroundColor || '#000000';
    targetCtx.fillRect(0, 0, width, height);

    const assetMap = new Map((project.mediaLibrary || []).map((a) => [a.id, a]));
    const isolated = this.getIsolatedRoot(project);
    if (isolated) {
      let visualCount = 0;
      const { clip: rootClip, absStart } = isolated;
      if (time >= absStart && time < absStart + rootClip.duration) {
        const shifted = { ...rootClip, start: absStart };
        visualCount = 1;
        this.drawLayer(targetCtx, shifted, assetMap, time, width, height, 'source-over');
      }
      if (visualCount === 0) {
        targetCtx.fillStyle = 'rgba(255,255,255,0.22)';
        targetCtx.font = `500 ${Math.round(height * 0.032)}px "Segoe UI", sans-serif`;
        targetCtx.textAlign = 'center';
        targetCtx.textBaseline = 'middle';
        targetCtx.fillText('Keyframe workspace playhead outside clip bounds', width / 2, height / 2);
      }
      targetCtx.restore();
      return;
    }

    const byTrack = this.getActiveClipsByTrack(project, time);
    const trackOrder = [...(project.trackOrder || ['text', 'overlay', 'video', 'audio'])].reverse();
    let visualCount = 0;

    // Render bottom-to-top track order (audio -> video -> overlay -> text)
    for (const trackId of trackOrder) {
      const tMeta = project.tracks?.[trackId] || {};
      if (tMeta.hidden) continue;
      if (trackId.startsWith('audio')) continue;
      const clips = byTrack.get(trackId) || [];
      const blend = tMeta.blendMode || 'source-over';
      for (const clip of clips) {
        visualCount += 1;
        this.drawLayer(targetCtx, clip, assetMap, time, width, height, blend);
      }
    }

    if (stageVisualizerMode && stageVisualizerMode !== 'none') {
      targetCtx.save();
      targetCtx.translate(width / 2, height / 2);
      drawAudioVisualizer(targetCtx, stageVisualizerMode, width, height, time);
      targetCtx.restore();
      visualCount += 1;
    }

    if (visualCount === 0) {
      targetCtx.fillStyle = 'rgba(255,255,255,0.22)';
      targetCtx.font = `500 ${Math.round(height * 0.032)}px "Segoe UI", sans-serif`;
      targetCtx.textAlign = 'center';
      targetCtx.textBaseline = 'middle';
      const msg = project.clips.length === 0
        ? 'Import media or add from Content library to start editing'
        : 'Playhead is in an empty gap';
      targetCtx.fillText(msg, width / 2, height / 2);
    }
    targetCtx.restore();
  }

  render(time, isPlaying, previewMuted) {
    this.syncMediaElements(this.getState().project, time, isPlaying, previewMuted);
    this.renderFrameAt(time);
  }
}
