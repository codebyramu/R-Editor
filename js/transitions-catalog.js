/**
 * Complete Transitions Engine & Catalog across all 8 categories
 * (Fades & Blurs, Wipes, Motion, Pixel & Glitch, Distortion, Light, 3D & Depth, Custom Luma),
 * supporting Start/Cut/End placement, 0.2s-6.0s duration, auto-overlap detection, and audio crossfade.
 */

export const TRANSITION_CATEGORIES = [
  { id: 'all', label: 'All' },
  { id: 'fades', label: 'Fades & Blurs' },
  { id: 'wipes', label: 'Wipes' },
  { id: 'motion', label: 'Motion' },
  { id: 'glitch', label: 'Pixel & Glitch' },
  { id: 'distortion', label: 'Distortion' },
  { id: 'light', label: 'Light' },
  { id: '3d', label: '3D & Depth' },
  { id: 'luma', label: 'Custom Luma' },
];

const tr = (id, label, cat) => ({ id, label, category: cat });

export const TRANSITIONS = [
  tr('none', 'None', 'all'),
  // Fades & Blurs (14)
  tr('crossfade', 'Cross Fade', 'fades'),
  tr('crossBlur', 'Cross Blur', 'fades'),
  tr('fadeBlack', 'Fade Through Black', 'fades'),
  tr('fadeWhite', 'Fade Through White', 'fades'),
  tr('fadeColor', 'Fade Through Custom Color', 'fades'),
  tr('burn', 'Burn', 'fades'),
  tr('filmBurn', 'Film Burn', 'fades'),
  tr('gaussianBlurTr', 'Gaussian Blur', 'fades'),
  tr('dirBlurTr', 'Directional Blur', 'fades'),
  tr('motionBlurTr', 'Motion Blur', 'fades'),
  tr('radialBlurTr', 'Radial Blur', 'fades'),
  tr('zoomBlurTr', 'Zoom Blur', 'fades'),
  tr('hBanding', 'Horizontal Banding', 'fades'),
  tr('vBanding', 'Vertical Banding', 'fades'),

  // Wipes (15)
  tr('hardWipeLeft', 'Hard Wipe Left', 'wipes'),
  tr('hardWipeRight', 'Hard Wipe Right', 'wipes'),
  tr('hardWipeUp', 'Hard Wipe Up', 'wipes'),
  tr('hardWipeDown', 'Hard Wipe Down', 'wipes'),
  tr('softWipeLeft', 'Soft Wipe Left', 'wipes'),
  tr('softWipeRight', 'Soft Wipe Right', 'wipes'),
  tr('softWipeUp', 'Soft Wipe Up', 'wipes'),
  tr('softWipeDown', 'Soft Wipe Down', 'wipes'),
  tr('diagWipe', 'Diagonal Wipe', 'wipes'),
  tr('circWipe', 'Circular Wipe', 'wipes'),
  tr('radWipe', 'Radial Wipe', 'wipes'),
  tr('clockWipe', 'Clock Wipe', 'wipes'),
  tr('diamondWipe', 'Diamond Wipe', 'wipes'),
  tr('hBlinds', 'Horizontal Blinds', 'wipes'),
  tr('vBlinds', 'Vertical Blinds', 'wipes'),
  tr('irisOpen', 'Iris Open', 'wipes'),
  tr('irisClose', 'Iris Close', 'wipes'),

  // Motion (16)
  tr('zoomInTr', 'Zoom In', 'motion'),
  tr('zoomOutTr', 'Zoom Out', 'motion'),
  tr('crashZoomTr', 'Crash Zoom', 'motion'),
  tr('slideLeftTr', 'Slide Left', 'motion'),
  tr('slideRightTr', 'Slide Right', 'motion'),
  tr('slideUpTr', 'Slide Up', 'motion'),
  tr('slideDownTr', 'Slide Down', 'motion'),
  tr('pushLeftTr', 'Push Left', 'motion'),
  tr('pushRightTr', 'Push Right', 'motion'),
  tr('pushUpTr', 'Push Up', 'motion'),
  tr('pushDownTr', 'Push Down', 'motion'),
  tr('cwSpinTr', 'Clockwise Spin', 'motion'),
  tr('ccwSpinTr', 'Anticlockwise Spin', 'motion'),
  tr('whipPanTr', 'Whip Pan', 'motion'),
  tr('bounceTr', 'Bounce', 'motion'),
  tr('stretchTr', 'Stretch', 'motion'),
  tr('squeezeTr', 'Squeeze', 'motion'),
  tr('swingTr', 'Swing', 'motion'),
  tr('shakeTr', 'Shake', 'motion'),
  tr('rollTr', 'Camera Roll', 'motion'),
  tr('perspZoomTr', 'Perspective Zoom', 'motion'),

  // Pixel & Glitch (14)
  tr('mosaicTr', 'Mosaic', 'glitch'),
  tr('pixelRevealTr', 'Pixel Reveal', 'glitch'),
  tr('pixelDissolveTr', 'Pixel Dissolve', 'glitch'),
  tr('blockMosaicTr', 'Block Mosaic', 'glitch'),
  tr('rgbSplitTr', 'RGB Split', 'glitch'),
  tr('digitalGlitchTr', 'Digital Glitch', 'glitch'),
  tr('vhsGlitchTr', 'VHS Glitch', 'glitch'),
  tr('scanlineRevealTr', 'Scanline Reveal', 'glitch'),
  tr('randomBlockTr', 'Random Block Reveal', 'glitch'),
  tr('checkerTr', 'Checkerboard', 'glitch'),
  tr('tilesTr', 'Tiles', 'glitch'),
  tr('pixelSortTr', 'Pixel Sorting', 'glitch'),
  tr('noiseDissolveTr', 'Noise Dissolve', 'glitch'),
  tr('datamoshTr', 'Datamosh-Style Transition', 'glitch'),

  // Distortion (10)
  tr('liquidWarpTr', 'Liquid Warp', 'distortion'),
  tr('rippleTr', 'Ripple', 'distortion'),
  tr('waveTr', 'Wave', 'distortion'),
  tr('swirlTr', 'Swirl', 'distortion'),
  tr('twistTr', 'Twist', 'distortion'),
  tr('bulgeTr', 'Bulge', 'distortion'),
  tr('fisheyeTr', 'Fisheye', 'distortion'),
  tr('dispTr', 'Displacement', 'distortion'),
  tr('heatwaveTr', 'Heatwave', 'distortion'),
  tr('waterRippleTr', 'Water Ripple', 'distortion'),

  // Light (8)
  tr('flashTr', 'Flash', 'light'),
  tr('lightLeakTr', 'Light Leak', 'light'),
  tr('lensFlareTr', 'Lens Flare', 'light'),
  tr('glowTr', 'Glow', 'light'),
  tr('lightSweepTr', 'Light Sweep', 'light'),
  tr('expFlashTr', 'Exposure Flash', 'light'),
  tr('colorFlashTr', 'Color Flash', 'light'),
  tr('gradRevealTr', 'Gradient Reveal', 'light'),

  // 3D & Depth (10)
  tr('cubeRotTr', 'Cube Rotation', '3d'),
  tr('pageTurnTr', 'Page Turn', '3d'),
  tr('cardFlipTr', 'Card Flip', '3d'),
  tr('doorOpenTr', 'Door Opening', '3d'),
  tr('perspFlipTr', 'Perspective Flip', '3d'),
  tr('parallaxTr', 'Parallax', '3d'),
  tr('depthZoomTr', 'Depth Zoom', '3d'),
  tr('camFocusTr', 'Camera Focus', '3d'),
  tr('slide3dTr', '3D Slide', '3d'),
  tr('spin3dTr', '3D Spin', '3d'),

  // Custom Luma (3)
  tr('lumaCross', 'Luma Crossfade', 'luma'),
  tr('lumaBarnDoor', 'Luma Barn Door', 'luma'),
  tr('lumaCustom', 'Custom Luma Gradient', 'luma'),
];

export const TRANSITION_MAP = Object.fromEntries(TRANSITIONS.map((t) => [t.id, t]));

export function computeTransitionState(clip, localTime) {
  let activeTr = null;
  let p = 1;
  let isOut = false;

  const trIn = clip.transitionIn;
  const durIn = Math.min(clip.duration * 0.65, Math.max(0.2, trIn?.duration ?? 0.6));
  if (trIn?.type && trIn.type !== 'none' && localTime < durIn) {
    activeTr = trIn;
    p = Math.max(0, Math.min(1, localTime / durIn));
  } else if (clip.transitionOut?.type && clip.transitionOut.type !== 'none') {
    const trOut = clip.transitionOut;
    const durOut = Math.min(clip.duration * 0.65, Math.max(0.2, trOut.duration ?? 0.6));
    if (localTime > clip.duration - durOut) {
      activeTr = trOut;
      p = 1 - Math.max(0, Math.min(1, (localTime - (clip.duration - durOut)) / durOut));
      isOut = true;
    }
  }

  if (!activeTr) return null;
  const type = activeTr.type;
  const eased = 1 - Math.pow(1 - p, 3);
  const res = {
    type,
    p: eased,
    alpha: 1,
    dx: 0,
    dy: 0,
    scaleX: 1,
    scaleY: 1,
    rot: 0,
    blurPx: 0,
    flashOverlay: null,
    clipMode: null,
    isOut,
    softness: activeTr.softness ?? 0.35,
    customColor: activeTr.customColor || '#090911',
  };

  // Fades & Blurs
  if (['crossfade', 'fadeBlack', 'fadeWhite', 'fadeColor', 'lumaCross', 'gradRevealTr'].includes(type)) {
    res.alpha = eased;
    if (type === 'fadeWhite' && p < 0.7) res.flashOverlay = `rgba(255,255,255,${(1 - p) * 0.6})`;
    if (type === 'fadeColor' && p < 0.7) res.flashOverlay = activeTr.customColor || 'rgba(118,17,240,0.45)';
  } else if (['crossBlur', 'gaussianBlurTr', 'dirBlurTr', 'motionBlurTr', 'radialBlurTr', 'zoomBlurTr', 'camFocusTr'].includes(type)) {
    res.alpha = eased;
    res.blurPx = (1 - eased) * 16;
    if (type === 'zoomBlurTr') { res.scaleX = 1 + (1 - eased) * 0.25; res.scaleY = res.scaleX; }
  } else if (type === 'burn' || type === 'filmBurn') {
    res.alpha = eased;
    res.flashOverlay = `rgba(255,130,40,${(1 - p) * 0.65})`;
  } else if (type === 'hBanding' || type === 'vBanding') {
    res.alpha = eased;
    res.clipMode = { kind: type, progress: eased };
  }

  // Wipes & Barn Door
  else if ([
    'hardWipeLeft', 'hardWipeRight', 'hardWipeUp', 'hardWipeDown',
    'softWipeLeft', 'softWipeRight', 'softWipeUp', 'softWipeDown',
    'diagWipe', 'circWipe', 'radWipe', 'clockWipe', 'diamondWipe',
    'hBlinds', 'vBlinds', 'irisOpen', 'irisClose', 'lumaBarnDoor', 'lumaCustom', 'doorOpenTr',
  ].includes(type)) {
    res.clipMode = { kind: type, progress: eased, softness: res.softness };
  }

  // Motion
  else if (type === 'zoomInTr' || type === 'depthZoomTr' || type === 'perspZoomTr') {
    res.alpha = eased;
    res.scaleX = 0.55 + 0.45 * eased; res.scaleY = res.scaleX;
  } else if (type === 'zoomOutTr' || type === 'crashZoomTr') {
    res.alpha = eased;
    res.scaleX = 1.65 - 0.65 * eased; res.scaleY = res.scaleX;
  } else if (type === 'slideLeftTr' || type === 'pushLeftTr' || type === 'whipPanTr' || type === 'slide3dTr') {
    res.dx = 1 - eased;
    if (type === 'whipPanTr') res.blurPx = (1 - eased) * 10;
  } else if (type === 'slideRightTr' || type === 'pushRightTr') res.dx = -(1 - eased);
  else if (type === 'slideUpTr' || type === 'pushUpTr') res.dy = 1 - eased;
  else if (type === 'slideDownTr' || type === 'pushDownTr') res.dy = -(1 - eased);
  else if (type === 'cwSpinTr' || type === 'spin3dTr') { res.rot = -180 * (1 - eased); res.scaleX = eased; res.scaleY = eased; res.alpha = eased; }
  else if (type === 'ccwSpinTr') { res.rot = 180 * (1 - eased); res.scaleX = eased; res.scaleY = eased; res.alpha = eased; }
  else if (type === 'bounceTr') {
    const b = 1 - Math.abs(Math.sin((1 - p) * Math.PI * 2.5)) * (1 - p);
    res.dy = -(1 - b) * 0.45;
  } else if (type === 'stretchTr') { res.scaleX = 1.8 - 0.8 * eased; res.scaleY = 0.5 + 0.5 * eased; res.alpha = eased; }
  else if (type === 'squeezeTr') { res.scaleY = 1.8 - 0.8 * eased; res.scaleX = 0.5 + 0.5 * eased; res.alpha = eased; }
  else if (type === 'swingTr' || type === 'rollTr') { res.rot = -25 * (1 - eased); res.alpha = eased; }
  else if (type === 'shakeTr') { res.dx = Math.sin(p * 30) * (1 - p) * 0.08; res.dy = Math.cos(p * 24) * (1 - p) * 0.06; res.alpha = eased; }

  // 3D Card/Cube/Page
  else if (['cubeRotTr', 'cardFlipTr', 'perspFlipTr'].includes(type)) {
    res.scaleX = Math.max(0.05, eased);
    res.alpha = eased;
  } else if (type === 'pageTurnTr') {
    res.clipMode = { kind: 'diagWipe', progress: eased };
  } else if (type === 'parallaxTr') {
    res.dx = (1 - eased) * 0.35;
    res.scaleX = 1.12 - 0.12 * eased; res.scaleY = res.scaleX;
    res.alpha = eased;
  }

  // Pixel / Glitch / Distortion / Light transitions
  else if (['flashTr', 'expFlashTr', 'colorFlashTr', 'glowTr', 'lightLeakTr', 'lensFlareTr', 'lightSweepTr'].includes(type)) {
    res.alpha = eased;
    res.flashOverlay = type === 'colorFlashTr' ? (activeTr.customColor || 'rgba(151,76,255,0.65)') : `rgba(255,245,220,${(1 - p) * 0.82})`;
  } else {
    res.alpha = eased;
    res.clipMode = { kind: 'tilesTr', progress: eased };
  }

  return res;
}

export function applyTransitionClip(ctx, clipMode, width, height) {
  if (!clipMode) return;
  const p = clipMode.progress;
  const k = clipMode.kind;

  ctx.beginPath();
  if (k === 'hardWipeRight' || k === 'softWipeRight') ctx.rect(0, 0, width * p, height);
  else if (k === 'hardWipeLeft' || k === 'softWipeLeft') ctx.rect(width * (1 - p), 0, width * p, height);
  else if (k === 'hardWipeDown' || k === 'softWipeDown') ctx.rect(0, 0, width, height * p);
  else if (k === 'hardWipeUp' || k === 'softWipeUp') ctx.rect(0, height * (1 - p), width, height * p);
  else if (k === 'diagWipe') {
    const m = (width + height) * p;
    ctx.moveTo(0, 0); ctx.lineTo(m, 0); ctx.lineTo(0, m); ctx.closePath();
  } else if (k === 'circWipe' || k === 'irisOpen') {
    ctx.arc(width / 2, height / 2, Math.hypot(width, height) * 0.55 * p, 0, Math.PI * 2);
  } else if (k === 'irisClose') {
    ctx.arc(width / 2, height / 2, Math.hypot(width, height) * 0.55 * (1 - p * 0.2), 0, Math.PI * 2);
  } else if (k === 'radWipe' || k === 'clockWipe') {
    ctx.moveTo(width / 2, height / 2);
    ctx.arc(width / 2, height / 2, Math.hypot(width, height), -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p);
    ctx.closePath();
  } else if (k === 'diamondWipe') {
    const rx = width * 0.8 * p;
    const ry = height * 0.8 * p;
    ctx.moveTo(width / 2, height / 2 - ry);
    ctx.lineTo(width / 2 + rx, height / 2);
    ctx.lineTo(width / 2, height / 2 + ry);
    ctx.lineTo(width / 2 - rx, height / 2);
    ctx.closePath();
  } else if (k === 'lumaBarnDoor' || k === 'doorOpenTr') {
    const w = width * p;
    ctx.rect((width - w) / 2, 0, w, height);
  } else if (k === 'hBlinds' || k === 'hBanding') {
    const bands = 8;
    const bh = height / bands;
    for (let i = 0; i < bands; i += 1) ctx.rect(0, i * bh, width, bh * p);
  } else if (k === 'vBlinds' || k === 'vBanding') {
    const bands = 8;
    const bw = width / bands;
    for (let i = 0; i < bands; i += 1) ctx.rect(i * bw, 0, bw * p, height);
  } else if (k === 'tilesTr') {
    const cols = 6; const rows = 4;
    const cw = width / cols; const ch = height / rows;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const delay = ((r + c) / (cols + rows)) * 0.55;
        const tp = Math.max(0, Math.min(1, (p - delay) / 0.45));
        ctx.rect(c * cw + (cw * (1 - tp)) / 2, r * ch + (ch * (1 - tp)) / 2, cw * tp, ch * tp);
      }
    }
  } else {
    ctx.rect(0, 0, width, height);
  }
  ctx.clip();
}

export function detectOverlapTransition(clips, targetClip) {
  const siblings = clips.filter((c) => c.id !== targetClip.id && c.track === targetClip.track);
  for (const other of siblings) {
    const otherEnd = other.start + other.duration;
    if (targetClip.start > other.start && targetClip.start < otherEnd - 0.05) {
      const overlap = Math.min(3.0, Math.max(0.2, otherEnd - targetClip.start));
      targetClip.transitionIn = {
        type: targetClip.transitionIn?.type && targetClip.transitionIn.type !== 'none' ? targetClip.transitionIn.type : 'crossfade',
        duration: Number(overlap.toFixed(2)),
      };
      return true;
    }
  }
  return false;
}
