/**
 * Viral CapCut / After Effects Edit Styles Engine & Beat-Sync Flash Cutter.
 * Shared identically by UI controls (Templates / Animations / Speed) and AI Agent tools.
 */

import { copyClip } from './composition.js';
import { applyKeyframePreset } from './animations-engine.js';

export const VIRAL_STYLE_RECIPES = [
  {
    id: 'era_scrubber',
    label: 'Timeline / Era Scrubber',
    badge: 'Carousel + Sigma',
    description: 'Top year scrubber bar (2022–2025) + white-bordered carousel cards + Sigma/Aura hard grade + whip pan.',
    defaultEras: ['2022', '2023', '2024', '2025'],
    defaultTitle: 'THE EVOLUTION',
    defaultBpm: 128,
    accent: '#ffffff',
  },
  {
    id: 'flash_cutout',
    label: 'Flash BG + Cutout Glow',
    badge: 'Strobe / Beat-Sync',
    description: 'Rapid number/strobe BG flicker, subject white rim outline glow, high-contrast B&W & impact typography.',
    defaultTitle: 'STRONGEST ON EARTH',
    defaultBpm: 145,
    accent: '#ffffff',
  },
  {
    id: 'velocity_tribute',
    label: 'AE Velocity Tribute',
    badge: 'Velocity Shake',
    description: 'Roll-call card opener, After Effects beat velocity shake, Topaz crisp clarity & creator watermark slam.',
    defaultTitle: 'AE • ALIGHT • BLURR • RAMU',
    defaultWatermark: '@RAMU.EDITS',
    defaultBpm: 135,
    accent: '#974cff',
  },
  {
    id: 'incident_datamosh',
    label: 'Incident / Datamosh Phonk',
    badge: 'Glitch + VS Banner',
    description: 'Contrasting VS incident banner + heavy datamosh block smear, VHS tracking tear, scanlines & bass pulse.',
    defaultTopLeft: 'NASA NOW 2026',
    defaultTopRight: 'CREW INCIDENT 2011',
    defaultBpm: 138,
    accent: '#ff3b5c',
  },
  {
    id: 'analog_horror',
    label: 'Analog Horror Silhouette',
    badge: 'Creepypasta / Bass',
    description: 'Corrupted dark silhouette, glowing anime eyes overlay, crimson blood-drip vignette & red warning title.',
    defaultTitle: 'HE IS WATCHING YOU!!',
    defaultBpm: 95,
    accent: '#ff2b3d',
  },
  {
    id: 'bait_switch_flex',
    label: 'Fake Shorts UI Bait & Switch',
    badge: 'Hook -> Topaz Flex',
    description: 'Fake Shorts/TikTok pause & rewind HUD hook -> whip-pan drop into luxury Topaz crisp flex montage.',
    defaultTitle: 'ALL WE WANT IS...',
    defaultWatermark: '@RAMU.EDITS',
    defaultBpm: 132,
    accent: '#ffd026',
  },
];

export const VIRAL_STYLE_MAP = Object.fromEntries(VIRAL_STYLE_RECIPES.map((r) => [r.id, r]));

function splitSliceOut(clip, owner, cutAbs, absStart, uidFn) {
  const localOffset = cutAbs - absStart;
  if (!(localOffset > 0.08 && localOffset < clip.duration - 0.08)) return null;
  const right = copyClip(clip, uidFn);
  right.start = +(clip.start + localOffset).toFixed(3);
  right.duration = +(clip.duration - localOffset).toFixed(3);
  right.trimStart = +((clip.trimStart || 0) + localOffset * (clip.speed || 1)).toFixed(3);
  right.motionOffset = +((clip.motionOffset || 0) + localOffset).toFixed(3);
  right.transitionIn = { type: 'none', duration: 0.5 };
  right.animIn = 'none';
  clip.transitionOut = null;
  clip.animOut = 'none';
  clip.duration = +localOffset.toFixed(3);
  const idx = owner.indexOf(clip);
  owner.splice(idx + 1, 0, right);
  return right;
}

/**
 * Splits a clip cleanly into beat-synced slices (or 2-6 frame strobe intervals)
 * and applies rhythmic velocity / flash / carousel motion across slices.
 */
export function beatSplitAndAnimateClip({
  clip,
  owner,
  bpm = 132,
  framesPerCut = 0,
  mode = 'velocity',
  uidFn,
  maxSlices = 16,
  fps = 30,
}) {
  if (!clip || !Array.isArray(owner)) return { slicesCreated: 0, sliceIds: [] };
  const rawStep = framesPerCut > 0
    ? Math.max(0.12, framesPerCut / Math.max(12, fps))
    : Math.max(0.2, 60 / Math.max(40, Math.min(240, bpm)));

  const minStep = Math.max(rawStep, clip.duration / Math.max(2, maxSlices));
  const step = Math.max(0.16, +minStep.toFixed(3));
  if (clip.duration < step * 1.65) {
    return { slicesCreated: 1, sliceIds: [clip.id], intervalSec: +clip.duration.toFixed(3) };
  }

  const slices = [clip];
  let cur = clip;
  while (cur.duration > step * 1.35 && slices.length < maxSlices) {
    const right = splitSliceOut(cur, owner, cur.start + step, cur.start, uidFn);
    if (!right) break;
    slices.push(right);
    cur = right;
  }

  slices.forEach((sl, idx) => {
    const isOdd = idx % 2 === 1;
    if (mode === 'flash') {
      sl.scale = isOdd ? 112 : 100;
      sl.effectStack = isOdd ? ['bgFlicker', 'directionalBlur', 'whiteRimOutline'] : ['bgFlicker', 'whiteRimOutline'];
      sl.effectPreset = sl.effectStack.at(-1);
      sl.customColor = '#ffffff';
      sl.effectSpeed = 115;
      sl.filterPreset = 'highContrastBw';
      sl.filterStack = ['highContrastBw'];
      applyKeyframePreset(sl, 'kf_flashImpact', { intensity: 0.9, durationScale: 0.65 });
      if (idx > 0) sl.transitionIn = { type: isOdd ? 'flashTr' : 'whipPanTr', duration: Math.min(0.25, sl.duration * 0.4) };
    } else if (mode === 'carousel') {
      sl.effectStack = ['whiteBorderFrame', 'auraContrast'];
      sl.effectPreset = 'whiteBorderFrame';
      sl.customColor = '#ffffff';
      sl.filterPreset = 'auraSigma';
      sl.filterStack = ['auraSigma'];
      sl.scale = 88;
      applyKeyframePreset(sl, isOdd ? 'kf_carouselSlideRight' : 'kf_carouselSlideLeft', { intensity: 0.95 });
      if (idx > 0) sl.transitionIn = { type: 'whipPanTr', duration: Math.min(0.32, sl.duration * 0.35) };
    } else {
      // 'velocity'
      sl.effectStack = isOdd ? ['velocityShake', 'topazCrisp', 'zoomBlur'] : ['velocityShake', 'topazCrisp'];
      sl.effectPreset = sl.effectStack.at(-1);
      sl.filterPreset = 'topazLux';
      sl.filterStack = ['topazLux'];
      sl.effectSpeed = 95;
      applyKeyframePreset(sl, 'kf_velocityHitZoom', { intensity: 1.0, durationScale: 0.85 });
      if (idx > 0) sl.transitionIn = { type: isOdd ? 'flashTr' : 'zoomInTr', duration: Math.min(0.28, sl.duration * 0.35) };
    }
  });

  return { slicesCreated: slices.length, sliceIds: slices.map((s) => s.id), intervalSec: step, slices };
}

function defaultEnsureTrack(project, trackId) {
  if (!project.tracks) project.tracks = {};
  if (!project.trackOrder) project.trackOrder = Object.keys(project.tracks);
  if (!project.tracks[trackId]) {
    const kind = trackId.startsWith('audio') ? 'audio' : trackId.startsWith('text') ? 'text' : 'video';
    project.tracks[trackId] = {
      id: trackId,
      label: trackId[0].toUpperCase() + trackId.slice(1),
      kind,
      muted: false,
      hidden: false,
      locked: false,
      blendMode: 'source-over',
    };
    if (kind === 'audio') project.trackOrder.push(trackId);
    else project.trackOrder.unshift(trackId);
  }
}

export function applyViralStyleRecipe({
  project,
  targetClip,
  styleId,
  start = null,
  end = null,
  options = {},
  uidFn,
  ensureTrackExists = null,
  ownerOf = null,
  startOf = null,
}) {
  const recipe = VIRAL_STYLE_MAP[styleId];
  if (!project || !recipe) return { ok: false, error: `Unknown viral style "${styleId}".` };

  const mkTrack = ensureTrackExists || ((tid) => defaultEnsureTrack(project, tid));
  mkTrack('overlay');
  mkTrack('text');

  let rangeStart = start !== null && start !== undefined ? Math.max(0, Number(start)) : null;
  let rangeEnd = end !== null && end !== undefined ? Math.max(0, Number(end)) : null;

  // Isolate [rangeStart, rangeEnd] inside targetClip if a sub-range was specified
  let workingClip = targetClip;
  if (workingClip && rangeStart !== null) {
    const owner = ownerOf ? ownerOf(workingClip) : project.clips;
    const abs0 = startOf ? startOf(workingClip) : workingClip.start;
    const abs1 = abs0 + workingClip.duration;
    if (rangeStart > abs0 + 0.08 && rangeStart < abs1 - 0.08) {
      const right = splitSliceOut(workingClip, owner, rangeStart, abs0, uidFn);
      if (right) workingClip = right;
    }
    const wAbs0 = startOf ? startOf(workingClip) : workingClip.start;
    const wAbs1 = wAbs0 + workingClip.duration;
    if (rangeEnd !== null && rangeEnd > wAbs0 + 0.15 && rangeEnd < wAbs1 - 0.08) {
      splitSliceOut(workingClip, owner, rangeEnd, wAbs0, uidFn);
    }
  }

  const allVisual = (project.clips || []).filter((c) => c.mediaType !== 'audio' && !c.track.startsWith('text'));
  let scopedClips = [];
  if (rangeStart !== null || rangeEnd !== null) {
    const r0 = rangeStart ?? 0;
    const r1 = rangeEnd ?? (workingClip ? workingClip.start + workingClip.duration : r0 + 6);
    scopedClips = allVisual.filter((c) => c.start + c.duration > r0 + 0.04 && c.start < r1 - 0.04);
  }
  if (!scopedClips.length && workingClip) scopedClips = [workingClip];
  if (!scopedClips.length) {
    return { ok: false, error: 'Add or select a video/image clip on the timeline first.' };
  }

  scopedClips.sort((a, b) => a.start - b.start);
  const segStart = scopedClips[0].start;
  const segEnd = scopedClips.reduce((m, c) => Math.max(m, c.start + c.duration), segStart);
  const segDur = Math.max(0.5, +(segEnd - segStart).toFixed(3));
  const bpm = Math.max(60, Math.min(220, Number(options.bpm ?? recipe.defaultBpm) || 132));
  const addOverlays = options.addOverlays !== false;

  const addedOverlays = [];
  const modifiedIds = [];
  let beatCutInfo = null;

  const pushOverlay = (el) => {
    project.clips.push(el);
    addedOverlays.push({ id: el.id, label: el.label, track: el.track, start: el.start, duration: el.duration });
  };

  if (styleId === 'era_scrubber') {
    const eras = Array.isArray(options.eras) && options.eras.length >= 2
      ? options.eras
      : recipe.defaultEras;
    if (scopedClips.length === 1 && scopedClips[0].duration >= 2.2) {
      const target = scopedClips[0];
      const owner = ownerOf ? ownerOf(target) : project.clips;
      beatCutInfo = beatSplitAndAnimateClip({
        clip: target,
        owner,
        bpm: Math.min(90, bpm),
        mode: 'carousel',
        uidFn,
        maxSlices: Math.max(3, Math.min(6, eras.length)),
      });
      scopedClips = beatCutInfo.slices || scopedClips;
    } else {
      scopedClips.forEach((c, idx) => {
        c.effectStack = ['whiteBorderFrame', 'auraContrast'];
        c.effectPreset = 'whiteBorderFrame';
        c.customColor = options.accentColor || '#ffffff';
        c.filterPreset = 'auraSigma';
        c.filterStack = ['auraSigma'];
        c.scale = 88;
        applyKeyframePreset(c, idx % 2 === 0 ? 'kf_carouselSlideLeft' : 'kf_carouselSlideRight');
        if (idx > 0) c.transitionIn = { type: 'whipPanTr', duration: Math.min(0.35, c.duration * 0.4) };
      });
    }
    if (addOverlays) {
      pushOverlay({
        id: uidFn('el'),
        label: 'Era Scrubber Bar',
        mediaType: 'image',
        track: 'overlay',
        start: +segStart.toFixed(3),
        duration: segDur,
        x: 0,
        y: -36,
        scale: 100,
        rotation: 0,
        opacity: 1,
        blendMode: 'source-over',
        filterPreset: 'none',
        effectPreset: 'none',
        elementData: { kind: 'viralHud', hudId: 'eraScrubber', eras, color: options.accentColor || '#ffffff' },
      });
    }
  } else if (styleId === 'flash_cutout') {
    const first = scopedClips[0];
    const owner = ownerOf ? ownerOf(first) : project.clips;
    if (first && first.duration >= 1.2 && scopedClips.length <= 2) {
      beatCutInfo = beatSplitAndAnimateClip({
        clip: first,
        owner,
        bpm,
        mode: 'flash',
        uidFn,
        maxSlices: 12,
      });
      scopedClips = beatCutInfo.slices || scopedClips;
    } else {
      scopedClips.forEach((c, idx) => {
        c.effectStack = idx % 2 === 0 ? ['whiteRimOutline', 'bgFlicker'] : ['whiteRimOutline', 'bgFlicker', 'directionalBlur'];
        c.effectPreset = 'whiteRimOutline';
        c.customColor = options.accentColor || '#ffffff';
        c.filterPreset = 'highContrastBw';
        c.filterStack = ['highContrastBw'];
        applyKeyframePreset(c, 'kf_flashPulseLoop', { intensity: 0.9 });
      });
    }
    if (addOverlays) {
      pushOverlay({
        id: uidFn('el'),
        label: 'Number Rain Flicker',
        mediaType: 'image',
        track: 'overlay',
        start: +segStart.toFixed(3),
        duration: segDur,
        x: 0,
        y: 0,
        scale: 100,
        rotation: 0,
        opacity: 0.42,
        blendMode: 'screen',
        filterPreset: 'none',
        effectPreset: 'numberRainBg',
        effectStack: ['numberRainBg'],
        effectSpeed: 130,
        elementData: { kind: 'callout', graphicId: 'roundedRect' },
      });
      pushOverlay({
        id: uidFn('text'),
        label: (options.titleText || recipe.defaultTitle).slice(0, 32),
        mediaType: 'text',
        track: 'text',
        start: +segStart.toFixed(3),
        duration: segDur,
        x: 0,
        y: 28,
        scale: 100,
        rotation: 0,
        opacity: 1,
        animIn: 'wigglePop',
        animInDur: 0.45,
        text: {
          content: options.titleText || recipe.defaultTitle,
          fontFamily: 'Impact, sans-serif',
          fontSize: 68,
          fontWeight: '800',
          color: '#ffffff',
          outlineWidth: 5,
          outlineColor: '#090911',
          shadowBlur: 16,
          align: 'center',
          animation: 'zoom',
        },
      });
    }
  } else if (styleId === 'velocity_tribute') {
    const first = scopedClips[0];
    const owner = ownerOf ? ownerOf(first) : project.clips;
    if (first && first.duration >= 1.5 && scopedClips.length <= 2) {
      beatCutInfo = beatSplitAndAnimateClip({
        clip: first,
        owner,
        bpm,
        mode: 'velocity',
        uidFn,
        maxSlices: 10,
      });
      scopedClips = beatCutInfo.slices || scopedClips;
    } else {
      scopedClips.forEach((c, idx) => {
        c.effectStack = ['velocityShake', 'topazCrisp', 'zoomBlur'];
        c.effectPreset = 'velocityShake';
        c.filterPreset = 'topazLux';
        c.filterStack = ['topazLux'];
        c.effectSpeed = 95;
        applyKeyframePreset(c, 'kf_velocityHitZoom');
        if (idx > 0) c.transitionIn = { type: 'flashTr', duration: Math.min(0.3, c.duration * 0.4) };
      });
    }
    if (addOverlays) {
      pushOverlay({
        id: uidFn('el'),
        label: 'Editor Roll-Call',
        mediaType: 'image',
        track: 'overlay',
        start: +segStart.toFixed(3),
        duration: Math.min(2.6, segDur),
        x: 0,
        y: -26,
        scale: 100,
        rotation: 0,
        opacity: 1,
        elementData: { kind: 'viralHud', hudId: 'tributeRollCall', text: options.titleText || recipe.defaultTitle },
      });
      pushOverlay({
        id: uidFn('el'),
        label: 'Watermark Slam',
        mediaType: 'image',
        track: 'overlay',
        start: +segStart.toFixed(3),
        duration: segDur,
        x: 0,
        y: 38,
        scale: 100,
        rotation: 0,
        opacity: 1,
        elementData: { kind: 'viralHud', hudId: 'watermarkSlam', text: options.watermark || recipe.defaultWatermark, color: '#ffffff' },
      });
      applyKeyframePreset(project.clips.at(-1), 'kf_watermarkSlam');
    }
  } else if (styleId === 'incident_datamosh') {
    scopedClips.forEach((c, idx) => {
      c.effectStack = ['datamoshSmear', 'vhsTrackingError', 'scanlines', 'bassPulse'];
      c.effectPreset = 'datamoshSmear';
      c.effectIntensity = 80;
      c.filterPreset = 'phonkCrimson';
      c.filterStack = ['phonkCrimson'];
      applyKeyframePreset(c, 'kf_bassPumpLoop', { intensity: 0.9 });
      if (idx > 0) c.transitionIn = { type: 'datamoshTr', duration: Math.min(0.45, c.duration * 0.4) };
    });
    if (addOverlays) {
      pushOverlay({
        id: uidFn('el'),
        label: 'Incident VS Banner',
        mediaType: 'image',
        track: 'overlay',
        start: +segStart.toFixed(3),
        duration: segDur,
        x: 0,
        y: -36,
        scale: 100,
        rotation: 0,
        opacity: 1,
        elementData: {
          kind: 'viralHud',
          hudId: 'incidentBanner',
          topLeft: options.titleText || recipe.defaultTopLeft,
          topRight: options.subtitleText || recipe.defaultTopRight,
        },
      });
    }
  } else if (styleId === 'analog_horror') {
    scopedClips.forEach((c) => {
      c.effectStack = ['corruptedSilhouette', 'bloodDrip', 'softVignetteRed', 'bassPulse'];
      c.effectPreset = 'corruptedSilhouette';
      c.effectIntensity = 85;
      c.filterPreset = 'analogHorror';
      c.filterStack = ['analogHorror'];
      applyKeyframePreset(c, 'kf_horrorCreepIn', { intensity: 1.05 });
    });
    if (addOverlays) {
      pushOverlay({
        id: uidFn('el'),
        label: 'Glowing Horror Eyes',
        mediaType: 'image',
        track: 'overlay',
        start: +segStart.toFixed(3),
        duration: segDur,
        x: 0,
        y: -10,
        scale: 100,
        rotation: 0,
        opacity: 1,
        elementData: { kind: 'viralHud', hudId: 'glowingEyes', color: options.accentColor || '#ffffff' },
      });
      pushOverlay({
        id: uidFn('text'),
        label: (options.titleText || recipe.defaultTitle).slice(0, 32),
        mediaType: 'text',
        track: 'text',
        start: +segStart.toFixed(3),
        duration: segDur,
        x: 0,
        y: 34,
        scale: 100,
        rotation: 0,
        opacity: 1,
        animIn: 'blurReveal',
        animInDur: 0.6,
        text: {
          content: options.titleText || recipe.defaultTitle,
          fontFamily: 'Impact, sans-serif',
          fontSize: 56,
          fontWeight: '800',
          color: '#ff2b3d',
          outlineWidth: 4,
          outlineColor: '#050508',
          shadowBlur: 18,
          align: 'center',
          animation: 'fade',
        },
      });
    }
  } else if (styleId === 'bait_switch_flex') {
    const first = scopedClips[0];
    const owner = ownerOf ? ownerOf(first) : project.clips;
    let hookClips = [first];
    let flexClips = scopedClips.slice(1);
    if (scopedClips.length === 1 && first.duration >= 2.0) {
      const splitAt = first.start + Math.min(2.2, first.duration * 0.4);
      const flexRight = splitSliceOut(first, owner, splitAt, first.start, uidFn);
      if (flexRight) {
        flexClips = [flexRight];
        scopedClips.push(flexRight);
      }
    }
    hookClips.forEach((c) => {
      c.effectStack = ['cameraShake'];
      c.effectPreset = 'cameraShake';
      c.effectIntensity = 30;
    });
    flexClips.forEach((c) => {
      c.effectStack = ['velocityShake', 'topazCrisp'];
      c.effectPreset = 'velocityShake';
      c.filterPreset = 'topazLux';
      c.filterStack = ['topazLux'];
      c.transitionIn = { type: 'whipPanTr', duration: Math.min(0.35, c.duration * 0.4) };
      applyKeyframePreset(c, 'kf_velocityHitZoom');
    });
    if (addOverlays) {
      const hookDur = hookClips[0].duration;
      pushOverlay({
        id: uidFn('el'),
        label: 'Fake Shorts UI Hook',
        mediaType: 'image',
        track: 'overlay',
        start: +hookClips[0].start.toFixed(3),
        duration: hookDur,
        x: 0,
        y: 0,
        scale: 100,
        rotation: 0,
        opacity: 1,
        elementData: { kind: 'viralHud', hudId: 'fakeShortsUi', text: options.watermark || '@ramu.edits' },
      });
      if (flexClips.length) {
        const fStart = flexClips[0].start;
        const fEnd = flexClips.reduce((m, c) => Math.max(m, c.start + c.duration), fStart);
        pushOverlay({
          id: uidFn('el'),
          label: 'Flex Watermark',
          mediaType: 'image',
          track: 'overlay',
          start: +fStart.toFixed(3),
          duration: +(fEnd - fStart).toFixed(3),
          x: 0,
          y: 38,
          scale: 100,
          rotation: 0,
          opacity: 1,
          elementData: { kind: 'viralHud', hudId: 'watermarkSlam', text: options.watermark || '@RAMU.EDITS', color: '#ffd026' },
        });
      }
    }
  }

  for (const c of scopedClips) modifiedIds.push(c.id);

  return {
    ok: true,
    styleId,
    label: recipe.label,
    range: { start: +segStart.toFixed(3), end: +segEnd.toFixed(3), duration: segDur },
    modifiedClipIds: modifiedIds,
    addedOverlays,
    beatCutInfo: beatCutInfo ? { slicesCreated: beatCutInfo.slicesCreated, intervalSec: beatCutInfo.intervalSec } : null,
  };
}
