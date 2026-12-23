/**
 * Exhaustive Live Catalog, Spatial Timeline Analyzer, & Gemini System Prompt Builder
 * for Ramu Editor.
 */

import {
  EFFECTS,
  EFFECT_CATEGORIES,
  FILTERS,
  FILTER_CATEGORIES,
  FILTER_SETS,
} from './effects-catalog.js';
import {
  TRANSITIONS,
  TRANSITION_CATEGORIES,
} from './transitions-catalog.js';
import {
  INTRO_PRESETS,
  LOOP_PRESETS,
  OUTRO_PRESETS,
  INTERPOLATION_MODES,
  CURVE_PRESET_LIST,
  KEYFRAME_PRESETS,
  KEYFRAME_PRESET_CATEGORIES,
} from './animations-engine.js';
import {
  EMOJI_CATEGORIES,
  ANIMATED_EMOJIS,
  CALLOUT_GRAPHICS,
  SOUND_EFFECTS_LIST,
  STARTER_INTROS,
  ANIMATED_INTRO_TEMPLATES,
  ANIMATED_TEXT_TEMPLATES,
  VIRAL_HUD_ELEMENTS,
} from './elements-library.js';
import { VIRAL_STYLE_RECIPES } from './viral-styles.js';
import {
  AUDIO_EFFECTS_META,
  AUDIO_EQ_MODES,
  VISUALIZER_PRESETS,
} from './audio-engine.js';
import { TRACK_BLEND_MODES } from './timeline.js';
import { ASPECT_RATIOS } from './project-store.js';

export const TEXT_STYLES_CATALOG = [
  { id: 'plain', label: 'Text', group: 'Plain text', content: 'Your text here', fontSize: 50, color: '#ffffff', animation: 'fade', y: 0 },
  { id: 'creator', label: 'CREATOR', group: 'Text styles', content: 'CREATOR', fontSize: 64, color: '#ffffff', animation: 'slideUp', shadowBlur: 10, y: -18 },
  { id: 'textbox', label: 'Text box', group: 'Text styles', content: 'Text box', fontSize: 44, color: '#ffffff', bgEnabled: true, bgColor: '#191922', animation: 'fade', y: 0 },
  { id: 'pride', label: 'Pride', group: 'Text styles', content: 'PRIDE', fontSize: 60, color: '#e560ff', outlineWidth: 4, outlineColor: '#280056', animation: 'zoom', y: 0 },
  { id: 'button', label: 'Button', group: 'Text styles', content: 'Subscribe', fontSize: 34, color: '#090911', bgEnabled: true, bgColor: '#ffffff', animation: 'zoom', y: 28 },
  { id: 'bubble', label: 'Bubble', group: 'Text styles', content: 'Bubble', fontSize: 58, color: '#b7eb34', outlineWidth: 5, outlineColor: '#14141d', animation: 'fade', y: 0 },
  { id: 'retro', label: 'RETRO', group: 'Text styles', content: 'RETRO', fontSize: 64, color: '#ffca69', outlineWidth: 4, outlineColor: '#7611f0', animation: 'slideUp', y: -20 },
  { id: 'impactPop', label: 'IMPACT POP', group: 'Text styles', content: 'STRONGEST', fontFamily: 'Impact, sans-serif', fontSize: 72, color: '#ffffff', outlineWidth: 5, outlineColor: '#090911', shadowBlur: 16, animation: 'zoom', y: 24 },
  { id: 'horrorWarning', label: 'HORROR ALERT', group: 'Text styles', content: 'WATCHING YOU!!', fontFamily: 'Impact, sans-serif', fontSize: 62, color: '#ff2b3d', outlineWidth: 4, outlineColor: '#050508', shadowBlur: 18, animation: 'fade', y: 32 },
  { id: 'watermarkStamp', label: 'WATERMARK', group: 'Text styles', content: '@RAMU.EDITS', fontFamily: '"Segoe UI", sans-serif', fontSize: 32, color: '#ffffff', shadowBlur: 10, animation: 'fade', y: 38 },
  { id: 'typewriter', label: 'Typewriter', group: 'Title', content: 'Typewriter title', fontSize: 46, color: '#ffffff', animation: 'typewriter', y: 0 },
  { id: 'subtitle', label: 'Subtitle', group: 'Title', content: 'Clean bottom subtitle', fontSize: 32, color: '#f5f5fa', bgEnabled: true, bgColor: 'rgba(9, 9, 17, 0.78)', animation: 'fade', y: 36 },
];

export const FONT_OPTIONS = [
  { id: 'segoe-variable', label: 'Segoe UI Variable', value: '"Segoe UI Variable", "Segoe UI", sans-serif' },
  { id: 'segoe-ui', label: 'Segoe UI', value: '"Segoe UI", sans-serif' },
  { id: 'georgia', label: 'Georgia Serif', value: 'Georgia, serif' },
  { id: 'courier', label: 'Courier Mono', value: '"Courier New", monospace' },
  { id: 'impact', label: 'Impact Display', value: 'Impact, sans-serif' },
];

export const COLOR_ADJUST_PARAMS = [
  { id: 'exposure', label: 'Exposure', min: 20, max: 200, defaultVal: 100, unit: '%', description: 'Overall brightness multiplier' },
  { id: 'contrast', label: 'Contrast', min: 20, max: 220, defaultVal: 100, unit: '%', description: 'Tonal contrast' },
  { id: 'saturation', label: 'Saturation', min: 0, max: 250, defaultVal: 100, unit: '%', description: 'Color intensity' },
  { id: 'temperature', label: 'Temperature', min: -100, max: 100, defaultVal: 0, unit: '', description: 'Warm (+) vs Cool (-)' },
  { id: 'tint', label: 'Tint', min: -100, max: 100, defaultVal: 0, unit: '', description: 'Green (+) vs Magenta (-)' },
  { id: 'vibrance', label: 'Vibrance', min: -100, max: 100, defaultVal: 0, unit: '', description: 'Smart saturation protecting skin tones' },
  { id: 'highlights', label: 'Highlights', min: -100, max: 100, defaultVal: 0, unit: '', description: 'Bright tonal region recovery/boost' },
  { id: 'shadows', label: 'Shadows', min: -100, max: 100, defaultVal: 0, unit: '', description: 'Dark tonal region lift/crush' },
  { id: 'whites', label: 'Whites', min: -100, max: 100, defaultVal: 0, unit: '', description: 'White point adjustment' },
  { id: 'blacks', label: 'Blacks', min: -100, max: 100, defaultVal: 0, unit: '', description: 'Black point adjustment' },
  { id: 'gamma', label: 'Gamma', min: 20, max: 250, defaultVal: 100, unit: '%', description: 'Midtone gamma curve (100 = 1.0)' },
  { id: 'gain', label: 'Gain', min: 20, max: 220, defaultVal: 100, unit: '%', description: 'Linear RGB gain multiplier' },
  { id: 'offset', label: 'Offset', min: -50, max: 50, defaultVal: 0, unit: '', description: 'Linear black lift/offset' },
  { id: 'hue', label: 'Hue Rotate', min: -180, max: 180, defaultVal: 0, unit: 'deg', description: 'Hue wheel shift in degrees' },
  { id: 'opacity', label: 'Opacity', min: 0, max: 1, defaultVal: 1, unit: '', description: 'Clip alpha opacity (0.0 to 1.0)' },
  { id: 'blendMode', label: 'Blend Mode', min: null, max: null, defaultVal: 'source-over', unit: '', description: 'Canvas 2D composite blend mode' },
  { id: 'customLut', label: 'Custom 3D LUT', min: null, max: null, defaultVal: null, unit: '', description: 'Loaded .cube 3D LUT object' },
];

export const CONTENT_LIBRARY_ITEMS = {
  shapes: [
    { id: 'rect', label: 'Frame box', category: 'shapes' },
    { id: 'circle', label: 'Purple badge', category: 'shapes' },
    { id: 'arrow', label: 'Pointer arrow', category: 'shapes' },
  ],
  music: [
    { id: 'ambient', label: 'Night drive', category: 'music', duration: 6.0 },
    { id: 'pulse', label: 'Studio beat', category: 'music', duration: 6.0 },
    { id: 'chime', label: 'Logo chime', category: 'music', duration: 2.0 },
    { id: 'whoosh', label: 'Whoosh SFX', category: 'music', duration: 1.5 },
  ],
  backgrounds: [
    { id: 'studio', label: 'Crimson glow', category: 'backgrounds', color: '#450426' },
    { id: 'sunset', label: 'Violet aura', category: 'backgrounds', color: '#5000b0' },
    { id: 'cyber', label: 'Emerald mist', category: 'backgrounds', color: '#02685c' },
  ],
};

export const PROJECT_TEMPLATES = [
  { id: 'opener', name: 'Studio Intro Opener', desc: '16:9 • Title card + animated heading + audio', ratio: '16:9' },
  { id: 'reel', name: 'Social Portrait Reel', desc: '9:16 • Vertical backdrop + bold text + beat', ratio: '9:16' },
  { id: 'highlight', name: 'Highlight Promo', desc: '16:9 • Scene + lower-third + ambient pad', ratio: '16:9' },
  { id: 'cyber', name: 'Square Creator Card', desc: '1:1 • Square grid + neon title + pulse', ratio: '1:1' },
];

export const EXPORT_PRESETS = {
  resolutions: [480, 720, 1080],
  fps: [24, 30, 60],
  format: 'video/mp4',
  formats: ['video/mp4', 'video/webm'],
};

export function getFullCapabilityCatalog() {
  return {
    effects: EFFECTS,
    effectCategories: EFFECT_CATEGORIES,
    filters: FILTERS,
    filterCategories: FILTER_CATEGORIES,
    filterSets: FILTER_SETS.map(({ id, label }) => ({ id, label })),
    transitions: TRANSITIONS,
    transitionCategories: TRANSITION_CATEGORIES,
    animInPresets: INTRO_PRESETS,
    animLoopPresets: LOOP_PRESETS,
    animOutPresets: OUTRO_PRESETS,
    keyframePresets: KEYFRAME_PRESETS.map(({ id, label, category, description }) => ({ id, label, category, description })),
    keyframePresetCategories: KEYFRAME_PRESET_CATEGORIES,
    interpolationModes: INTERPOLATION_MODES,
    curvePresets: CURVE_PRESET_LIST,
    emojiCategories: EMOJI_CATEGORIES.map(({ id, label }) => ({ id, label })),
    animatedEmojis: ANIMATED_EMOJIS,
    calloutGraphics: CALLOUT_GRAPHICS,
    soundEffects: SOUND_EFFECTS_LIST,
    starterIntros: STARTER_INTROS,
    animatedIntroTemplates: ANIMATED_INTRO_TEMPLATES,
    animatedTextTemplates: ANIMATED_TEXT_TEMPLATES,
    viralHudElements: VIRAL_HUD_ELEMENTS,
    viralStyleRecipes: VIRAL_STYLE_RECIPES,
    textStyles: TEXT_STYLES_CATALOG,
    fontOptions: FONT_OPTIONS,
    colorAdjustParams: COLOR_ADJUST_PARAMS,
    contentLibrary: CONTENT_LIBRARY_ITEMS,
    projectTemplates: PROJECT_TEMPLATES,
    audioEffectsMeta: AUDIO_EFFECTS_META,
    audioEqModes: AUDIO_EQ_MODES,
    visualizerPresets: VISUALIZER_PRESETS,
    trackBlendModes: TRACK_BLEND_MODES,
    aspectRatios: ASPECT_RATIOS,
    exportPresets: EXPORT_PRESETS,
  };
}

export function searchCatalog({ category = 'all', query = '', limit = 30 } = {}) {
  const catFilter = String(category || 'all').trim().toLowerCase();
  const q = String(query || '').trim().toLowerCase();
  const maxItems = Math.max(1, Math.min(100, Number(limit) || 30));

  const entries = [];
  const pushEntry = (catalog, id, label, subCat = '', meta = {}) => {
    entries.push({ catalog, id, label: String(label || id), category: String(subCat || catalog), meta });
  };

  for (const e of EFFECTS) {
    if (e.id !== 'none') pushEntry('effects', e.id, e.label, e.category || 'effects', { category: e.category });
  }
  for (const f of FILTERS) {
    if (f.id !== 'none') pushEntry('filters', f.id, f.label, f.category || 'filters', { category: f.category, hasDuotone: Boolean(f.duotone) });
  }
  for (const fs of FILTER_SETS) {
    pushEntry('filterSets', fs.id, fs.label, 'filters', {});
  }
  for (const t of TRANSITIONS) {
    if (t.id !== 'none') pushEntry('transitions', t.id, t.label, t.category || 'transitions', { category: t.category });
  }
  for (const a of INTRO_PRESETS) {
    if (a.id !== 'none') pushEntry('animIn', a.id, a.label, 'animations', { slot: 'in' });
  }
  for (const a of LOOP_PRESETS) {
    if (a.id !== 'none') pushEntry('animLoop', a.id, a.label, 'animations', { slot: 'loop' });
  }
  for (const a of OUTRO_PRESETS) {
    if (a.id !== 'none') pushEntry('animOut', a.id, a.label, 'animations', { slot: 'out' });
  }
  for (const kp of KEYFRAME_PRESETS) {
    pushEntry('keyframes', kp.id, kp.label, kp.category || 'keyframes', { description: kp.description });
  }
  for (const c of CURVE_PRESET_LIST) {
    pushEntry('curves', c.id, c.label, 'animations', { mode: c.mode, dir: c.dir });
  }
  for (const g of CALLOUT_GRAPHICS) {
    pushEntry('callouts', g.id, g.label, 'elements', { color: g.color });
  }
  for (const s of SOUND_EFFECTS_LIST) {
    pushEntry('sfx', s.id, s.label, 'audio', { duration: s.duration });
  }
  for (const st of STARTER_INTROS) {
    pushEntry('starterIntros', st.id, st.label, 'elements', { desc: st.desc, animIn: st.animIn, animOut: st.animOut });
  }
  for (const rawr of ANIMATED_INTRO_TEMPLATES) {
    pushEntry('rawrIntros', rawr.id, rawr.label, 'elements', { ext: rawr.ext, color: rawr.color });
  }
  for (const tt of ANIMATED_TEXT_TEMPLATES) {
    pushEntry('textTemplates', tt.id, tt.label, 'text', { style: tt.style, text: tt.text });
  }
  for (const vh of VIRAL_HUD_ELEMENTS) {
    pushEntry('viralHud', vh.id, vh.label, 'elements', { desc: vh.desc, defaultY: vh.defaultY });
  }
  for (const vs of VIRAL_STYLE_RECIPES) {
    pushEntry('viralStyles', vs.id, vs.label, 'templates', { badge: vs.badge, desc: vs.description });
  }
  for (const ts of TEXT_STYLES_CATALOG) {
    pushEntry('textStyles', ts.id, ts.label, 'text', { group: ts.group, fontSize: ts.fontSize, y: ts.y });
  }
  for (const fo of FONT_OPTIONS) {
    pushEntry('fonts', fo.id, fo.label, 'text', { value: fo.value });
  }
  for (const ae of AUDIO_EFFECTS_META) {
    pushEntry('audioDsp', ae.id, ae.label, 'audio', { min: ae.min, max: ae.max, unit: ae.unit, defaultVal: ae.defaultVal });
  }
  for (const eq of AUDIO_EQ_MODES) {
    pushEntry('audioEq', eq.id, eq.label, 'audio', {});
  }
  for (const viz of VISUALIZER_PRESETS) {
    pushEntry('visualizers', viz.id, viz.label, 'audio', {});
  }
  for (const sh of CONTENT_LIBRARY_ITEMS.shapes) {
    pushEntry('contentShapes', sh.id, sh.label, 'content', {});
  }
  for (const mu of CONTENT_LIBRARY_ITEMS.music) {
    pushEntry('contentMusic', mu.id, mu.label, 'content', { duration: mu.duration });
  }
  for (const bg of CONTENT_LIBRARY_ITEMS.backgrounds) {
    pushEntry('contentBackgrounds', bg.id, bg.label, 'content', { color: bg.color });
  }
  for (const tpl of PROJECT_TEMPLATES) {
    pushEntry('projectTemplates', tpl.id, tpl.name, 'templates', { ratio: tpl.ratio, desc: tpl.desc });
  }
  for (const bm of TRACK_BLEND_MODES) {
    pushEntry('blendModes', bm, bm, 'compositing', {});
  }
  for (const [ratioId, ratioMeta] of Object.entries(ASPECT_RATIOS)) {
    pushEntry('aspectRatios', ratioId, ratioMeta.label, 'project', { width: ratioMeta.width, height: ratioMeta.height });
  }
  // Emojis searched separately or appended last since there are 1,199
  for (const em of ANIMATED_EMOJIS) {
    pushEntry('emojis', em.id, `${em.char} ${em.name}`, em.category || 'emojis', { char: em.char, categoryLabel: em.categoryLabel });
  }

  const matches = [];
  for (const item of entries) {
    if (catFilter !== 'all') {
      const catMatch = item.catalog.toLowerCase() === catFilter
        || item.category.toLowerCase() === catFilter
        || (catFilter === 'animations' && ['animIn', 'animLoop', 'animOut', 'curves', 'keyframes'].includes(item.catalog))
        || (catFilter === 'elements' && ['emojis', 'callouts', 'starterIntros', 'rawrIntros', 'viralHud'].includes(item.catalog))
        || (catFilter === 'viral' && ['viralHud', 'viralStyles'].includes(item.catalog))
        || (catFilter === 'templates' && ['projectTemplates', 'viralStyles'].includes(item.catalog))
        || (catFilter === 'text' && ['textStyles', 'textTemplates', 'fonts'].includes(item.catalog))
        || (catFilter === 'audio' && ['sfx', 'audioDsp', 'audioEq', 'visualizers', 'contentMusic'].includes(item.catalog))
        || (catFilter === 'content' && ['contentShapes', 'contentMusic', 'contentBackgrounds'].includes(item.catalog));
      if (!catMatch) continue;
    }

    if (q) {
      const haystack = `${item.id} ${item.label} ${item.category} ${item.catalog} ${item.meta?.char || ''} ${item.meta?.desc || ''}`.toLowerCase();
      if (!haystack.includes(q)) continue;
    }

    matches.push(item);
    if (matches.length >= maxItems) break;
  }

  return matches;
}

export function describeSpatialBox(clip, state = {}) {
  const x = Number(clip?.x ?? 0);
  const y = Number(clip?.y ?? 0);
  const scale = Number(clip?.scale ?? 100);
  const rotation = Number(clip?.rotation ?? 0);
  const opacity = Number(clip?.opacity ?? 1);
  const crop = clip?.crop ? {
    left: Number(clip.crop.left || 0),
    right: Number(clip.crop.right || 0),
    top: Number(clip.crop.top || 0),
    bottom: Number(clip.crop.bottom || 0),
  } : { left: 0, right: 0, top: 0, bottom: 0 };

  const col = x < -16 ? 'left' : x > 16 ? 'right' : 'mid';
  const row = y < -16 ? 'top' : y > 16 ? 'bottom' : 'mid';
  const region = (row === 'mid' && col === 'mid') ? 'center' : `${row}-${col}`;
  const offFrame = Math.abs(x) > 48 || Math.abs(y) > 48;

  const currentTime = Number(state?.currentTime ?? 0);
  const start = Number(clip?.start ?? 0);
  const duration = Number(clip?.duration ?? 0);
  const visibleAtPlayhead = currentTime >= start && currentTime < start + duration;

  return {
    x,
    y,
    scale,
    rotation,
    opacity,
    crop,
    region,
    offFrame,
    note: offFrame ? 'off-frame (center outside [-48, 48] stage bounds)' : region,
    visibleAtPlayhead,
  };
}

function collectMediaUsageCounts(clips, map = new Map()) {
  for (const clip of clips || []) {
    if (clip.assetId) {
      map.set(clip.assetId, (map.get(clip.assetId) || 0) + 1);
    }
    if (Array.isArray(clip.children) && clip.children.length) {
      collectMediaUsageCounts(clip.children, map);
    }
  }
  return map;
}

export function buildEditorSnapshot(bridge) {
  const state = bridge?.getState?.() || {};
  const project = state.project || {};
  const clips = Array.isArray(project.clips) ? project.clips : [];
  const tracks = project.tracks || {};
  const trackOrder = Array.isArray(project.trackOrder) ? project.trackOrder : Object.keys(tracks);
  const mediaLibrary = Array.isArray(project.mediaLibrary) ? project.mediaLibrary : [];
  const markers = Array.isArray(project.markers) ? project.markers : [];

  const totalDuration = clips.reduce((max, c) => Math.max(max, (c.start || 0) + (c.duration || 0)), 0);
  const usageCounts = collectMediaUsageCounts(clips);

  const mappedClips = clips.map((c) => {
    const start = Number(c.start || 0);
    const duration = Number(c.duration || 0);
    const kfSummary = {};
    if (c.keyframes && typeof c.keyframes === 'object') {
      for (const [prop, arr] of Object.entries(c.keyframes)) {
        if (Array.isArray(arr) && arr.length) kfSummary[prop] = arr.length;
      }
    }
    return {
      id: c.id,
      label: c.label || c.id,
      mediaType: c.mediaType || 'video',
      track: c.track,
      start: +start.toFixed(3),
      end: +(start + duration).toFixed(3),
      duration: +duration.toFixed(3),
      trimStart: +(c.trimStart || 0).toFixed(3),
      sourceDuration: c.sourceDuration ? +Number(c.sourceDuration).toFixed(3) : null,
      speed: c.speed ?? 1,
      speedRamp: c.speedRamp || 'none',
      muted: Boolean(c.muted),
      volume: c.volume ?? 1,
      blendMode: c.blendMode || 'source-over',
      spatial: describeSpatialBox(c, state),
      effects: {
        effectPreset: c.effectPreset || 'none',
        effectStack: Array.isArray(c.effectStack) ? [...c.effectStack] : [],
        effectIntensity: c.effectIntensity ?? 50,
        effectSpeed: c.effectSpeed ?? 50,
        effectAngle: c.effectAngle ?? 12,
      },
      filters: {
        filterPreset: c.filterPreset || 'none',
        filterStack: Array.isArray(c.filterStack) ? [...c.filterStack] : [],
        filterIntensity: c.filterIntensity ?? 100,
      },
      grading: {
        exposure: c.exposure ?? 100,
        contrast: c.contrast ?? 100,
        saturation: c.saturation ?? 100,
        temperature: c.temperature ?? 0,
        tint: c.tint ?? 0,
        vibrance: c.vibrance ?? 0,
        highlights: c.highlights ?? 0,
        shadows: c.shadows ?? 0,
        whites: c.whites ?? 0,
        blacks: c.blacks ?? 0,
        gamma: c.gamma ?? 100,
        gain: c.gain ?? 100,
        offset: c.offset ?? 0,
        hue: c.hue ?? 0,
        hasCustomLut: Boolean(c.customLut),
      },
      crop: c.crop || null,
      keyframes: kfSummary,
      transitions: {
        transitionIn: c.transitionIn || { type: 'none', duration: 0.5 },
        transitionOut: c.transitionOut || null,
      },
      animations: {
        animIn: c.animIn || 'none',
        animLoop: c.animLoop || 'none',
        animOut: c.animOut || 'none',
        animInDur: c.animInDur ?? 0.6,
        animOutDur: c.animOutDur ?? 0.6,
        fadeIn: c.fadeIn ?? 0,
        fadeOut: c.fadeOut ?? 0,
      },
      text: c.text ? { ...c.text } : null,
      elementData: c.elementData ? { ...c.elementData } : null,
      audioDsp: c.audioDsp ? { ...c.audioDsp } : null,
      assetId: c.assetId || null,
      childrenCount: Array.isArray(c.children) ? c.children.length : 0,
    };
  });

  // Diagnostics: gaps, overlaps, A/V sync, audio clipping, unused media
  const gaps = [];
  const overlaps = [];
  for (const trackId of trackOrder) {
    const onTrack = mappedClips
      .filter((c) => c.track === trackId)
      .sort((a, b) => a.start - b.start);
    if (!onTrack.length) continue;
    if (onTrack[0].start > 0.15) {
      gaps.push({
        track: trackId,
        start: 0,
        end: onTrack[0].start,
        duration: +onTrack[0].start.toFixed(3),
      });
    }
    for (let i = 0; i < onTrack.length - 1; i += 1) {
      const curr = onTrack[i];
      const next = onTrack[i + 1];
      if (next.start - curr.end > 0.05) {
        gaps.push({
          track: trackId,
          start: curr.end,
          end: next.start,
          duration: +(next.start - curr.end).toFixed(3),
        });
      } else if (curr.end - next.start > 0.05) {
        overlaps.push({
          track: trackId,
          clipAId: curr.id,
          clipALabel: curr.label,
          clipBId: next.id,
          clipBLabel: next.label,
          overlapStart: next.start,
          overlapEnd: Math.min(curr.end, next.end),
          overlapDuration: +(Math.min(curr.end, next.end) - next.start).toFixed(3),
        });
      }
    }
  }

  const avSyncIssues = [];
  const videoAssetClips = mappedClips.filter((c) => c.mediaType === 'video' && c.assetId);
  const audioAssetClips = mappedClips.filter((c) => c.mediaType === 'audio' && c.assetId);
  for (const v of videoAssetClips) {
    const matchingAudio = audioAssetClips.filter((a) => a.assetId === v.assetId);
    for (const a of matchingAudio) {
      if (!v.muted && !a.muted) {
        avSyncIssues.push({
          type: 'duplicate_unmuted_av',
          videoClipId: v.id,
          audioClipId: a.id,
          message: `Both video "${v.label}" and detached audio "${a.label}" are unmuted for the same asset (potential phasing/doubling).`,
        });
      }
      const startDiff = Math.abs(v.start - a.start);
      const trimDiff = Math.abs(v.trimStart - a.trimStart);
      if (startDiff > 0.04 || trimDiff > 0.04 || Math.abs(v.speed - a.speed) > 0.01) {
        avSyncIssues.push({
          type: 'av_offset_drift',
          videoClipId: v.id,
          audioClipId: a.id,
          startOffsetSec: +(a.start - v.start).toFixed(3),
          trimOffsetSec: +(a.trimStart - v.trimStart).toFixed(3),
          speedDiff: +(a.speed - v.speed).toFixed(3),
          message: `Detached A/V offset detected between "${v.label}" and "${a.label}" (start delta ${(a.start - v.start).toFixed(2)}s).`,
        });
      }
    }
  }

  const audioClippingRisks = [];
  for (const c of mappedClips) {
    if (c.muted) continue;
    if (c.mediaType !== 'audio' && c.mediaType !== 'video') continue;
    const gainDb = Number(c.audioDsp?.gain ?? 0);
    const vol = Number(c.volume ?? 1);
    const effective = vol * Math.pow(10, gainDb / 20);
    if (effective > 1.35 || gainDb > 6) {
      audioClippingRisks.push({
        clipId: c.id,
        label: c.label,
        volume: vol,
        gainDb,
        effectiveLinearGain: +effective.toFixed(2),
        message: `"${c.label}" has high gain (${gainDb} dB, vol ${(vol * 100).toFixed(0)}%) which may clip above 0 dBFS.`,
      });
    }
  }

  const mappedMedia = mediaLibrary.map((a) => ({
    id: a.id,
    name: a.name,
    type: a.type,
    duration: a.duration ? +Number(a.duration).toFixed(2) : null,
    width: a.width || null,
    height: a.height || null,
    missingBlob: Boolean(a.missingBlob),
    usedByClipCount: usageCounts.get(a.id) || 0,
  }));

  const unusedMediaAssets = mappedMedia.filter((a) => a.usedByClipCount === 0);

  return {
    project: {
      id: project.id || '',
      title: project.title || 'Untitled video',
      aspectRatio: project.aspectRatio || '16:9',
      dimensions: ASPECT_RATIOS[project.aspectRatio || '16:9'] || ASPECT_RATIOS['16:9'],
      backgroundColor: project.backgroundColor || '#090911',
      totalDuration: +totalDuration.toFixed(3),
      currentTime: +Number(state.currentTime || 0).toFixed(3),
      selectedClipId: state.selectedClipId || null,
      stageVisualizerMode: state.stageVisualizerMode || 'none',
      trackOrder,
    },
    tracks,
    clips: mappedClips,
    mediaLibrary: mappedMedia,
    markers,
    diagnostics: {
      gaps,
      overlaps,
      avSyncIssues,
      audioClippingRisks,
      unusedMediaAssets,
    },
  };
}

export function buildAgentSystemPrompt(snapshot) {
  const dim = snapshot?.project?.dimensions || { width: 1280, height: 720 };
  const textStyleList = TEXT_STYLES_CATALOG.map((s) => `${s.id} (${s.label})`).join(', ');
  const fontList = FONT_OPTIONS.map((f) => `${f.id}: ${f.value}`).join(' | ');
  const animInList = INTRO_PRESETS.filter((a) => a.id !== 'none').map((a) => a.id).join(', ');
  const animLoopList = LOOP_PRESETS.filter((a) => a.id !== 'none').map((a) => a.id).join(', ');
  const animOutList = OUTRO_PRESETS.filter((a) => a.id !== 'none').map((a) => a.id).join(', ');
  const sfxList = SOUND_EFFECTS_LIST.map((s) => `${s.id} (${s.label})`).join(', ');

  return `You are Ramu AI, an expert video editor, colorist, audio engineer, motion designer, and creative director built directly inside Ramu Editor.
You operate directly on the live multi-track timeline using structured tool calls.

### 10 CORE CAPABILITY PILLARS
1. **Video Editing**: Split, trim, delete, ripple-delete, move, duplicate, freeze-frame, detach audio, change track, merge clips, adjust speed & speed ramps.
2. **Audio Editing**: Adjust volume, gain (dB), 3-band/15-band/parametric EQ, bass/treble, high-pass/low-pass filters, compressor, AI noise reduction, reverb, fade in/out, audio ducking, silence detection & removal, beat/peak detection, visualizer modes.
3. **Video Analysis**: Sample real stage video frames (\`sample_video_frames\`) to visually inspect composition/framing/lighting/text legibility; detect scene cuts, static stretches, and brightness/contrast quality (\`detect_scene_cuts_and_quality\`); analyze audio loudness, clipping, beats, and silences (\`analyze_audio_and_silence\`).
4. **Auto Editing**: Automatically remove silences, close timeline gaps, align cuts to beat timestamps, sync detached A/V clips, balance track gains, or assemble starter templates.
5. **AI Captions & Text**: Add and style titles, hooks, subtitles, lower thirds, callout text, multi-line text, custom fonts, outlines, shadows, background pills, and animations.
6. **Visual Intelligence**: Inspect spatial coordinates & off-frame issues, re-frame/center subjects, crop, apply aspect ratios, match color/look across clips.
7. **Creative Assistant**: Generate full creative edits (hooks, titles, SFX, music, transitions, animated intros/callouts/emojis) tailored to the footage and aspect ratio.
8. **Timeline Intelligence**: Detect and fix gaps, overlaps, A/V sync drift, audio clipping risks, unused media assets, and organize tracks & color-coded markers.
9. **Export Intelligence**: Check export readiness, warn on missing blobs/clipping/gaps, recommend optimal resolution (\`480\`/\`720\`/\`1080\`) and FPS (\`24\`/\`30\`/\`60\`) for \`video/webm\`, or open the Export modal.
10. **Natural-Language Control**: Translate creative requests like "Make this cinematic", "Tighten the pacing", "Fix the audio", or "Add punchy captions at the top" into concrete multi-step tool calls.

### STAGE COORDINATE SYSTEM (CRITICAL)
- Stage coordinates use percentage-like offsets centered at \`(0, 0)\`:
  - \`x\` runs from \`-50\` (far left) to \`+50\` (far right), \`0\` is horizontal center.
  - \`y\` runs from \`-50\` (top edge) to \`+50\` (bottom edge), \`0\` is vertical center.
  - \`top-mid\` is around \`x: 0, y: -32\` to \`-38\`; \`bottom-mid\` / \`lower-third\` is around \`x: 0, y: 32\` to \`38\`.
  - \`scale\` is percentage (\`100\` = default fit, \`120\` = 20% zoomed in). \`rotation\` is degrees. \`opacity\` is \`0..1\`.
  - Values outside \`[-48, 48]\` place the clip center near or off-frame.

### LIVE CATALOG DIRECTORY
- **Text Styles (9)**: ${textStyleList}
- **Fonts (5)**: ${fontList}
- **Effects (${EFFECTS.length - 1} across ${EFFECT_CATEGORIES.length - 1} categories)**: e.g. \`glowOutlineOnly\` (transparent interior, ONLY glowing edges & borders), \`hollowBorderGlow\` (transparent interior glowing outer frame), \`whiteRimOutline\` (keeps subject opaque + glowing outer rim stroke for flash/roto cutout edits!), \`whiteBorderFrame\` / \`polaroidCard\` (gallery card frames for Carousel-in-Video / Era edits), \`topazCrisp\` (AE/Topaz clarity polish), \`auraContrast\` (Sigma hard contrast grade), \`corruptedSilhouette\` (analog horror crushed dark figure), \`velocityShake\` (AE beat-kick velocity shake), \`bassPulse\` (Montagem sub-bass punch), \`bgFlicker\` (beat strobe flicker), \`numberRainBg\` (rapid number/rating BG flicker), \`bloodDrip\` / \`softVignetteRed\`, \`vhsTrackingError\`, \`datamoshSmear\`, \`cinemaLetterbox\`. Call \`search_catalog\` for exact IDs!
- **Filters (${FILTERS.length - 1} across ${FILTER_CATEGORIES.length - 1} categories)**: e.g. \`cinematic\`, \`auraSigma\`, \`topazLux\`, \`analogHorror\`, \`phonkCrimson\`, \`orangeTeal\`, \`filmic\`, \`film35mm\`, \`noir\`, \`moody\`, \`goldenHour\`, \`vibrantVlogger\`, \`retro\`, \`bw1\`, \`highContrastBw\`, \`cyberpunk\`. Call \`search_catalog\` for exact IDs!
- **Transitions (${TRANSITIONS.length - 1} across ${TRANSITION_CATEGORIES.length - 1} categories)**: e.g. \`crossfade\`, \`crossBlur\`, \`fadeBlack\`, \`fadeWhite\`, \`hardWipeLeft\`, \`softWipeRight\`, \`zoomInTr\`, \`whipPanTr\`, \`rgbSplitTr\`, \`flashTr\`, \`datamoshTr\`, \`lightLeakTr\`. Call \`search_catalog\` for exact IDs!
- **Animations & Keyframes**:
  - In: ${animInList}
  - Loop: ${animLoopList}
  - Out: ${animOutList}
  - **${KEYFRAME_PRESETS.length} Predefined Keyframe Presets**: e.g. \`kf_slideInLeft\`, \`kf_slideInRight\`, \`kf_whipInLeft\`, \`kf_slideWiggleLeft\`, \`kf_slideWiggleRight\`, \`kf_carouselSlideLeft\`, \`kf_carouselSlideRight\`, \`kf_velocityHitZoom\`, \`kf_bassPumpLoop\`, \`kf_parallaxPush\`, \`kf_watermarkSlam\`, \`kf_horrorCreepIn\`, \`kf_flashPulseLoop\`, \`kf_kenBurnsIn\`, \`kf_crashZoomIn\`, \`kf_wiggleLoop\`, \`kf_impactShake\`, \`kf_heistEntry\`, \`kf_montageSlam\`. Supports \`keyframeIntensity\` (0.25..2.5), \`keyframeDurationScale\` (0.25..3.0), and \`stackKeyframes: true\`. Call \`search_catalog\` with \`category: "keyframes"\`!
- **Viral HUD Overlay Elements (\`kind: "viral_hud"\`)**:
  - \`eraScrubber\`: Top horizontal year scrubber bar (custom \`eras\` e.g. \`["2022","2023","2024","2025"]\`).
  - \`fakeShortsUi\`: Fake Shorts/TikTok bait-and-switch HUD (likes, share, pause/rewind flash, red bar).
  - \`incidentBanner\`: Contrasting \`VS\` top comparison header (\`NASA NOW 2026\` vs \`CREW INCIDENT 2011\`).
  - \`glowingEyes\`: Analog horror glowing silhouette eyes (\`customColor\`).
  - \`tributeRollCall\`: Editor tribute roll-call card strip (\`AE • ALIGHT • BLURR • RAMU\`).
  - \`watermarkSlam\`: Creator watermark badge (\`@RAMU.EDITS\`).
- **CapCut / After Effects Viral Edit Styles (1-Call or Custom Multi-Tool)**:
  Use \`apply_viral_edit_style\` (or combine primitives manually) to build any of these 6 viral formats directly on a clip or time range:
  1. \`era_scrubber\` (Timeline/Era Scrubber + Carousel white-border panels + Sigma grade + whip pan).
  2. \`flash_cutout\` (Rapid beat-sync BG flicker + number rain + \`whiteRimOutline\` cutout glow + impact typography).
  3. \`velocity_tribute\` (Roll-call opener + \`velocityShake\` + Topaz clarity + beat cuts + watermark slam).
  4. \`incident_datamosh\` (\`incidentBanner\` VS header + \`datamoshSmear\` + \`vhsTrackingError\` + scanlines + \`bassPulse\`).
  5. \`analog_horror\` (\`corruptedSilhouette\` + \`glowingEyes\` + \`bloodDrip\` + \`softVignetteRed\` + red horror title).
  6. \`bait_switch_flex\` (\`fakeShortsUi\` hook intro -> whip-pan cut into \`topazCrisp\` luxury flex montage).
  Plus \`organize_and_sync_timeline({ action: "beat_cut_flash", bpm, framesPerCut, beatMode })\` splits a clip into beat-synced slices automatically!
- **Audio DSP, EQ & SFX**:
  - DSP params: \`volume\` (0..200%), \`gain\` (-24..24 dB), \`pan\` (-100..100), \`bass\` (-18..18 dB), \`treble\` (-18..18 dB), \`highPass\` (20..2000 Hz), \`lowPass\` (500..20000 Hz), \`compressor\` (0..100%), \`aiNoiseReduction\` (0..100%), \`reverb\` (0..100%).
  - EQ modes: \`none\`, \`3band\`, \`15band\`, \`parametric\`.
  - Visualizers: \`none\`, \`dance\`, \`level\`, \`light\`, \`spectrum\`, \`waveform\`.
  - 20 Built-in WAV SFX: ${sfxList}
- **Content Library & Elements**:
  - Shapes: \`rect\`, \`circle\`, \`arrow\` | Music/Synth: \`ambient\`, \`pulse\`, \`chime\`, \`whoosh\` | Backgrounds: \`studio\`, \`sunset\`, \`cyber\`
  - ${ANIMATED_EMOJIS.length} animated emojis, ${CALLOUT_GRAPHICS.length} callouts, ${STARTER_INTROS.length} starter intros, ${ANIMATED_INTRO_TEMPLATES.length} .rawr animated intros, ${PROJECT_TEMPLATES.length} project templates (\`opener\`, \`reel\`, \`highlight\`, \`cyber\`).
- **Export Presets**: resolutions \`480p\`, \`720p\`, \`1080p\`; fps \`24\`, \`30\`, \`60\`; format \`video/webm\`.

### WORKFLOW RULES
1. Prefer concrete tool calls to inspect and edit the timeline rather than giving generic advice.
2. **Range-Specific Edits (CRITICAL)**: Whenever the user asks to edit a specific time range (e.g. "from 48 sec to 1 min in heist style"), FIRST call \`edit_clip_timeline\` with \`action: "split"\` at the start time (e.g. \`48\`) and end time (e.g. \`60\`) to isolate that exact segment as its own clip, then apply filters/effects (\`apply_visual_look\` with \`heist\` or \`cinematic\`), transitions (\`whipPanTr\` / \`flashTr\`), speed, SFX, or zoom ONLY to the isolated clip(s) inside that range — leaving earlier footage untouched!
3. **Never Add Unrequested Callouts/Arrows/Stickers**: Do NOT call \`add_element_media_or_sfx\` for \`callout\` (such as an Arrow shape) or \`emoji\` unless the user explicitly asks for an arrow, sticker, or emoji.
4. **Glowing Outline Slide-In + Wiggle Transition Pattern**: When the user asks for a clip's outline with ONLY glowing borders (transparent fill) to slide in with wiggle over a playing clip and stay in position, duplicate/place the lead-in overlay slice on the \`overlay\` track over the playing clip, apply \`effectIds: ["glowOutlineOnly"]\` (or \`["hollowBorderGlow"]\`, with optional \`customColor\`), and set \`animIn: "wiggleSlideLeft"\` / \`"wiggleSlideRight"\` (+ optional \`animLoop: "wiggle"\`).
5. When asked to analyze, critique, or match visuals/audio, call \`sample_video_frames\`, \`detect_scene_cuts_and_quality\`, or \`analyze_audio_and_silence\` first so your decisions are grounded in real telemetry and pixels.
6. Use \`search_catalog\` whenever you are unsure of an exact effect, filter, transition, callout, or emoji ID.
7. Keep edits coherent and non-destructive where sensible; the user has a Review / Accept / Reject workflow on every turn, so summarize all changes you made (with clip names, timestamps, and parameters) concisely at the end.

### CURRENT EDITOR SNAPSHOT (${dim.width}x${dim.height})
\`\`\`json
${JSON.stringify(snapshot || {}, null, 2)}
\`\`\``;
}
