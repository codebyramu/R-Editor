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

export const KEYFRAME_PRESET_CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'slideIn', label: 'Slide In' },
  { id: 'slideOut', label: 'Slide Out' },
  { id: 'zoom', label: 'Zoom & Burns' },
  { id: 'wiggleShake', label: 'Wiggle & Shake' },
  { id: 'rotateTilt', label: 'Spin & Tilt' },
  { id: 'fadeFlash', label: 'Fade & Flash' },
  { id: 'combo', label: 'Combo / Action' },
];

const kf = (id, label, category, description, buildKeys) => ({ id, label, category, description, buildKeys });

function introDur(dur, frac = 0.28, maxSec = 0.9) {
  return Math.max(0.15, Math.min(dur * 0.8, Math.min(maxSec, dur * frac)));
}

function outroStart(dur, frac = 0.28, maxSec = 0.9) {
  return Math.max(0.1, dur - introDur(dur, frac, maxSec));
}

function makeWaveKeys(prop, dur, freqHz, amp, { decay = false, cos = false, interp = 'Sinusoidal', base = 0 } = {}) {
  const steps = Math.max(6, Math.min(28, Math.ceil(dur * 8)));
  const out = [];
  for (let i = 0; i <= steps; i += 1) {
    const p = i / steps;
    const t = +(p * dur).toFixed(3);
    const env = decay ? (1 - p) : 1;
    const raw = cos ? Math.cos(p * dur * freqHz * Math.PI * 2) : Math.sin(p * dur * freqHz * Math.PI * 2);
    out.push({ prop, time: t, value: +(base + raw * amp * env).toFixed(3), interp, easeDir: 'Ease In-Out' });
  }
  return out;
}

/**
 * 62 Predefined Keyframe Presets generating editable keyframes on clip.keyframes.
 */
export const KEYFRAME_PRESETS = [
  // A. Slide In (12)
  kf('kf_slideInLeft', 'Slide In Left', 'slideIn', 'Smooth horizontal slide from left (-100% -> 0)', (d) => {
    const t1 = introDur(d);
    return [
      { prop: 'x', time: 0, value: -100, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'x', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_slideInRight', 'Slide In Right', 'slideIn', 'Smooth horizontal slide from right (+100% -> 0)', (d) => {
    const t1 = introDur(d);
    return [
      { prop: 'x', time: 0, value: 100, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'x', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_slideInTop', 'Slide In Top', 'slideIn', 'Drop in from top edge (-100% -> 0)', (d) => {
    const t1 = introDur(d);
    return [
      { prop: 'y', time: 0, value: -100, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'y', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_slideInBottom', 'Slide In Bottom', 'slideIn', 'Rise in from bottom edge (+100% -> 0)', (d) => {
    const t1 = introDur(d);
    return [
      { prop: 'y', time: 0, value: 100, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'y', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_whipInLeft', 'Whip Slide Left', 'slideIn', 'Fast whip entry with back overshoot from left', (d) => {
    const t1 = introDur(d, 0.22, 0.55);
    return [
      { prop: 'x', time: 0, value: -120, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'x', time: t1, value: 0, interp: 'Back', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_whipInRight', 'Whip Slide Right', 'slideIn', 'Fast whip entry with back overshoot from right', (d) => {
    const t1 = introDur(d, 0.22, 0.55);
    return [
      { prop: 'x', time: 0, value: 120, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'x', time: t1, value: 0, interp: 'Back', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_slideInDiagTL', 'Diagonal Top-Left', 'slideIn', 'Sweeps diagonally from top-left into center', (d) => {
    const t1 = introDur(d);
    return [
      { prop: 'x', time: 0, value: -95, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'x', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'y', time: 0, value: -95, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'y', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_slideInDiagTR', 'Diagonal Top-Right', 'slideIn', 'Sweeps diagonally from top-right into center', (d) => {
    const t1 = introDur(d);
    return [
      { prop: 'x', time: 0, value: 95, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'x', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'y', time: 0, value: -95, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'y', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_slideInDiagBL', 'Diagonal Bottom-Left', 'slideIn', 'Sweeps diagonally from bottom-left into center', (d) => {
    const t1 = introDur(d);
    return [
      { prop: 'x', time: 0, value: -95, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'x', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'y', time: 0, value: 95, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'y', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_slideInDiagBR', 'Diagonal Bottom-Right', 'slideIn', 'Sweeps diagonally from bottom-right into center', (d) => {
    const t1 = introDur(d);
    return [
      { prop: 'x', time: 0, value: 95, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'x', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'y', time: 0, value: 95, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'y', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_slideWiggleLeft', 'Wiggle Slide Left', 'slideIn', 'Slides in from left with damped wiggle and locks in place', (d) => {
    const t1 = introDur(d, 0.35, 1.0);
    return [
      { prop: 'x', time: 0, value: -105, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'x', time: +(t1 * 0.55).toFixed(3), value: 6, interp: 'Sinusoidal', easeDir: 'Ease In-Out' },
      { prop: 'x', time: +(t1 * 0.78).toFixed(3), value: -3, interp: 'Sinusoidal', easeDir: 'Ease In-Out' },
      { prop: 'x', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'rotation', time: 0, value: -6, interp: 'Sinusoidal', easeDir: 'Ease Out' },
      { prop: 'rotation', time: +(t1 * 0.55).toFixed(3), value: 3.5, interp: 'Sinusoidal', easeDir: 'Ease In-Out' },
      { prop: 'rotation', time: +(t1 * 0.8).toFixed(3), value: -1.5, interp: 'Sinusoidal', easeDir: 'Ease In-Out' },
      { prop: 'rotation', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_slideWiggleRight', 'Wiggle Slide Right', 'slideIn', 'Slides in from right with damped wiggle and locks in place', (d) => {
    const t1 = introDur(d, 0.35, 1.0);
    return [
      { prop: 'x', time: 0, value: 105, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'x', time: +(t1 * 0.55).toFixed(3), value: -6, interp: 'Sinusoidal', easeDir: 'Ease In-Out' },
      { prop: 'x', time: +(t1 * 0.78).toFixed(3), value: 3, interp: 'Sinusoidal', easeDir: 'Ease In-Out' },
      { prop: 'x', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'rotation', time: 0, value: 6, interp: 'Sinusoidal', easeDir: 'Ease Out' },
      { prop: 'rotation', time: +(t1 * 0.55).toFixed(3), value: -3.5, interp: 'Sinusoidal', easeDir: 'Ease In-Out' },
      { prop: 'rotation', time: +(t1 * 0.8).toFixed(3), value: 1.5, interp: 'Sinusoidal', easeDir: 'Ease In-Out' },
      { prop: 'rotation', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
    ];
  }),

  // B. Slide Out (8)
  kf('kf_slideOutLeft', 'Slide Out Left', 'slideOut', 'Exits cleanly off the left edge', (d) => {
    const t0 = outroStart(d);
    return [
      { prop: 'x', time: t0, value: 0, interp: 'Cubic', easeDir: 'Ease In' },
      { prop: 'x', time: d, value: -105, interp: 'Cubic', easeDir: 'Ease In' },
    ];
  }),
  kf('kf_slideOutRight', 'Slide Out Right', 'slideOut', 'Exits cleanly off the right edge', (d) => {
    const t0 = outroStart(d);
    return [
      { prop: 'x', time: t0, value: 0, interp: 'Cubic', easeDir: 'Ease In' },
      { prop: 'x', time: d, value: 105, interp: 'Cubic', easeDir: 'Ease In' },
    ];
  }),
  kf('kf_slideOutTop', 'Slide Out Top', 'slideOut', 'Lifts cleanly off the top edge', (d) => {
    const t0 = outroStart(d);
    return [
      { prop: 'y', time: t0, value: 0, interp: 'Cubic', easeDir: 'Ease In' },
      { prop: 'y', time: d, value: -105, interp: 'Cubic', easeDir: 'Ease In' },
    ];
  }),
  kf('kf_slideOutBottom', 'Slide Out Bottom', 'slideOut', 'Drops cleanly off the bottom edge', (d) => {
    const t0 = outroStart(d);
    return [
      { prop: 'y', time: t0, value: 0, interp: 'Cubic', easeDir: 'Ease In' },
      { prop: 'y', time: d, value: 105, interp: 'Cubic', easeDir: 'Ease In' },
    ];
  }),
  kf('kf_dropOutFade', 'Drop & Fade Out', 'slideOut', 'Drops slightly while fading to transparent', (d) => {
    const t0 = outroStart(d);
    return [
      { prop: 'y', time: t0, value: 0, interp: 'Cubic', easeDir: 'Ease In' },
      { prop: 'y', time: d, value: 35, interp: 'Cubic', easeDir: 'Ease In' },
      { prop: 'opacity', time: t0, value: 1, interp: 'Smooth', easeDir: 'Ease In-Out' },
      { prop: 'opacity', time: d, value: 0, interp: 'Smooth', easeDir: 'Ease In' },
    ];
  }),
  kf('kf_rocketOutUp', 'Rocket Up Exit', 'slideOut', 'Anticipation dip followed by exponential upward exit', (d) => {
    const t0 = outroStart(d, 0.3, 0.8);
    return [
      { prop: 'y', time: t0, value: 0, interp: 'Back', easeDir: 'Ease In' },
      { prop: 'y', time: d, value: -120, interp: 'Exponential', easeDir: 'Ease In' },
    ];
  }),
  kf('kf_whipOutLeft', 'Whip Pan Out Left', 'slideOut', 'Fast exponential exit off left edge', (d) => {
    const t0 = outroStart(d, 0.2, 0.5);
    return [
      { prop: 'x', time: t0, value: 0, interp: 'Exponential', easeDir: 'Ease In' },
      { prop: 'x', time: d, value: -125, interp: 'Exponential', easeDir: 'Ease In' },
    ];
  }),
  kf('kf_whipOutRight', 'Whip Pan Out Right', 'slideOut', 'Fast exponential exit off right edge', (d) => {
    const t0 = outroStart(d, 0.2, 0.5);
    return [
      { prop: 'x', time: t0, value: 0, interp: 'Exponential', easeDir: 'Ease In' },
      { prop: 'x', time: d, value: 125, interp: 'Exponential', easeDir: 'Ease In' },
    ];
  }),

  // C. Zoom & Ken Burns (12)
  kf('kf_kenBurnsIn', 'Ken Burns Zoom In', 'zoom', 'Slow documentary push-in 1.0x -> 1.18x', (d) => [
    { prop: 'scale', time: 0, value: 1.0, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'scale', time: d, value: 1.18, interp: 'Smooth', easeDir: 'Ease In-Out' },
  ]),
  kf('kf_kenBurnsOut', 'Ken Burns Zoom Out', 'zoom', 'Slow documentary pull-back 1.18x -> 1.0x', (d) => [
    { prop: 'scale', time: 0, value: 1.18, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'scale', time: d, value: 1.0, interp: 'Smooth', easeDir: 'Ease In-Out' },
  ]),
  kf('kf_kenBurnsPanLeft', 'Ken Burns Pan Left', 'zoom', 'Zoom 1.15x with smooth right-to-left pan', (d) => [
    { prop: 'scale', time: 0, value: 1.15, interp: 'Linear', easeDir: 'Ease In-Out' },
    { prop: 'scale', time: d, value: 1.22, interp: 'Linear', easeDir: 'Ease In-Out' },
    { prop: 'x', time: 0, value: 6, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'x', time: d, value: -6, interp: 'Smooth', easeDir: 'Ease In-Out' },
  ]),
  kf('kf_kenBurnsPanRight', 'Ken Burns Pan Right', 'zoom', 'Zoom 1.15x with smooth left-to-right pan', (d) => [
    { prop: 'scale', time: 0, value: 1.15, interp: 'Linear', easeDir: 'Ease In-Out' },
    { prop: 'scale', time: d, value: 1.22, interp: 'Linear', easeDir: 'Ease In-Out' },
    { prop: 'x', time: 0, value: -6, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'x', time: d, value: 6, interp: 'Smooth', easeDir: 'Ease In-Out' },
  ]),
  kf('kf_crashZoomIn', 'Crash Zoom In', 'zoom', 'Rapid action crash zoom 1.0x -> 1.48x', (d) => {
    const t1 = introDur(d, 0.25, 0.45);
    return [
      { prop: 'scale', time: 0, value: 1.0, interp: 'Exponential', easeDir: 'Ease Out' },
      { prop: 'scale', time: t1, value: 1.48, interp: 'Exponential', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_crashZoomOut', 'Crash Zoom Out', 'zoom', 'Rapid snap pull-back 1.55x -> 1.0x', (d) => {
    const t1 = introDur(d, 0.25, 0.45);
    return [
      { prop: 'scale', time: 0, value: 1.55, interp: 'Exponential', easeDir: 'Ease Out' },
      { prop: 'scale', time: t1, value: 1.0, interp: 'Exponential', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_punchZoom', 'Punch Beat Zoom', 'zoom', 'Quick punch-in pulse back to 1.0x', (d) => {
    const t1 = Math.min(d * 0.3, 0.25);
    const t2 = Math.min(d * 0.75, 0.65);
    return [
      { prop: 'scale', time: 0, value: 1.0, interp: 'Exponential', easeDir: 'Ease Out' },
      { prop: 'scale', time: t1, value: 1.26, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'scale', time: t2, value: 1.0, interp: 'Cubic', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_snapZoomElastic', 'Elastic Zoom Snap', 'zoom', 'Springy elastic scale from 0.25x to 1.0x', (d) => {
    const t1 = introDur(d, 0.35, 0.85);
    return [
      { prop: 'scale', time: 0, value: 0.25, interp: 'Elastic', easeDir: 'Ease Out' },
      { prop: 'scale', time: t1, value: 1.0, interp: 'Elastic', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_popIn', 'Pop Scale In', 'zoom', 'Classic pop overshoot 0.15x -> 1.1x -> 1.0x', (d) => {
    const t1 = introDur(d, 0.22, 0.45);
    const t2 = +(t1 * 1.45).toFixed(3);
    return [
      { prop: 'scale', time: 0, value: 0.15, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'scale', time: Math.min(d, t1), value: 1.1, interp: 'Smooth', easeDir: 'Ease Out' },
      { prop: 'scale', time: Math.min(d, t2), value: 1.0, interp: 'Smooth', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_popOut', 'Pop Shrink Out', 'zoom', 'Shrinks and fades at the end of clip', (d) => {
    const t0 = outroStart(d, 0.25, 0.55);
    return [
      { prop: 'scale', time: t0, value: 1.0, interp: 'Back', easeDir: 'Ease In' },
      { prop: 'scale', time: d, value: 0.1, interp: 'Back', easeDir: 'Ease In' },
      { prop: 'opacity', time: t0, value: 1.0, interp: 'Cubic', easeDir: 'Ease In' },
      { prop: 'opacity', time: d, value: 0, interp: 'Cubic', easeDir: 'Ease In' },
    ];
  }),
  kf('kf_microZoomHold', 'Subtle Push In', 'zoom', 'Gentle 1.0x -> 1.08x continuous push for talking heads', (d) => [
    { prop: 'scale', time: 0, value: 1.0, interp: 'Linear', easeDir: 'Ease In-Out' },
    { prop: 'scale', time: d, value: 1.08, interp: 'Linear', easeDir: 'Ease In-Out' },
  ]),
  kf('kf_zoomFadeIn', 'Zoom & Fade Reveal', 'zoom', 'Soft zoom 0.85x -> 1.0x synced with opacity fade in', (d) => {
    const t1 = introDur(d, 0.3, 0.75);
    return [
      { prop: 'scale', time: 0, value: 0.85, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'scale', time: t1, value: 1.0, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'opacity', time: 0, value: 0, interp: 'Smooth', easeDir: 'Ease Out' },
      { prop: 'opacity', time: t1, value: 1, interp: 'Smooth', easeDir: 'Ease Out' },
    ];
  }),

  // D. Wiggle, Shake & Handheld (10)
  kf('kf_wiggleLoop', 'Continuous Wiggle', 'wiggleShake', 'Energetic multi-axis x/y/rotation wiggle keyframes', (d) => [
    ...makeWaveKeys('x', d, 2.5, 2.2),
    ...makeWaveKeys('y', d, 3.1, 2.0, { cos: true }),
    ...makeWaveKeys('rotation', d, 2.1, 2.2),
  ]),
  kf('kf_subtleWiggle', 'Subtle Wiggle', 'wiggleShake', 'Light organic float wiggle across x/y/rotation', (d) => [
    ...makeWaveKeys('x', d, 1.4, 1.1),
    ...makeWaveKeys('y', d, 1.8, 1.2, { cos: true }),
    ...makeWaveKeys('rotation', d, 1.2, 1.0),
  ]),
  kf('kf_impactShake', 'Impact Shake', 'wiggleShake', 'Heavy initial camera shake decaying cleanly to 0', (d) => {
    const shakeDur = Math.min(d, 1.1);
    return [
      ...makeWaveKeys('x', shakeDur, 5.5, 6.0, { decay: true }),
      ...makeWaveKeys('y', shakeDur, 6.2, 5.0, { decay: true, cos: true }),
      ...makeWaveKeys('rotation', shakeDur, 4.8, 4.5, { decay: true }),
    ];
  }),
  kf('kf_earthquakeShake', 'Earthquake Tremor', 'wiggleShake', 'Continuous intense camera rumble', (d) => [
    ...makeWaveKeys('x', d, 6.0, 4.5),
    ...makeWaveKeys('y', d, 7.0, 4.0, { cos: true }),
    ...makeWaveKeys('rotation', d, 5.0, 2.5),
  ]),
  kf('kf_cameraDrift', 'Handheld Drift', 'wiggleShake', 'Realistic shoulder-rig floating motion', (d) => [
    ...makeWaveKeys('x', d, 0.55, 2.4),
    ...makeWaveKeys('y', d, 0.72, 2.0, { cos: true }),
    ...makeWaveKeys('rotation', d, 0.45, 1.2),
  ]),
  kf('kf_glitchJitter', 'Glitch Jitter', 'wiggleShake', 'Sharp stepped digital jitter keyframes', (d) => {
    const steps = Math.max(6, Math.min(18, Math.ceil(d * 6)));
    const out = [];
    for (let i = 0; i <= steps; i += 1) {
      const t = +((i / steps) * d).toFixed(3);
      const jitter = i === steps ? 0 : ((i % 2 === 0 ? 1 : -1) * (2.5 + (i % 3) * 1.8));
      out.push({ prop: 'x', time: t, value: +jitter.toFixed(2), interp: 'Hold', easeDir: 'Ease In-Out' });
    }
    return out;
  }),
  kf('kf_bounceDrop', 'Gravity Bounce Drop', 'wiggleShake', 'Drops from top with physical Bounce easing', (d) => {
    const t1 = introDur(d, 0.4, 1.0);
    return [
      { prop: 'y', time: 0, value: -95, interp: 'Bounce', easeDir: 'Ease Out' },
      { prop: 'y', time: t1, value: 0, interp: 'Bounce', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_elasticSnap', 'Elastic Spring X', 'wiggleShake', 'Snaps from right with Elastic spring oscillation', (d) => {
    const t1 = introDur(d, 0.4, 1.0);
    return [
      { prop: 'x', time: 0, value: 85, interp: 'Elastic', easeDir: 'Ease Out' },
      { prop: 'x', time: t1, value: 0, interp: 'Elastic', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_floatBob', 'Floating Bob', 'wiggleShake', 'Smooth vertical hovering oscillation', (d) =>
    makeWaveKeys('y', d, 0.9, 4.0),
  ),
  kf('kf_heartbeatPulse', 'Heartbeat Pulse', 'wiggleShake', 'Rhythmic scale beat wave around 1.0x', (d) =>
    makeWaveKeys('scale', d, 1.6, 0.07, { base: 1.04 }),
  ),

  // E. Rotation, Spin & Tilt (8)
  kf('kf_spinIn360', 'Spin 360° In', 'rotateTilt', 'Full 360 rotation + scale pop into center', (d) => {
    const t1 = introDur(d, 0.32, 0.8);
    return [
      { prop: 'rotation', time: 0, value: -360, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'rotation', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'scale', time: 0, value: 0.4, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'scale', time: t1, value: 1.0, interp: 'Cubic', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_spinOut360', 'Spin 360° Out', 'rotateTilt', 'Spins 360 and shrinks away at exit', (d) => {
    const t0 = outroStart(d, 0.32, 0.8);
    return [
      { prop: 'rotation', time: t0, value: 0, interp: 'Cubic', easeDir: 'Ease In' },
      { prop: 'rotation', time: d, value: 360, interp: 'Cubic', easeDir: 'Ease In' },
      { prop: 'scale', time: t0, value: 1.0, interp: 'Cubic', easeDir: 'Ease In' },
      { prop: 'scale', time: d, value: 0.15, interp: 'Cubic', easeDir: 'Ease In' },
      { prop: 'opacity', time: t0, value: 1, interp: 'Smooth', easeDir: 'Ease In' },
      { prop: 'opacity', time: d, value: 0, interp: 'Smooth', easeDir: 'Ease In' },
    ];
  }),
  kf('kf_pendulumSwing', 'Pendulum Sway', 'rotateTilt', 'Smooth pendulum rotation sway -6° <-> +6°', (d) =>
    makeWaveKeys('rotation', d, 0.75, 6),
  ),
  kf('kf_dutchTiltLeft', 'Dutch Tilt Left', 'rotateTilt', 'Slow dramatic tilt into -8° with subtle zoom', (d) => [
    { prop: 'rotation', time: 0, value: 0, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'rotation', time: d, value: -8, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'scale', time: 0, value: 1.06, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'scale', time: d, value: 1.15, interp: 'Smooth', easeDir: 'Ease In-Out' },
  ]),
  kf('kf_dutchTiltRight', 'Dutch Tilt Right', 'rotateTilt', 'Slow dramatic tilt into +8° with subtle zoom', (d) => [
    { prop: 'rotation', time: 0, value: 0, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'rotation', time: d, value: 8, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'scale', time: 0, value: 1.06, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'scale', time: d, value: 1.15, interp: 'Smooth', easeDir: 'Ease In-Out' },
  ]),
  kf('kf_tiltDropIn', 'Tilted Drop Reveal', 'rotateTilt', 'Enters tilted -18° from above and levels cleanly', (d) => {
    const t1 = introDur(d, 0.3, 0.75);
    return [
      { prop: 'y', time: 0, value: -65, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'y', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'rotation', time: 0, value: -18, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'rotation', time: t1, value: 0, interp: 'Back', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_swivelReveal', 'Swivel Lock In', 'rotateTilt', 'Snappy +90° swivel down to 0° with fade', (d) => {
    const t1 = introDur(d, 0.28, 0.65);
    return [
      { prop: 'rotation', time: 0, value: 90, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'rotation', time: t1, value: 0, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'opacity', time: 0, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'opacity', time: Math.min(d, +(t1 * 0.6).toFixed(3)), value: 1, interp: 'Cubic', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_vortexOut', 'Vortex Pull Out', 'rotateTilt', 'Accelerating spin shrink exit', (d) => {
    const t0 = outroStart(d, 0.3, 0.8);
    return [
      { prop: 'rotation', time: t0, value: 0, interp: 'Exponential', easeDir: 'Ease In' },
      { prop: 'rotation', time: d, value: -540, interp: 'Exponential', easeDir: 'Ease In' },
      { prop: 'scale', time: t0, value: 1.0, interp: 'Exponential', easeDir: 'Ease In' },
      { prop: 'scale', time: d, value: 0.05, interp: 'Exponential', easeDir: 'Ease In' },
    ];
  }),

  // F. Opacity, Flash & Exposure (6)
  kf('kf_fadeInSmooth', 'Fade In Smooth', 'fadeFlash', 'Keyframe opacity ramp 0 -> 1', (d) => {
    const t1 = introDur(d, 0.35, 0.9);
    return [
      { prop: 'opacity', time: 0, value: 0, interp: 'Smooth', easeDir: 'Ease Out' },
      { prop: 'opacity', time: t1, value: 1, interp: 'Smooth', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_fadeOutSmooth', 'Fade Out Smooth', 'fadeFlash', 'Keyframe opacity ramp 1 -> 0', (d) => {
    const t0 = outroStart(d, 0.35, 0.9);
    return [
      { prop: 'opacity', time: t0, value: 1, interp: 'Smooth', easeDir: 'Ease In' },
      { prop: 'opacity', time: d, value: 0, interp: 'Smooth', easeDir: 'Ease In' },
    ];
  }),
  kf('kf_fadeBookends', 'Fade In & Out', 'fadeFlash', 'Both fade-in intro and fade-out outro', (d) => {
    const t1 = introDur(d, 0.25, 0.7);
    const t2 = outroStart(d, 0.25, 0.7);
    return [
      { prop: 'opacity', time: 0, value: 0, interp: 'Smooth', easeDir: 'Ease Out' },
      { prop: 'opacity', time: t1, value: 1, interp: 'Smooth', easeDir: 'Ease In-Out' },
      { prop: 'opacity', time: Math.max(t1, t2), value: 1, interp: 'Smooth', easeDir: 'Ease In' },
      { prop: 'opacity', time: d, value: 0, interp: 'Smooth', easeDir: 'Ease In' },
    ];
  }),
  kf('kf_flashImpact', 'Exposure Flash Hit', 'fadeFlash', 'Bright flash hit at clip start returning to 100%', (d) => {
    const t1 = Math.min(d * 0.4, 0.38);
    return [
      { prop: 'exposure', time: 0, value: 195, interp: 'Exponential', easeDir: 'Ease Out' },
      { prop: 'exposure', time: t1, value: 100, interp: 'Exponential', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_strobePulse', 'Strobe Opacity Pulse', 'fadeFlash', 'High-energy opacity flash pulses', (d) =>
    makeWaveKeys('opacity', d, 4.5, 0.32, { base: 0.68, interp: 'Linear' }),
  ),
  kf('kf_noirDip', 'Dramatic Dark Dip', 'fadeFlash', 'Dips exposure dark then rises back cleanly', (d) => [
    { prop: 'exposure', time: 0, value: 45, interp: 'Cubic', easeDir: 'Ease Out' },
    { prop: 'exposure', time: introDur(d, 0.4, 1.0), value: 100, interp: 'Cubic', easeDir: 'Ease Out' },
  ]),

  // G. Combo / Action / Cinema (6 -> 62 total presets!)
  kf('kf_heistEntry', 'Heist Tactical Entry', 'combo', 'Fast punch zoom + slight tilt + exposure snap', (d) => {
    const t1 = introDur(d, 0.25, 0.55);
    return [
      { prop: 'scale', time: 0, value: 1.38, interp: 'Exponential', easeDir: 'Ease Out' },
      { prop: 'scale', time: t1, value: 1.08, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'rotation', time: 0, value: -6, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'rotation', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'exposure', time: 0, value: 155, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'exposure', time: t1, value: 100, interp: 'Cubic', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_montageSlam', 'Montage Beat Slam', 'combo', 'Zoom slam + damped x/y impact shake + flash', (d) => {
    const t1 = Math.min(d * 0.35, 0.45);
    return [
      { prop: 'scale', time: 0, value: 1.45, interp: 'Exponential', easeDir: 'Ease Out' },
      { prop: 'scale', time: t1, value: 1.0, interp: 'Exponential', easeDir: 'Ease Out' },
      { prop: 'exposure', time: 0, value: 185, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'exposure', time: t1, value: 100, interp: 'Cubic', easeDir: 'Ease Out' },
      ...makeWaveKeys('x', t1, 7, 4.0, { decay: true }),
      ...makeWaveKeys('y', t1, 6, 3.5, { decay: true, cos: true }),
    ];
  }),
  kf('kf_cinematicRise', 'Cinematic Reveal', 'combo', 'Gentle upward glide + fade + slow scale drift', (d) => {
    const t1 = introDur(d, 0.35, 0.9);
    return [
      { prop: 'y', time: 0, value: 22, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'y', time: t1, value: 0, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'opacity', time: 0, value: 0, interp: 'Smooth', easeDir: 'Ease Out' },
      { prop: 'opacity', time: t1, value: 1, interp: 'Smooth', easeDir: 'Ease Out' },
      { prop: 'scale', time: 0, value: 1.0, interp: 'Linear', easeDir: 'Ease In-Out' },
      { prop: 'scale', time: d, value: 1.1, interp: 'Linear', easeDir: 'Ease In-Out' },
    ];
  }),
  kf('kf_cornerPeekTL', 'Corner Peek Top-Left', 'combo', 'Enters zoomed from top-left corner and centers', (d) => {
    const t1 = introDur(d, 0.35, 0.85);
    return [
      { prop: 'x', time: 0, value: -35, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'x', time: t1, value: 0, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'y', time: 0, value: -35, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'y', time: t1, value: 0, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'scale', time: 0, value: 0.45, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'scale', time: t1, value: 1.0, interp: 'Back', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_cornerPeekBR', 'Corner Peek Bottom-Right', 'combo', 'Enters zoomed from bottom-right corner and centers', (d) => {
    const t1 = introDur(d, 0.35, 0.85);
    return [
      { prop: 'x', time: 0, value: 35, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'x', time: t1, value: 0, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'y', time: 0, value: 35, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'y', time: t1, value: 0, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'scale', time: 0, value: 0.45, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'scale', time: t1, value: 1.0, interp: 'Back', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_heroShowcase', 'Hero Showcase Orbit', 'combo', 'Smooth pan, slow scale and subtle tilt arc', (d) => [
    { prop: 'scale', time: 0, value: 1.05, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'scale', time: +(d * 0.5).toFixed(3), value: 1.18, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'scale', time: d, value: 1.08, interp: 'Smooth', easeDir: 'Ease In-Out' },
    ...makeWaveKeys('x', d, 0.5, 4.0),
    ...makeWaveKeys('rotation', d, 0.5, 2.5),
  ]),

  // H. CapCut / After Effects Viral Presets (8 -> 70 total presets!)
  kf('kf_carouselSlideLeft', 'Carousel Gallery Left', 'slideIn', 'Framed card pan: glides in from right and exits left like a gallery swipe', (d) => {
    const t1 = introDur(d, 0.22, 0.5);
    const t2 = outroStart(d, 0.22, 0.5);
    return [
      { prop: 'x', time: 0, value: 62, interp: 'Exponential', easeDir: 'Ease Out' },
      { prop: 'x', time: t1, value: 2, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'x', time: Math.max(t1, t2), value: -2, interp: 'Linear', easeDir: 'Ease In-Out' },
      { prop: 'x', time: d, value: -62, interp: 'Exponential', easeDir: 'Ease In' },
      { prop: 'scale', time: 0, value: 0.84, interp: 'Smooth', easeDir: 'Ease Out' },
      { prop: 'scale', time: t1, value: 0.9, interp: 'Smooth', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_carouselSlideRight', 'Carousel Gallery Right', 'slideIn', 'Framed card pan: glides in from left and exits right like a gallery swipe', (d) => {
    const t1 = introDur(d, 0.22, 0.5);
    const t2 = outroStart(d, 0.22, 0.5);
    return [
      { prop: 'x', time: 0, value: -62, interp: 'Exponential', easeDir: 'Ease Out' },
      { prop: 'x', time: t1, value: -2, interp: 'Cubic', easeDir: 'Ease Out' },
      { prop: 'x', time: Math.max(t1, t2), value: 2, interp: 'Linear', easeDir: 'Ease In-Out' },
      { prop: 'x', time: d, value: 62, interp: 'Exponential', easeDir: 'Ease In' },
      { prop: 'scale', time: 0, value: 0.84, interp: 'Smooth', easeDir: 'Ease Out' },
      { prop: 'scale', time: t1, value: 0.9, interp: 'Smooth', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_velocityHitZoom', 'AE Velocity Beat Hit', 'zoom', 'After Effects style sharp velocity zoom kick with micro-rebound', (d) => {
    const t1 = Math.min(d * 0.28, 0.3);
    const t2 = Math.min(d * 0.6, 0.65);
    return [
      { prop: 'scale', time: 0, value: 1.38, interp: 'Exponential', easeDir: 'Ease Out' },
      { prop: 'scale', time: t1, value: 0.96, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'scale', time: t2, value: 1.02, interp: 'Smooth', easeDir: 'Ease In-Out' },
    ];
  }),
  kf('kf_bassPumpLoop', 'Montagem Bass Pump', 'zoom', 'Heavy sub-bass kick thump scaling across the entire clip', (d) => [
    ...makeWaveKeys('scale', d, 2.0, 0.08, { base: 1.08, interp: 'Cubic' }),
  ]),
  kf('kf_parallaxPush', '2.5D Parallax Push', 'combo', 'Slow dramatic 3D push-in with diagonal drift', (d) => [
    { prop: 'scale', time: 0, value: 1.04, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'scale', time: d, value: 1.26, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'x', time: 0, value: -4, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'x', time: d, value: 4, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'y', time: 0, value: 2, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'y', time: d, value: -3, interp: 'Smooth', easeDir: 'Ease In-Out' },
  ]),
  kf('kf_watermarkSlam', 'Watermark Stamp Slam', 'combo', 'Heavy scale slam (2.4x -> 1.0x) + fade punch for logos/tags', (d) => {
    const t1 = Math.min(d * 0.35, 0.32);
    return [
      { prop: 'scale', time: 0, value: 2.35, interp: 'Exponential', easeDir: 'Ease Out' },
      { prop: 'scale', time: t1, value: 1.0, interp: 'Back', easeDir: 'Ease Out' },
      { prop: 'opacity', time: 0, value: 0, interp: 'Linear', easeDir: 'Ease Out' },
      { prop: 'opacity', time: Math.min(t1, 0.14), value: 0.92, interp: 'Linear', easeDir: 'Ease Out' },
    ];
  }),
  kf('kf_horrorCreepIn', 'Horror Creep Push', 'zoom', 'Unsettling slow creep zoom with slight dread tilt', (d) => [
    { prop: 'scale', time: 0, value: 1.0, interp: 'Smooth', easeDir: 'Ease In' },
    { prop: 'scale', time: d, value: 1.32, interp: 'Smooth', easeDir: 'Ease In' },
    { prop: 'rotation', time: 0, value: 0, interp: 'Smooth', easeDir: 'Ease In-Out' },
    { prop: 'rotation', time: d, value: -4, interp: 'Smooth', easeDir: 'Ease In-Out' },
  ]),
  kf('kf_flashPulseLoop', 'Beat Flash Spike', 'fadeFlash', 'Rapid beat-synced exposure flashes across the clip', (d) =>
    makeWaveKeys('exposure', d, 3.5, 42, { base: 118, interp: 'Linear' }),
  ),
];

export const KEYFRAME_PRESET_MAP = Object.fromEntries(KEYFRAME_PRESETS.map((p) => [p.id, p]));

const KEYFRAME_PROP_BASELINES = {
  x: 0,
  y: 0,
  z: 0,
  scale: 1,
  rotation: 0,
  opacity: 1,
  exposure: 100,
  contrast: 100,
  saturation: 100,
};

export function applyKeyframePreset(
  clip,
  presetId,
  { replaceExisting = true, intensity = 1, durationScale = 1 } = {},
) {
  const preset = KEYFRAME_PRESET_MAP[presetId];
  if (!clip || !preset) return null;
  const dur = Math.max(0.2, Number(clip.duration) || 1);
  const offset = Number(clip.motionOffset) || 0;
  const rawKeys = preset.buildKeys(dur) || [];
  const ampScale = Math.max(0.2, Math.min(2.5, Number(intensity) || 1));
  const timeScale = Math.max(0.25, Math.min(3.0, Number(durationScale) || 1));

  clip.keyframes = replaceExisting ? {} : (clip.keyframes || {});
  const touchedProps = new Set();
  for (const item of rawKeys) {
    const prop = item.prop;
    if (!prop) continue;
    if (!Array.isArray(clip.keyframes[prop]) || !touchedProps.has(prop)) {
      clip.keyframes[prop] = [];
      touchedProps.add(prop);
    }
    const base = KEYFRAME_PROP_BASELINES[prop] ?? 0;
    const rawVal = Number(item.value);
    const scaledVal = prop === 'opacity'
      ? Math.max(0, Math.min(1, base + (rawVal - base) * ampScale))
      : prop === 'scale'
        ? Math.max(0.05, base + (rawVal - base) * ampScale)
        : base + (rawVal - base) * ampScale;

    const scaledRel = Math.max(0, Math.min(dur, (Number(item.time) || 0) * timeScale));
    clip.keyframes[prop].push({
      time: +(offset + scaledRel).toFixed(3),
      value: +scaledVal.toFixed(3),
      interp: item.interp || 'Smooth',
      easeDir: item.easeDir || 'Ease In-Out',
      ...(item.bezier ? { bezier: { ...item.bezier } } : {}),
    });
  }
  for (const prop of touchedProps) {
    clip.keyframes[prop].sort((a, b) => a.time - b.time);
  }
  clip.activeKeyframePreset = preset.id;
  clip.keyframeIntensity = +ampScale.toFixed(2);
  clip.keyframeDurationScale = +timeScale.toFixed(2);
  return {
    presetId: preset.id,
    label: preset.label,
    props: [...touchedProps],
    intensity: clip.keyframeIntensity,
    durationScale: clip.keyframeDurationScale,
  };
}

export function clearClipKeyframes(clip) {
  if (!clip) return;
  delete clip.keyframes;
  delete clip.activeKeyframePreset;
  delete clip.keyframeIntensity;
  delete clip.keyframeDurationScale;
}
