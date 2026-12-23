/**
 * Unified effects & filters engine combining catalog metadata, pixel passes,
 * Canvas 2D compositing, temporal motion trails, and thumbnail rendering.
 */

import {
  EFFECTS,
  EFFECT_CATEGORIES,
  EFFECT_MAP,
} from './effects-data.js';
import {
  FILTERS,
  FILTER_CATEGORIES,
  FILTER_MAP,
  FILTER_SETS,
  applyAdvancedColorPixels,
  applyLutToPixels,
  hasAdvancedGrading,
} from './filters-grading.js';
import { isFilterActiveAtTime } from './animations-engine.js';
import { applyDuotone, processPixelEffect, runPixelPass } from './pixel-ops.js';
import { applyClipMaskPath, drawPostEffectOverlay } from './overlay-ops.js';
import { getEffectStack, getFilterStack } from './effect-stacks.js';

export { EFFECTS, EFFECT_CATEGORIES, EFFECT_MAP, FILTERS, FILTER_CATEGORIES, FILTER_MAP, FILTER_SETS };

const PIXEL_EFFECT_IDS = new Set([
  'sharpen', 'unsharpMask', 'deconvolution', 'topazCrisp', 'auraContrast', 'corruptedSilhouette',
  'smooth', 'edgeDetection', 'outline', 'edgeGlow', 'neonGlow', 'glowOutlineOnly', 'whiteRimOutline',
  'emboss', 'bevel', 'invert', 'negative', 'bloom', 'rgbSplit', 'chromatic', 'chromaticShift',
  'pixelation', 'mosaic', 'retroGraphics', 'pixelSorting', 'digitalNoise', 'tvStatic', 'datamosh', 'datamoshSmear',
  'posterize', 'solarize', 'threshold', 'comic', 'cartoon', 'pencilSketch', 'oilPainting',
  'watercolor', 'halftone', 'dithering', 'duotone', 'tritone', 'thermalVision', 'xrayStyle',
  'infraredStyle', 'colorIsolation', 'selectiveColor', 'colorReplacement', 'technicolor', 'hslControls', 'levels', 'ntscEffect',
  'smartBlur', 'quantizationNr', 'hqdn3d', 'waveletNr', 'debanding', 'spotRemover', 'alphaChannel', 'unpremultiplyAlpha',
  'fisheye', 'barrelDistortion', 'lensDistortion', 'pincushionDistortion', 'waterRipple',
  'wave', 'heatwave', 'liquidDistortion', 'swirl', 'twirl', 'bulge', 'pinch',
  'displacement', 'perspectiveWarp', 'perspectiveScaling', 'meshWarp', 'magnifyingGlass', 'cornerPin', 'reflect',
  'equirectToRectilinear', 'equirectToStereographic', 'equirectangularWrap', 'hemisphericalToEquirect', 'rectilinearToEquirect', 'transform360',
  'greenScreen', 'blueScreen', 'chromaKey', 'screenThreshold', 'screenColor',
  'customColorKey', 'colorRangeRemoval', 'spillSuppression', 'bwRemoval', 'lumaKey',
  'invertedMask', 'gradientMask', 'edgeFeathering', 'alphaMasking',
]);

export function buildClipCssFilter(clip, localTime) {
  const parts = [];
  const filterOn = isFilterActiveAtTime(clip, localTime);
  const filterDefs = filterOn ? getFilterStack(clip).map((id) => FILTER_MAP[id]).filter(Boolean) : [];
  for (const filterDef of filterDefs) if (filterDef.css) parts.push(filterDef.css);

  const effectIds = filterOn ? getEffectStack(clip) : [];
  const intensity = (clip.effectIntensity ?? 50) / 50;
  const speed = (clip.effectSpeed ?? 50) / 50;

  for (const effId of effectIds) {
    if (effId === 'blur' || effId === 'averageBlur' || effId === 'gaussianBlur') {
      parts.push(`blur(${(effId === 'gaussianBlur' ? 9 : 7) * intensity}px)`);
    }
    else if (effId === 'glass') parts.push(`blur(${(4 * intensity).toFixed(1)}px) contrast(108%)`);
    else if (effId === 'vhs') parts.push(`contrast(${115 + 15 * intensity}%) saturate(${125 + 20 * intensity}%)`);
    else if (effId === 'vaporwave') parts.push('saturate(175%) hue-rotate(42deg) contrast(115%)');
    else if (effId === 'filmic') parts.push('contrast(118%) saturate(88%) sepia(18%)');
    else if (effId === 'sepia') parts.push(`sepia(${Math.min(100, Math.round(85 * intensity))}%)`);
    else if (effId === 'disco') parts.push(`hue-rotate(${Math.round(localTime * 160 * speed)}deg) saturate(150%)`);
    else if (effId === 'colorShift') parts.push(`hue-rotate(${Math.round(localTime * 90 * speed)}deg)`);
    else if (effId === 'colorCycling') parts.push(`hue-rotate(${Math.round(localTime * 220 * speed)}deg) saturate(135%)`);
    else if (effId === 'glow' || effId === 'outerGlow') parts.push(`brightness(${108 + 12 * intensity}%) saturate(124%)`);
    else if (effId === 'diffusion') parts.push(`brightness(${106 + 8 * intensity}%) contrast(96%)`);
    else if (effId === 'topazCrisp') parts.push(`contrast(${Math.round(112 + 12 * intensity)}%) saturate(${Math.round(108 + 10 * intensity)}%)`);
    else if (effId === 'auraContrast') parts.push(`contrast(${Math.round(138 + 20 * intensity)}%) saturate(${Math.round(Math.max(45, 86 - 12 * intensity))}%) brightness(${Math.round(92)}%)`);
    else if (effId === 'corruptedSilhouette') parts.push('contrast(210%) saturate(38%) brightness(64%)');
    else if (effId === 'exposureFlicker' || effId === 'digitalFlicker') {
      const fl = 75 + 45 * Math.abs(Math.sin(localTime * 16 * speed));
      parts.push(`brightness(${Math.round(fl)}%)`);
    } else if (effId === 'bgFlicker') {
      const phase = Math.floor(localTime * 16 * speed) % 3;
      parts.push(phase === 0 ? 'brightness(165%) contrast(140%)' : phase === 1 ? 'brightness(55%) contrast(165%)' : 'contrast(130%)');
    }
  }

  const exposure = clip.exposure ?? 100;
  const contrast = clip.contrast ?? 100;
  const saturation = (clip.saturation ?? 100) + ((clip.vibrance ?? 0) * 0.65);
  const temp = clip.temperature ?? 0;
  const hueShift = clip.hue ?? 0;
  const blur = clip.blur ?? 0;

  if (exposure !== 100) parts.push(`brightness(${exposure}%)`);
  if (contrast !== 100) parts.push(`contrast(${contrast}%)`);
  if (saturation !== 100) parts.push(`saturate(${Math.max(0, Math.round(saturation))}%)`);
  if (temp > 0) parts.push(`sepia(${Math.min(100, temp)}%)`);
  if (temp < 0) parts.push(`hue-rotate(${Math.max(-45, temp)}deg)`);
  if (hueShift !== 0) parts.push(`hue-rotate(${hueShift}deg)`);
  if (blur > 0) parts.push(`blur(${blur}px)`);

  return parts.length ? parts.join(' ') : 'none';
}

function drawFilterOverlays(ctx, filterDefs, clip, drawW, drawH) {
  for (const filterDef of filterDefs) {
    if (!filterDef.tint && !filterDef.gradient && !filterDef.customTint) continue;
    ctx.save();
    if (filterDef.gradient) {
      const g = ctx.createLinearGradient(-drawW / 2, -drawH / 2, drawW / 2, drawH / 2);
      g.addColorStop(0, filterDef.gradient[0]);
      g.addColorStop(1, filterDef.gradient[1]);
      ctx.fillStyle = g;
    } else if (filterDef.customTint) {
      ctx.globalAlpha = 0.35;
      ctx.fillStyle = clip.customFilterColor || '#974cff';
    } else {
      ctx.fillStyle = filterDef.tint;
    }
    ctx.fillRect(-drawW / 2, -drawH / 2, drawW, drawH);
    ctx.restore();
  }
}

export function drawStyledVisual({
  ctx,
  sourceEl,
  clip,
  localTime,
  drawW,
  drawH,
  stageW,
  stageH,
  trailFrames = null,
}) {
  const filterOn = isFilterActiveAtTime(clip, localTime);
  const effectIds = filterOn ? getEffectStack(clip) : [];
  const tiledEffectId = effectIds.find((id) => id === 'vertical' || id === 'radial');
  const glitchEffectId = effectIds.find((id) => ['glitch', 'screenTearing', 'signalInterference', 'badTv', 'digitalDistortion'].includes(id));
  const filterDefs = filterOn ? getFilterStack(clip).map((id) => FILTER_MAP[id]).filter(Boolean) : [];
  const intensity = (clip.effectIntensity ?? 50) / 50;
  const speed = (clip.effectSpeed ?? 50) / 50;

  // Background replacement solid backdrop behind keyed subject
  if (effectIds.includes('backgroundReplacement')) {
    ctx.save();
    ctx.fillStyle = clip.backdropColor || '#1e1965';
    ctx.fillRect(-stageW / 2, -stageH / 2, stageW, stageH);
    ctx.restore();
  }

  // Shadows rendered behind layer
  if (effectIds.includes('shadow') || effectIds.includes('dropShadow')) {
    ctx.shadowColor = 'rgba(0,0,0,0.82)';
    ctx.shadowBlur = effectIds.includes('dropShadow') ? 28 : 14;
    ctx.shadowOffsetX = effectIds.includes('dropShadow') ? 14 : 7;
    ctx.shadowOffsetY = effectIds.includes('dropShadow') ? 16 : 8;
  }

  // Pixel-level effect pass
  let drawable = sourceEl;
  for (const effectId of effectIds) {
    if (PIXEL_EFFECT_IDS.has(effectId))
      drawable = processPixelEffect(drawable, drawW, drawH, { ...clip, effectPreset: effectId }, localTime);
  }

  // Filter duotone pixel pass
  for (const filterDef of filterDefs) if (filterDef.duotone) {
    const mix = (filterDef.mix ?? 0.85) * ((clip.filterIntensity ?? 100) / 100);
    drawable = runPixelPass(drawable, drawW, drawH, (d) =>
      applyDuotone(d, filterDef.duotone[0], filterDef.duotone[1], mix),
    );
  }

  // Advanced Color Grading & Custom .cube 3D LUT pass
  if (hasAdvancedGrading(clip) || clip.customLut) {
    drawable = runPixelPass(drawable, drawW, drawH, (d) => {
      if (hasAdvancedGrading(clip)) applyAdvancedColorPixels(d, clip);
      if (clip.customLut) applyLutToPixels(d, clip.customLut);
    });
  }

  // Blur fill / Pillar echo blur background pass
  if (effectIds.includes('blurFill') || effectIds.includes('pillarEchoBlur')) {
    const blurFillId = effectIds.includes('pillarEchoBlur') ? 'pillarEchoBlur' : 'blurFill';
    ctx.save();
    ctx.filter = `blur(${Math.round((blurFillId === 'pillarEchoBlur' ? 24 : 18) * intensity)}px) brightness(0.72)`;
    const coverScale = Math.max(stageW / drawW, stageH / drawH) * 1.1;
    ctx.drawImage(drawable, (-drawW * coverScale) / 2, (-drawH * coverScale) / 2, drawW * coverScale, drawH * coverScale);
    ctx.restore();
  }

  // Temporal echo / motion trail / ghosting frames behind current frame
  if (trailFrames?.length && effectIds.some((id) => ['motionTrail', 'ghosting', 'echo', 'timeEcho'].includes(id))) {
    ctx.save();
    trailFrames.forEach((tf, idx) => {
      ctx.globalAlpha = ((idx + 1) / (trailFrames.length + 1)) * 0.42 * Math.min(1.4, intensity);
      const off = (trailFrames.length - idx) * (effectIds.includes('echo') ? 8 : 3);
      ctx.drawImage(tf, -drawW / 2 - off, -drawH / 2, drawW, drawH);
    });
    ctx.restore();
  }

  ctx.save();

  // Flips, elastic scale, stabilization & mirror
  for (const effectId of effectIds) {
    if (effectId === 'flipHorizontal') ctx.scale(-1, 1);
    else if (effectId === 'flipVertical') ctx.scale(1, -1);
    else if (effectId === 'elasticScale') {
      ctx.scale(1 + 0.14 * Math.sin(localTime * 5 * speed), 1 - 0.12 * Math.sin(localTime * 5 * speed));
    } else if (effectId === 'reframe') {
      ctx.scale(1.18, 1.18);
    } else if (effectId === 'videoStabilization' || effectId === 'stabilization360') {
      ctx.scale(1.06, 1.06);
      ctx.translate(Math.sin(localTime * 2.2) * 3, Math.cos(localTime * 1.9) * 2);
    } else if (effectId === 'nervousEffect') {
      ctx.translate((Math.sin(localTime * 47 * speed)) * 4 * intensity, (Math.cos(localTime * 53 * speed)) * 4 * intensity);
    } else if (effectId === 'noSync') {
      ctx.translate(0, ((localTime * 90 * speed) % (drawH * 0.25)) - drawH * 0.12);
    } else if (effectId === 'mirror') {
      ctx.drawImage(drawable, 0, 0, (drawable.width || drawable.videoWidth || drawable.naturalWidth || drawW) / 2, drawable.height || drawable.videoHeight || drawable.naturalHeight || drawH, -drawW / 2, -drawH / 2, drawW / 2, drawH);
      ctx.save();
      ctx.scale(-1, 1);
      ctx.drawImage(drawable, 0, 0, (drawable.width || drawable.videoWidth || drawable.naturalWidth || drawW) / 2, drawable.height || drawable.videoHeight || drawable.naturalHeight || drawH, -drawW / 2, -drawH / 2, drawW / 2, drawH);
      ctx.restore();
      for (const id of effectIds.filter((id) => id !== 'mirror'))
        drawPostEffectOverlay(ctx, drawable, { ...clip, effectPreset: id }, localTime, drawW, drawH);
      drawFilterOverlays(ctx, filterDefs, clip, drawW, drawH);
      ctx.restore();
      return;
    }
  }

  // Mask clipping shapes
  for (const effectId of effectIds) applyClipMaskPath(ctx, effectId, drawW, drawH, localTime, speed);

  // Kaleidoscope
  if (effectIds.includes('kaleidoscope')) {
    const slices = 8;
    const rad = (Math.PI * 2) / slices;
    const spin = localTime * 0.6 * speed;
    const radius = Math.max(drawW, drawH) * 0.75;
    for (let i = 0; i < slices; i += 1) {
      ctx.save();
      ctx.rotate(i * rad + spin);
      if (i % 2 === 1) ctx.scale(1, -1);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, radius, -rad / 2, rad / 2); ctx.closePath(); ctx.clip();
      ctx.drawImage(drawable, -drawW / 2, -drawH / 2, drawW, drawH);
      ctx.restore();
    }
    for (const effectId of effectIds)
      drawPostEffectOverlay(ctx, drawable, { ...clip, effectPreset: effectId }, localTime, drawW, drawH);
    drawFilterOverlays(ctx, filterDefs, clip, drawW, drawH);
    ctx.restore();
    return;
  }

  // Vertical / Radial tiled grids
  if (tiledEffectId) {
    const cols = 5;
    const rows = 4;
    const cw = drawW / cols;
    const ch = drawH / rows;
    for (let r = 0; r < rows; r += 1) {
      for (let c = 0; c < cols; c += 1) {
        const dx = -drawW / 2 + c * cw + (tiledEffectId === 'radial' && r % 2 === 1 ? cw * 0.35 : 0);
        const dy = -drawH / 2 + r * ch;
        ctx.drawImage(drawable, dx, dy, cw - 3, ch - 3);
      }
    }
    for (const effectId of effectIds)
      drawPostEffectOverlay(ctx, drawable, { ...clip, effectPreset: effectId }, localTime, drawW, drawH);
    drawFilterOverlays(ctx, filterDefs, clip, drawW, drawH);
    ctx.restore();
    return;
  }

  // Glitch / Screen tearing / Signal interference / Bad TV / Digital distortion slice render
  if (glitchEffectId) {
    const strips = glitchEffectId === 'screenTearing' ? 6 : 10;
    const sh = drawH / strips;
    const sw = drawable.width || drawable.videoWidth || drawable.naturalWidth || drawW;
    const sTotH = drawable.height || drawable.videoHeight || drawable.naturalHeight || drawH;
    for (let i = 0; i < strips; i += 1) {
      const thresh = glitchEffectId === 'badTv' ? 0.1 : 0.35;
      const jitter = Math.sin(localTime * 35 + i * 2.1) > thresh ? Math.sin(localTime * 70 + i) * 20 * intensity : 0;
      ctx.drawImage(drawable, 0, (i / strips) * sTotH, sw, sTotH / strips, -drawW / 2 + jitter, -drawH / 2 + i * sh, drawW, sh + 1);
    }
    for (const effectId of effectIds)
      drawPostEffectOverlay(ctx, drawable, { ...clip, effectPreset: effectId }, localTime, drawW, drawH);
    drawFilterOverlays(ctx, filterDefs, clip, drawW, drawH);
    ctx.restore();
    return;
  }

  // Standard draw (skip opaque fill when hollowBorderGlow is used without glowOutlineOnly)
  if (!(effectIds.includes('hollowBorderGlow') && !effectIds.includes('glowOutlineOnly'))) {
    ctx.drawImage(drawable, -drawW / 2, -drawH / 2, drawW, drawH);
  }

  // Post overlays (lighting, particles, vignette, depth of field, scanlines)
  for (const effectId of effectIds)
    drawPostEffectOverlay(ctx, drawable, { ...clip, effectPreset: effectId }, localTime, drawW, drawH);

  // Filter color overlay tint (supports gradient & custom overlay filter presets)
  drawFilterOverlays(ctx, filterDefs, clip, drawW, drawH);

  ctx.restore();
}

let fallbackThumbImg = null;
function getFallbackThumbSource() {
  if (fallbackThumbImg) return fallbackThumbImg;
  const c = document.createElement('canvas');
  c.width = 160;
  c.height = 100;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 160, 100);
  g.addColorStop(0, '#1c3d2e');
  g.addColorStop(0.55, '#6a7d39');
  g.addColorStop(1, '#1d1c2b');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 160, 100);
  ctx.fillStyle = '#e5a93c';
  ctx.beginPath(); ctx.arc(118, 28, 16, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#18241d';
  ctx.beginPath(); ctx.moveTo(0, 100); ctx.lineTo(52, 42); ctx.lineTo(106, 78); ctx.lineTo(160, 48); ctx.lineTo(160, 100); ctx.closePath(); ctx.fill();
  fallbackThumbImg = c;
  return c;
}

const thumbCache = new Map();

export function renderCatalogThumbnail(sourceEl, { filterId = 'none', effectId = 'none', cacheKey = 'default' }) {
  const fullKey = `${cacheKey}|${filterId}|${effectId}`;
  if (thumbCache.has(fullKey)) return thumbCache.get(fullKey);

  const c = document.createElement('canvas');
  c.width = 112;
  c.height = 70;
  const ctx = c.getContext('2d');
  const src = sourceEl || getFallbackThumbSource();

  ctx.fillStyle = '#090911';
  ctx.fillRect(0, 0, c.width, c.height);

  const mockClip = {
    filterPreset: filterId,
    effectPreset: effectId,
    effectIntensity: 60,
    effectSpeed: 50,
    chromaColor: effectId === 'blueScreen' ? 'blue' : 'green',
    chromaThreshold: 35,
    bwMode: 'black',
    bwThreshold: 28,
  };

  ctx.save();
  ctx.translate(c.width / 2, c.height / 2);
  if (effectId === 'rotate' || effectId === 'cameraRoll') ctx.rotate((12 * Math.PI) / 180);
  if (effectId === 'rotation3d') ctx.scale(0.82, 0.92);
  const scale = effectId === 'crashZoom' || effectId === 'cameraZoom' || effectId === 'cameraDolly' ? 1.32 : effectId === 'slowZoom' ? 1.15 : 1;
  ctx.filter = buildClipCssFilter(mockClip, 0.7);
  drawStyledVisual({
    ctx,
    sourceEl: src,
    clip: mockClip,
    localTime: 0.7,
    drawW: c.width * scale,
    drawH: c.height * scale,
    stageW: c.width,
    stageH: c.height,
  });
  ctx.restore();
  const url = c.toDataURL('image/jpeg', 0.68);
  if (thumbCache.size > 400) thumbCache.clear();
  thumbCache.set(fullKey, url);
  return url;
}
