/**
 * Per-clip combinable animations (In + Loop + Out), Keyframe interpolation engine
 * (13 interpolation modes, Ease In/Out/InOut, Quick Curve presets, Custom Cubic Bezier P1/P2),
 * Motion Recording session with rollback, Filter Trimming, and Speed Ramps.
 */

export const INTRO_PRESETS = [
  { id: 'none', label: 'None' },
  { id: 'fadeIn', label: 'Fade In' },
  { id: 'zoomIn', label: 'Zoom In' },
  { id: 'popIn', label: 'Pop In' },
  { id: 'slideLeft', label: 'Slide Left' },
  { id: 'slideRight', label: 'Slide Right' },
  { id: 'slideBottom', label: 'Slide Bottom' },
  { id: 'slideTop', label: 'Slide Top' },
  { id: 'wiggleSlideLeft', label: 'Wiggle Slide Left' },
  { id: 'wiggleSlideRight', label: 'Wiggle Slide Right' },
  { id: 'wigglePop', label: 'Wiggle Pop In' },
  { id: 'spinIn', label: 'Spin In' },
  { id: 'blurReveal', label: 'Blur Reveal' },
];

export const LOOP_PRESETS = [
  { id: 'none', label: 'None' },
  { id: 'slowZoomIn', label: 'Slow Zoom In' },
  { id: 'slowZoomOut', label: 'Slow Zoom Out' },
  { id: 'pulse', label: 'Pulse' },
  { id: 'float', label: 'Float' },
  { id: 'gentleSway', label: 'Gentle Sway' },
  { id: 'wiggle', label: 'Wiggle' },
];

export const OUTRO_PRESETS = [
  { id: 'none', label: 'None' },
  { id: 'fadeOut', label: 'Fade Out' },
  { id: 'zoomOut', label: 'Zoom Out' },
  { id: 'slideOutLeft', label: 'Slide Out Left' },
  { id: 'slideOutRight', label: 'Slide Out Right' },
  { id: 'slideOutBottom', label: 'Slide Out Bottom' },
  { id: 'slideOutTop', label: 'Slide Out Top' },
];

export const INTERPOLATION_MODES = [
  'Hold', 'Linear', 'Smooth', 'Sinusoidal', 'Quadratic',
  'Cubic', 'Quartic', 'Quintic', 'Exponential', 'Circular',
  'Back', 'Elastic', 'Bounce',
];

export const EASING_DIRECTIONS = ['Ease In', 'Ease Out', 'Ease In-Out'];

export const CURVE_PRESETS = {
  Smooth: { p1x: 0.42, p1y: 0, p2x: 0.58, p2y: 1, mode: 'Cubic', dir: 'Ease In-Out' },
  Even: { p1x: 0, p1y: 0, p2x: 1, p2y: 1, mode: 'Linear', dir: 'Ease In-Out' },
  'Fast Start': { p1x: 0.1, p1y: 0.9, p2x: 0.3, p2y: 1, mode: 'Cubic', dir: 'Ease Out' },
  'Slow Start': { p1x: 0.7, p1y: 0, p2x: 0.9, p2y: 0.2, mode: 'Cubic', dir: 'Ease In' },
  Punch: { p1x: 0.2, p1y: 1.35, p2x: 0.4, p2y: 1, mode: 'Back', dir: 'Ease Out' },
  Bounce: { p1x: 0.3, p1y: 0.9, p2x: 0.6, p2y: 1.1, mode: 'Bounce', dir: 'Ease Out' },
};

export const CURVE_PRESET_LIST = Object.entries(CURVE_PRESETS).map(([id, cfg]) => ({ id, label: id, ...cfg }));

function solveCubicBezier(t, p1x, p1y, p2x, p2y) {
  const cx = 3 * p1x;
  const bx = 3 * (p2x - p1x) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * p1y;
  const by = 3 * (p2y - p1y) - cy;
  const ay = 1 - cy - by;
  const sampleX = (u) => ((ax * u + bx) * u + cx) * u;
  const sampleDerivX = (u) => (3 * ax * u + 2 * bx) * u + cx;
  const sampleY = (u) => ((ay * u + by) * u + cy) * u;

  let u = t;
  for (let i = 0; i < 6; i += 1) {
    const err = sampleX(u) - t;
    if (Math.abs(err) < 1e-4) break;
    const d = sampleDerivX(u);
    if (Math.abs(d) < 1e-5) break;
    u -= err / d;
  }
  u = Math.max(0, Math.min(1, u));
  return sampleY(u);
}

function baseEaseIn(mode, t) {
  switch (mode) {
    case 'Hold': return 0;
    case 'Linear': return t;
    case 'Smooth': return t * t * (3 - 2 * t);
    case 'Sinusoidal': return 1 - Math.cos((t * Math.PI) / 2);
    case 'Quadratic': return t * t;
    case 'Cubic': return t * t * t;
    case 'Quartic': return t * t * t * t;
    case 'Quintic': return t * t * t * t * t;
    case 'Exponential': return t === 0 ? 0 : Math.pow(2, 10 * (t - 1));
    case 'Circular': return 1 - Math.sqrt(Math.max(0, 1 - t * t));
    case 'Back': {
      const c1 = 1.70158;
      return (c1 + 1) * t * t * t - c1 * t * t;
    }
    case 'Elastic': {
      if (t === 0 || t === 1) return t;
      return -Math.pow(2, 10 * t - 10) * Math.sin((t * 10 - 10.75) * ((2 * Math.PI) / 3));
    }
    case 'Bounce': return 1 - bounceOut(1 - t);
    default: return t;
  }
}

function bounceOut(t) {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (t < 1 / d1) return n1 * t * t;
  if (t < 2 / d1) { const u = t - 1.5 / d1; return n1 * u * u + 0.75; }
  if (t < 2.5 / d1) { const u = t - 2.25 / d1; return n1 * u * u + 0.9375; }
  const u = t - 2.625 / d1;
  return n1 * u * u + 0.984375;
}

export function evaluateEasing(t, mode = 'Cubic', direction = 'Ease In-Out', bezier = null) {
  const clamped = Math.max(0, Math.min(1, t));
  if (mode === 'Custom Bézier' && bezier) {
    return solveCubicBezier(clamped, bezier.p1x, bezier.p1y, bezier.p2x, bezier.p2y);
  }
  if (mode === 'Hold') return clamped >= 1 ? 1 : 0;
  if (mode === 'Linear') return clamped;
  if (mode === 'Smooth') return clamped * clamped * (3 - 2 * clamped);
  if (direction === 'Ease In') return baseEaseIn(mode, clamped);
  if (direction === 'Ease Out') return 1 - baseEaseIn(mode, 1 - clamped);
  return clamped < 0.5
    ? baseEaseIn(mode, clamped * 2) / 2
    : 1 - baseEaseIn(mode, (1 - clamped) * 2) / 2;
}

export function evaluateKeyframes(keyframes, localTime, defaultVal) {
  if (!Array.isArray(keyframes) || keyframes.length === 0) return defaultVal;
  const sorted = [...keyframes].sort((a, b) => a.time - b.time);
  if (localTime <= sorted[0].time) return sorted[0].value;
  if (localTime >= sorted[sorted.length - 1].time) return sorted[sorted.length - 1].value;

  for (let i = 0; i < sorted.length - 1; i += 1) {
    const k0 = sorted[i];
    const k1 = sorted[i + 1];
    if (localTime >= k0.time && localTime <= k1.time) {
      const span = Math.max(1e-4, k1.time - k0.time);
      const rawT = (localTime - k0.time) / span;
      const easedT = evaluateEasing(rawT, k0.interp || 'Linear', k0.easeDir || 'Ease In-Out', k0.bezier);
      return k0.value + (k1.value - k0.value) * easedT;
    }
  }
  return defaultVal;
}

export function evaluateClipAnimations(clip, localTime) {
  const dur = Math.max(0.2, clip.duration || 1);
  const anim = clip.animations || {};
  const inType = clip.animIn || anim.inType || 'none';
  const inDur = Math.min(dur * 0.6, Math.max(0.2, clip.animInDur || anim.inDur || 0.7));
  const loopType = clip.animLoop || anim.loopType || 'none';
  const outType = clip.animOut || anim.outType || 'none';
  const outDur = Math.min(dur * 0.6, Math.max(0.2, clip.animOutDur || anim.outDur || 0.7));

  let alpha = 1;
  let dx = 0;
  let dy = 0;
  let scale = 1;
  let rot = 0;
  let blurPx = 0;

  // Intro (In)
  if (inType !== 'none' && localTime < inDur) {
    const p = Math.max(0, Math.min(1, localTime / inDur));
    const e = 1 - Math.pow(1 - p, 3);
    if (inType === 'fadeIn') alpha *= e;
    else if (inType === 'zoomIn') { alpha *= e; scale *= 0.5 + 0.5 * e; }
    else if (inType === 'popIn') {
      alpha *= Math.min(1, p * 2.4);
      const s = p < 0.7 ? 0.25 + (1.08 - 0.25) * (p / 0.7) : 1.08 - 0.08 * ((p - 0.7) / 0.3);
      scale *= s;
    } else if (inType === 'slideLeft') dx -= 1 - e;
    else if (inType === 'slideRight') dx += 1 - e;
    else if (inType === 'slideBottom') dy += 1 - e;
    else if (inType === 'slideTop') dy -= 1 - e;
    else if (inType === 'wiggleSlideLeft' || inType === 'wiggleSlideRight') {
      const sign = inType === 'wiggleSlideLeft' ? -1 : 1;
      const damp = 1 - e;
      dx += sign * (1 - e) + Math.sin(p * 26) * 0.03 * damp;
      dy += Math.cos(p * 22) * 0.025 * damp;
      rot += Math.sin(p * 20) * 5.5 * damp;
    } else if (inType === 'wigglePop') {
      const damp = 1 - e;
      alpha *= Math.min(1, p * 2.5);
      scale *= 0.4 + 0.6 * e + Math.sin(p * 18) * 0.05 * damp;
      dx += Math.sin(p * 28) * 0.025 * damp;
      dy += Math.cos(p * 24) * 0.025 * damp;
      rot += Math.sin(p * 22) * 6 * damp;
    } else if (inType === 'spinIn') {
      alpha *= e;
      rot += -90 * (1 - e);
      scale *= 0.5 + 0.5 * e;
    } else if (inType === 'blurReveal') {
      alpha *= Math.min(1, p * 1.6);
      blurPx += 18 * (1 - e);
    }
  }

  // Loop
  const loopProgress = Math.max(0, Math.min(1, localTime / dur));
  if (loopType === 'slowZoomIn') scale *= 1 + 0.16 * loopProgress;
  else if (loopType === 'slowZoomOut') scale *= 1.16 - 0.16 * loopProgress;
  else if (loopType === 'pulse') scale *= 1 + 0.055 * Math.sin(localTime * 3.8);
  else if (loopType === 'float') dy += Math.sin(localTime * 2.4) * 0.032;
  else if (loopType === 'gentleSway') rot += Math.sin(localTime * 2.1) * 4;
  else if (loopType === 'wiggle') {
    dx += Math.sin(localTime * 17) * 0.011 + Math.cos(localTime * 29) * 0.005;
    dy += Math.cos(localTime * 19) * 0.011 + Math.sin(localTime * 31) * 0.005;
    rot += Math.sin(localTime * 13) * 1.8;
  }

  // Outro (Out)
  if (outType !== 'none' && localTime > dur - outDur) {
    const p = Math.max(0, Math.min(1, (localTime - (dur - outDur)) / outDur));
    const e = p * p * p;
    if (outType === 'fadeOut') alpha *= 1 - e;
    else if (outType === 'zoomOut') { alpha *= 1 - e; scale *= 1 - 0.55 * e; }
    else if (outType === 'slideOutLeft') dx -= e;
    else if (outType === 'slideOutRight') dx += e;
    else if (outType === 'slideOutBottom') dy += e;
    else if (outType === 'slideOutTop') dy -= e;
  }

  return { alpha, dx, dy, scale, rot, blurPx };
}

export function isFilterActiveAtTime(clip, localTime) {
  const trim = clip.filterTrim;
  if (!trim || !trim.enabled) return true;
  const start = trim.start ?? 0;
  const end = trim.end ?? clip.duration;
  return localTime >= start && localTime <= end;
}

export function evaluateSpeedRamp(clip, localTime) {
  const kf = clip.keyframes?.speed;
  let rampMul = 1;
  const p = Math.max(0, Math.min(1, localTime / Math.max(0.2, clip.duration || 1)));
  if (clip.speedRamp === 'rampIn') rampMul = 2.0 - 1.5 * p;
  else if (clip.speedRamp === 'rampOut') rampMul = 0.5 + 1.5 * p;
  else if (clip.speedRamp === 'pulseRamp') rampMul = 1.35 - 0.85 * Math.sin(p * Math.PI);

  if (Array.isArray(kf) && kf.length > 0) {
    return Math.max(0.2, Math.min(4, evaluateKeyframes(kf, localTime, clip.speed ?? 1) * rampMul));
  }
  return Math.max(0.2, Math.min(4, (clip.speed ?? 1) * rampMul));
}

export class MotionRecorder {
  constructor() {
    this.status = 'idle'; // 'idle' | 'recording' | 'paused'
    this.clipId = null;
    this.backupKeyframes = null;
  }

  get active() { return this.status !== 'idle'; }
  get paused() { return this.status === 'paused'; }

  start(clip) {
    if (!clip) return false;
    this.clipId = clip.id;
    this.backupKeyframes = JSON.parse(JSON.stringify(clip.keyframes || {}));
    this.status = 'paused';
    return true;
  }

  pause() {
    if (this.status === 'recording') this.status = 'paused';
  }

  resume() {
    if (this.status === 'paused') this.status = 'recording';
  }

  stop() {
    this.status = 'idle';
    this.clipId = null;
    this.backupKeyframes = null;
  }

  cancel(clip) {
    if (clip && clip.id === this.clipId && this.backupKeyframes) {
      clip.keyframes = this.backupKeyframes;
    }
    this.stop();
  }

  recordProp(clip, prop, localTime, value) {
    if (this.status !== 'recording' || !clip || clip.id !== this.clipId) return;
    if (!clip.keyframes) clip.keyframes = {};
    if (!Array.isArray(clip.keyframes[prop])) clip.keyframes[prop] = [];
    const t = Math.max(0, Math.min(clip.duration, Number(localTime.toFixed(2))));
    const existing = clip.keyframes[prop].find((k) => Math.abs(k.time - t) < 0.08);
    if (existing) {
      existing.value = value;
    } else {
      clip.keyframes[prop].push({ time: t, value, interp: 'Cubic', easeDir: 'Ease In-Out' });
    }
  }
}
