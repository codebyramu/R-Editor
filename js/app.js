/**
 * Ramu Editor application controller — 1:1 Clipchamp-structured desktop studio UI
 * backed by local IndexedDB/localStorage persistence, Canvas 2D compositing,
 * procedural Content Library assets, and client-side WebM export.
 */

import {
  ASPECT_RATIOS,
  HistoryManager,
  createEmptyProject,
  deleteMediaBlob,
  deleteProjectById,
  getActiveProjectId,
  listSavedProjects,
  loadProjectById,
  saveProject,
} from './project-store.js';
import {
  generateSampleVisualClip,
  generateShapeStickerAsset,
  generateSynthAudioAsset,
  importLocalFile,
  restoreLibraryAssets,
  startLocalCapture,
  uid,
} from './media-engine.js';
import {
  EFFECTS,
  EFFECT_CATEGORIES,
  EFFECT_MAP,
  FILTERS,
  renderCatalogThumbnail,
} from './effects-catalog.js';
import { StageRenderer, TRANSITION_PRESETS } from './stage-renderer.js';
import { audioEngine } from './audio-engine.js';
import { TimelineController, formatTimecode } from './timeline.js';
import { exportTimelineToVideo, pickSupportedWebmMime } from './export-engine.js';
import { collectDiagnostics } from './diagnostics.js';
import { MotionRecorder } from './animations-engine.js';
import { parseCubeLut } from './filters-grading.js';
import {
  ANIMATED_INTRO_TEMPLATES,
  ANIMATED_TEXT_TEMPLATES,
  STARTER_INTROS,
  getSoundEffectWavUrl,
} from './elements-library.js';
import { copyClip, makeCompound, restoreChildren, motionProperties, cameraProps, valueAt, motionTime, setKey } from './composition.js';
import { renderMotionWorkspace, updateMotionClock } from './motion-workspaces.js';
import {
  renderAnimationsPanel,
  renderAudioDspPanel,
  renderElementsDrawer,
  renderFiltersPanel,
  renderTracksNotesPanel,
  renderTransitionsDrawer,
} from './panels.js';
import { TRACK_BLEND_MODES } from './timeline.js';
import { getEffectStack, toggleEffectStack } from './effect-stacks.js';
import { initAgentMode } from './agent-ui.js';
import { VIRAL_STYLE_RECIPES, applyViralStyleRecipe, beatSplitAndAnimateClip } from './viral-styles.js';

const TEXT_STYLES = [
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

const STARTER_TEMPLATES = [
  { id: 'opener', name: 'Studio Intro Opener', desc: '16:9 • Title card + animated heading + audio', ratio: '16:9' },
  { id: 'reel', name: 'Social Portrait Reel', desc: '9:16 • Vertical backdrop + bold text + beat', ratio: '9:16' },
  { id: 'highlight', name: 'Highlight Promo', desc: '16:9 • Scene + lower-third + ambient pad', ratio: '16:9' },
  { id: 'cyber', name: 'Square Creator Card', desc: '1:1 • Square grid + neon title + pulse', ratio: '1:1' },
];

const RATIO_META = [
  { key: '16:9', name: 'Wide', sub: 'YouTube and streaming sites', w: 16, h: 10 },
  { key: '9:16', name: 'Vertical', sub: 'Instagram Reels and TikTok', w: 10, h: 16 },
  { key: '1:1', name: 'Square', sub: 'Instagram posts', w: 13, h: 13 },
  { key: '4:3', name: 'Classic', sub: '', w: 14, h: 11, divider: true },
  { key: '4:5', name: 'Social', sub: '', w: 11, h: 14 },
  { key: '21:9', name: 'Cinema', sub: '', w: 18, h: 8 },
  { key: '2:3', name: 'Portrait', sub: '', w: 10, h: 15 },
];

const INVALID_TITLE_RE = /[\\/:*?"<>|]/g;

const state = {
  project: createEmptyProject(),
  selectedClipId: null,
  selectedMediaIds: new Set(),
  clipboardClip: null,
  activeLeftTab: 'media',
  activeRightTab: null,
  leftDrawerCollapsed: false,
  contentFilter: 'all',
  contentSearch: '',
  effectSearch: '',
  effectCategory: 'all',
  filterSearch: '',
  transitionSearch: '',
  currentTime: 0,
  isPlaying: false,
  loopPlayback: false,
  previewMuted: false,
  snapEnabled: true,
  pxPerSec: 42,
  activeStream: null,
  captureRecorder: null,
  captureCancelled: false,
  timelineExpanded: false,
  workspaceMode: 'timeline',
  rootId:null, multi:new Set(), expanded:new Set(), key:null, camera:false, autoKey:false,
  draggingStageBox: false,
  stageVisualizerMode: 'none',
  rippleMode: false,
  rippleAllTracks: false,
  rippleTrim: false,
  rippleMarkers: false,
  scrubWhileDragging: true,
  fastWaveform: false,
  trackHeightPreset: 'normal',
};

const motionRecorder = new MotionRecorder();

const history = new HistoryManager();
const dom = {};
let stageRenderer;
let timeline;
let rafId = null;
let lastFrameTs = 0;
let saveTimer = null;

const $ = (id) => document.getElementById(id);

function showToast(message, type = 'info') {
  const stack = $('toast-stack');
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  stack.appendChild(el);
  setTimeout(() => el.remove(), 3400);
}

function scheduleSave() {
  $('save-status-text').textContent = 'Saving…';
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => {
    const ok = saveProject(state.project);
    $('save-status-text').textContent = ok ? 'Saved locally' : 'Storage full';
  }, 220);
}

function commitHistory() {
  if(motionRecorder.active)return;
  history.push(state.project);
  updateHistoryButtons();
}

function updateHistoryButtons() {
  dom.btnUndo.disabled = !history.canUndo();
  dom.btnRedo.disabled = !history.canRedo();
}

function addTimelineTrack(kind, beforeTrackId = null, { recordHistory = true, refresh = true } = {}) {
  const project = state.project;
  const order = project.trackOrder || (project.trackOrder = ['text', 'overlay', 'video', 'audio']);
  const tracks = project.tracks || (project.tracks = {});
  const count = order.filter((id) => id.startsWith(kind)).length + 1;
  let id;
  do {
    id = `${kind}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  } while (tracks[id]);

  if (recordHistory) commitHistory();
  tracks[id] = {
    id,
    label: `${kind[0].toUpperCase()}${kind.slice(1)} ${count}`,
    kind: kind === 'text' ? 'text' : kind === 'audio' ? 'audio' : 'video',
    muted: false,
    hidden: false,
    locked: false,
    blendMode: 'source-over',
  };
  if (beforeTrackId) {
    const insertAt = order.indexOf(beforeTrackId);
    order.splice(insertAt < 0 ? order.length : insertAt, 0, id);
  } else if (kind === 'audio') {
    order.push(id);
  } else {
    const firstAudio = order.findIndex((trackId) => trackId.startsWith('audio'));
    order.splice(firstAudio < 0 ? order.length : firstAudio, 0, id);
  }
  if (refresh) {
    renderAll();
    scheduleSave();
  }
  return id;
}

function applySnapshot(snap) {
  if (!snap) return;
  state.key=null;
  state.project.title = snap.title;
  state.project.aspectRatio = snap.aspectRatio;
  state.project.backgroundColor = snap.backgroundColor;
  motionRecorder.stop();
  state.project.trackOrder = snap.trackOrder || state.project.trackOrder;
  state.project.markers = snap.markers || [];
  state.project.tracks = snap.tracks;
  state.project.clips = snap.clips;
  if(state.rootId && !workspaceRoot()){state.rootId=null;state.workspaceMode='timeline';}
  if (!getSelectedClip()) {
    state.selectedClipId = workspaceRoot()?.id;state.camera=!!workspaceRoot()?.children;state.key=null;state.multi.clear();
  }
  syncHeaderFromProject();
  syncViewportAspectRatio();
  renderAll();
  scheduleSave();
}

function getSelectedClip() {
  return clipPath(state.selectedClipId).at(-1) || null;
}

function clipPath(id, clips = state.project.clips) {
  if (!id) return [];
  for (const clip of clips) {
    if (clip.id === id) return [clip];
    if (clip.children) {
      const nested = clipPath(id, clip.children);
      if (nested.length) return [clip, ...nested];
    }
  }
  return [];
}
function workspaceRoot() {
  return clipPath(state.rootId).at(-1);
}
function editList() {
  return (state.workspaceMode === 'keyframes' && workspaceRoot()?.children) || state.project.clips;
}
function ownerOf(clip) {
  return clipPath(clip.id).at(-2)?.children || state.project.clips;
}
function startOf(clip) {
  if (!clip) return 0;
  const path = clipPath(clip.id);
  return path.slice(0, -1).reduce((start, c) => start + c.start - (c.trimStart || 0), clip.start);
}
function keyTime(clip) {
  return (clip.motionOffset || 0) + Math.min(clip.duration, Math.max(0, state.currentTime - startOf(clip)));
}
function finishEdit(save = true) {
  const root = workspaceRoot();
  if (save && root) {
    for (const parent of clipPath(root.id).reverse()) {
      if (!parent.children?.length) continue;
      const end = Math.max(...parent.children.map((c) => c.start + c.duration));
      if (end > parent.sourceDuration) {
        parent.duration += end - parent.sourceDuration;
        parent.sourceDuration = end;
      }
    }
  }
  renderAll();
  if (save) scheduleSave();
}
function choose(clip, camera = false, extend = false, preserve = false) {
  if (motionRecorder.active && (clip.id !== motionRecorder.clipId || camera !== state.camera))
    motionRecorder.stop();
  if (extend) {
    if (state.selectedClipId && !state.multi.size) state.multi.add(state.selectedClipId);
    if (state.multi.has(clip.id)) state.multi.delete(clip.id);
    else state.multi.add(clip.id);
  } else if (!preserve || !state.multi.has(clip.id)) state.multi = new Set([clip.id]);
  state.selectedClipId = extend && !state.multi.has(clip.id) ? [...state.multi].at(-1) || null : clip.id;
  state.camera = camera;
  state.key = null;
}
function openWorkspace(clip) {
  if (!clip) return;
  setPlaying(false);
  state.rootId = clip.id;
  state.workspaceMode = 'keyframes';
  choose(clip, !!clip.children);
  if (!clip.children) state.expanded.add(clip.id + 'false');
  if (state.currentTime < startOf(clip) || state.currentTime >= startOf(clip) + clip.duration)
    seekTo(startOf(clip));
  $('timeline-dock').style.height = 'min(340px, 42vh)';
  syncViewportAspectRatio();
  finishEdit(false);
}
function joinSelection() {
  const root = workspaceRoot(),
    list = editList();
  const clips = list.filter((c) => state.multi.has(c.id));
  if (clips.length < 2) return;
  commitHistory();
  if (list === state.project.clips) {
    choose(makeCompound(state.project, clips, uid));
  } else {
    const start = Math.min(...clips.map((c) => c.start));
    const duration = Math.max(...clips.map((c) => c.start + c.duration)) - start;
    const compound = {
      id: uid('clip'),
      mediaType: 'compound',
      label: 'Compound clip',
      track: clips[0].track,
      start,
      duration,
      sourceDuration: duration,
      children: clips.map((c) => ({ ...c, start: c.start - start })),
    };
    root.children = [compound, ...list.filter((c) => !clips.includes(c))];
    choose(compound);
  }
  finishEdit();
}
function unjoin(clip) {
  if (!clip.children) return;
  motionRecorder.stop();
  commitHistory();
  const parent = clipPath(clip.id).at(-2);
  let children;
  if (parent) {
    const local = { tracks: {}, trackOrder: [], clips: [clip] };
    children = restoreChildren(local, clip).reverse();
    parent.children.splice(parent.children.indexOf(clip), 1, ...children);
    state.rootId = parent.id;
  } else {
    children = restoreChildren(state.project, clip);
    state.workspaceMode = 'timeline';
    state.rootId = null;
  }
  state.selectedClipId = children[0]?.id;
  state.key = null;
  state.camera = false;
  state.multi = new Set(children.map((c) => c.id));
  finishEdit();
}
function writeProperty(clip, prop, value) {
  const time = keyTime(clip);
  if (['scale', 'zoom'].includes(prop)) value = Math.max(0.01, value);
  if (prop === 'focus') value = Math.max(0,value);
  if (prop === 'opacity') value = Math.min(1, Math.max(0, value));
  if (motionRecorder.paused && motionRecorder.clipId === clip.id) {
    for (const p of takeProperties()) setKey(clip, p, time, valueAt(clip, p, time));
    setKey(clip, prop, time, value);
  } else if (state.autoKey || clip.keyframes?.[prop]?.length) setKey(clip, prop, time, value);
  else clip[prop] = prop === 'scale' ? value * 100 : value;
}
function takeProperties() {
  return state.camera ? cameraProps : Object.keys(motionProperties).filter((p) => !cameraProps.includes(p));
}
function recorderAction(action) {
  const clip = getSelectedClip();
  if (!clip) return;
  if (action === 'resume' || action === 'pause') {
    setPlaying(action === 'resume');
    return;
  }
  setPlaying(false);
  if (action === 'start') {
    commitHistory();
    if (state.currentTime < startOf(clip) || state.currentTime >= startOf(clip) + clip.duration)
      seekTo(startOf(clip));
    motionRecorder.start(clip);
    for (const prop of takeProperties())
      setKey(clip, prop, keyTime(clip), valueAt(clip, prop, keyTime(clip)));
  } else if (action === 'cancel') motionRecorder.cancel(clip);
  else motionRecorder.stop();
  finishEdit();
}
function selectedClips() {
  const clip = getSelectedClip();
  if (!clip) return [];
  return ownerOf(clip).filter((c) => c === clip || state.multi.has(c.id));
}
function clipClipboard(action) {
  const clips = selectedClips();
  if (action !== 'paste') {
    if (!clips.length) return;
    state.clipboardClip = structuredClone(clips);
    if (action === 'cut') deleteSelectedClip();
    return;
  }
  if (!state.clipboardClip?.length) return;
  commitHistory();
  const root = workspaceRoot(),
    list = editList();
  const start = state.currentTime - (list === root?.children ? startOf(root) - (root.trimStart || 0) : 0);
  const first = Math.min(...state.clipboardClip.map((c) => c.start));
  const copies = state.clipboardClip.map((c) => ({
    ...copyClip(c, uid),
    start: Math.max(0, start) + c.start - first,
  }));
  for (const c of copies) {
    if (list === state.project.clips && !state.project.trackOrder.includes(c.track)) c.track = 'video';
    list.push(c);
  }
  if (root && !root.children) openWorkspace(copies[0]);
  else choose(copies[0]);
  state.multi = new Set(copies.map((c) => c.id));
  finishEdit();
}

function getContentDuration() {
  return timeline.getProjectContentEnd(state.project);
}

function updateTimecode() {
  const total = getContentDuration();
  dom.timecodeDisplay.innerHTML = `${formatTimecode(state.currentTime)} <span class="timecode-sep">/</span> ${formatTimecode(total)}`;
}

function syncHeaderFromProject() {
  dom.titleInput.value = state.project.title;
  $('bg-swatch-dot').style.background = state.project.backgroundColor || '#000000';
}

function syncViewportAspectRatio() {
  const cfg = ASPECT_RATIOS[state.project.aspectRatio] || ASPECT_RATIOS['16:9'];
  let resized = false;
  if (dom.stageCanvas.width !== cfg.width || dom.stageCanvas.height !== cfg.height) {
    dom.stageCanvas.width = cfg.width;
    dom.stageCanvas.height = cfg.height;
    resized = true;
  }
  dom.stageViewport.style.aspectRatio = `${cfg.width} / ${cfg.height}`;
  const frame = $('stage-canvas-frame');
  const maxW = Math.max(220, frame.clientWidth - 20);
  const maxH = Math.max(150, frame.clientHeight - 12);
  const ratio = cfg.width / cfg.height;
  let w = maxW;
  let h = w / ratio;
  if (h > maxH) {
    h = maxH;
    w = h * ratio;
  }
  dom.stageViewport.style.width = `${Math.floor(w)}px`;
  dom.stageViewport.style.height = `${Math.floor(h)}px`;
  if (resized && stageRenderer) renderStageAndTime();
}

function syncFullscreenStageLayout() {
  const frame = $('stage-canvas-frame');
  const controls = $('stage-fullscreen-controls');
  const isFullscreen = document.fullscreenElement === frame;
  controls.hidden = !isFullscreen;
  $('btn-fullscreen-stage').hidden = isFullscreen;
  if (!isFullscreen) {
    syncViewportAspectRatio();
    return;
  }

  const ratio = dom.stageCanvas.width / dom.stageCanvas.height;
  const maxWidth = Math.max(220, window.innerWidth - 32);
  const maxHeight = Math.max(150, window.innerHeight - 100);
  const width = Math.min(maxWidth, maxHeight * ratio);
  dom.stageViewport.style.width = `${Math.floor(width)}px`;
  dom.stageViewport.style.height = `${Math.floor(width / ratio)}px`;
}

function updateTimelineActionButtons() {
  const clip = getSelectedClip();
  dom.btnDuplicate.disabled = !clip;
  dom.btnDeleteClip.disabled = !clip;
  $('btn-center-selected').disabled = !clip || clip.track.startsWith('audio');
  const root = workspaceRoot();
  const list = editList();
  const t = state.currentTime - (list === root?.children ? startOf(root) - (root.trimStart || 0) : 0);
  const hasAnyAtPlayhead = list.some((c) => t > c.start + 0.05 && t < c.start + c.duration - 0.05);
  const canSplit = clip
    ? (state.currentTime > startOf(clip) + 0.05 && state.currentTime < startOf(clip) + clip.duration - 0.05)
    : hasAnyAtPlayhead;
  dom.btnSplit.disabled = !canSplit;
}

function centerSelectedClip() {
  const clip = getSelectedClip();
  if (!clip) return;
  commitHistory();
  const properties = state.camera ? ['cameraX', 'cameraY'] : ['x', 'y'];
  for (const prop of properties) {
    clip[prop] = 0;
    if (clip.keyframes?.[prop]) delete clip.keyframes[prop];
  }
  renderAll();
  scheduleSave();
  showToast('Selected element centered', 'success');
}

function computeStageBoxMetrics(clip, useCamera = false) {
  const props = useCamera ? ['cameraX', 'cameraY', 'zoom', 'roll'] : ['x', 'y', 'scale', 'rotation'];
  const [x, y, scale, rotation] = props.map((p) => valueAt(clip, p, keyTime(clip)));
  const matrix = new DOMMatrix();
  for (const parent of clipPath(clip.id).slice(0, -1)) {
    const t = keyTime(parent);
    for (const [px, py, z, r] of [
      ['x', 'y', 'scale', 'rotation'],
      ['cameraX', 'cameraY', 'zoom', 'roll'],
    ]) {
      matrix.translateSelf(50 + valueAt(parent, px, t), 50 + valueAt(parent, py, t));
      matrix.scaleSelf(1, dom.stageCanvas.width / dom.stageCanvas.height);
      matrix.rotateSelf(valueAt(parent, r, t));
      matrix.scaleSelf(1, dom.stageCanvas.height / dom.stageCanvas.width);
      matrix.scaleSelf(valueAt(parent, z, t));
      matrix.translateSelf(-50, -50);
    }
  }
  const center = matrix.transformPoint(new DOMPoint(50 + x, 50 + y));
  const cx = useCamera ? 50 : center.x;
  const cy = useCamera ? 50 : center.y;
  const isText = Boolean(clip.text || clip.track?.startsWith('text'));
  let wPct;
  let hPct;
  let alignOffsetX = 0;
  if (useCamera) {
    wPct = 94;
    hPct = 94;
  } else if (isText && stageRenderer) {
    const measured = stageRenderer.measureTextBoxPct(clip, scale);
    wPct = measured.wPct;
    hPct = measured.hPct;
    const align = clip.text?.align || 'center';
    if (align === 'left') alignOffsetX = wPct / 2;
    else if (align === 'right') alignOffsetX = -wPct / 2;
  } else {
    wPct = Math.max(12, scale * 72);
    hPct = Math.max(12, scale * 72);
  }
  return { props, x, y, scale, rotation, matrix, cx, cy, wPct, hPct, alignOffsetX };
}

function openInlineTextEditor(clip, metrics) {
  const layer = $('stage-overlay-layer');
  if (!layer || !clip) return;
  layer.querySelector('.stage-inline-editor')?.remove();
  if (!clip.text) clip.text = { content: clip.label || 'Text', fontSize: 48, color: '#ffffff' };

  const editor = document.createElement('textarea');
  editor.className = 'stage-inline-editor';
  editor.value = clip.text.content ?? '';
  const wPct = Math.max(24, metrics.wPct + 6);
  const hPct = Math.max(14, metrics.hPct + 6);
  editor.style.width = `${wPct}%`;
  editor.style.minHeight = `${hPct}%`;
  editor.style.left = `${metrics.cx + metrics.alignOffsetX - wPct / 2}%`;
  editor.style.top = `${metrics.cy - hPct / 2}%`;
  editor.style.transform = `rotate(${metrics.rotation}deg)`;
  editor.style.textAlign = clip.text.align || 'center';
  const rect = dom.stageViewport.getBoundingClientRect();
  const pxScale = (rect.width || 640) / 1280;
  editor.style.fontSize = `${Math.max(12, Math.round((clip.text.fontSize || 48) * pxScale * metrics.scale))}px`;

  commitHistory();
  let closed = false;
  const closeEditor = () => {
    if (closed) return;
    closed = true;
    editor.remove();
    renderAll();
    scheduleSave();
  };

  editor.addEventListener('pointerdown', (ev) => ev.stopPropagation());
  editor.addEventListener('input', () => {
    clip.text.content = editor.value;
    clip.label = (editor.value.split('\n')[0] || 'Text').slice(0, 32);
    const sideArea = $('prop-text-content');
    if (sideArea && sideArea.value !== editor.value) sideArea.value = editor.value;
    stageRenderer.render(state.currentTime, state.isPlaying, state.previewMuted);
    timeline.render();
  });
  editor.addEventListener('keydown', (ev) => {
    ev.stopPropagation();
    if (ev.key === 'Escape' || ((ev.ctrlKey || ev.metaKey) && ev.key === 'Enter')) {
      ev.preventDefault();
      closeEditor();
    }
  });
  editor.addEventListener('blur', closeEditor);

  layer.appendChild(editor);
  editor.focus();
  editor.select();
}

function renderStageOverlayBox() {
  const layer = $('stage-overlay-layer');
  const clip = getSelectedClip();
  if (!clip || clip.track.startsWith('audio') || state.currentTime < startOf(clip) || state.currentTime > startOf(clip) + clip.duration) {
    if (!state.draggingStageBox) layer.innerHTML = '';
    return;
  }

  const m = computeStageBoxMetrics(clip, state.camera);
  const applyBoxStyle = (boxEl) => {
    boxEl.style.width = `${m.wPct}%`;
    boxEl.style.height = `${m.hPct}%`;
    boxEl.style.left = `${m.cx + m.alignOffsetX - m.wPct / 2}%`;
    boxEl.style.top = `${m.cy - m.hPct / 2}%`;
    boxEl.style.transform = `rotate(${m.rotation}deg)`;
  };

  if (state.draggingStageBox) {
    const existing = layer.querySelector('.stage-select-box');
    if (existing) applyBoxStyle(existing);
    return;
  }

  if (layer.querySelector('.stage-inline-editor')) return;
  layer.innerHTML = '';

  const box = document.createElement('div');
  box.className = 'stage-select-box';
  applyBoxStyle(box);
  box.innerHTML = `
    <span class="stage-handle rotate" title="Rotate"></span><span class="stage-handle tl"></span>
    <span class="stage-handle tr"></span>
    <span class="stage-handle bl"></span>
    <span class="stage-handle br"></span>
  `;

  if (clip.text || clip.track.startsWith('text')) {
    box.title = 'Drag freely (even outside frame) • Double-click to edit lines';
    box.addEventListener('dblclick', (ev) => {
      ev.preventDefault();
      ev.stopPropagation();
      openInlineTextEditor(clip, computeStageBoxMetrics(clip, false));
    });
  }

  box.addEventListener('pointerdown', (ev) => {
    if (ev.detail >= 2 && (clip.text || clip.track.startsWith('text')) && !ev.target.closest('.stage-handle')) {
      ev.preventDefault();
      ev.stopPropagation();
      openInlineTextEditor(clip, computeStageBoxMetrics(clip, false));
      return;
    }
    ev.preventDefault();
    ev.stopPropagation();
    state.draggingStageBox = true;
    const rect = dom.stageViewport.getBoundingClientRect();
    const startX = ev.clientX;
    const startY = ev.clientY;
    const handle = ev.target.closest('.stage-handle');
    const centerX = rect.left + (m.cx * rect.width) / 100;
    const centerY = rect.top + (m.cy * rect.height) / 100;
    const dist = Math.max(1, Math.hypot(startX - centerX, startY - centerY));
    let moved = false;
    const onMove = (mEv) => {
      if (!moved && Math.hypot(mEv.clientX - startX, mEv.clientY - startY) < 2) return;
      if (!moved) {
        commitHistory();
        moved = true;
      }
      if (handle?.classList.contains('rotate')) {
        writeProperty(
          clip,
          m.props[3],
          m.rotation +
            ((Math.atan2(mEv.clientY - centerY, mEv.clientX - centerX) -
              Math.atan2(startY - centerY, startX - centerX)) *
              180) /
              Math.PI,
        );
      } else if (handle) {
        writeProperty(
          clip,
          m.props[2],
          (m.scale * Math.hypot(mEv.clientX - centerX, mEv.clientY - centerY)) / dist,
        );
      } else {
        const stageX = m.cx + ((mEv.clientX - startX) / rect.width) * 100;
        const stageY = m.cy + ((mEv.clientY - startY) / rect.height) * 100;
        const inverse = m.matrix.inverse();
        const localStart = inverse.transformPoint(new DOMPoint(m.cx, m.cy));
        const localPosition = inverse.transformPoint(new DOMPoint(stageX, stageY));
        writeProperty(clip, m.props[0], m.x + localPosition.x - localStart.x);
        writeProperty(clip, m.props[1], m.y + localPosition.y - localStart.y);
      }
      renderStageAndTime();
    };
    const onUp = () => {
      state.draggingStageBox = false;
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
      if (moved) finishEdit();
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });

  layer.appendChild(box);
}

function renderStageAndTime({ autoScroll = state.isPlaying } = {}) {
  const root = workspaceRoot();
  const time =
    root && !state.isPlaying && state.currentTime === startOf(root) + root.duration
      ? state.currentTime - 0.00001
      : state.currentTime;
  stageRenderer.render(time, state.isPlaying, state.previewMuted);
  if (state.workspaceMode === 'keyframes')
    updateMotionClock($('motion-workspace'), state.currentTime - startOf(workspaceRoot()), state.pxPerSec, autoScroll);
  timeline.renderPlayhead(state.currentTime, { autoScroll });
  updateTimecode();
  const fullscreenTime = $('fullscreen-timecode');
  if (fullscreenTime) {
    fullscreenTime.textContent = `${formatTimecode(state.currentTime)} / ${formatTimecode(getContentDuration())}`;
    $('fullscreen-play-toggle').textContent = state.isPlaying ? 'Pause' : 'Play';
    $('fullscreen-play-toggle').setAttribute('aria-label', state.isPlaying ? 'Pause preview' : 'Play preview');
    const scrubber = $('fullscreen-scrubber');
    scrubber.max = String(Math.max(0.01, getContentDuration()));
    scrubber.value = String(Math.min(state.currentTime, getContentDuration()));
  }
  updateTimelineActionButtons();
  renderStageOverlayBox();
}

function setPlaying(nextPlaying) {
  if (state.isPlaying === nextPlaying) return;
  state.isPlaying = nextPlaying;
  if (motionRecorder.active) {
    if (nextPlaying) motionRecorder.resume();
    else motionRecorder.pause();
    renderMotionPanel();
  }
  dom.iconPlay.hidden = nextPlaying;
  dom.iconPause.hidden = !nextPlaying;
  dom.btnPlayPause.setAttribute('aria-label', nextPlaying ? 'Pause' : 'Play');

  if (nextPlaying) {
    stageRenderer.clearForceMuted?.();
    const root = state.workspaceMode !== 'timeline' ? workspaceRoot() : null;
    const boundStart = root ? startOf(root) : 0;
    const boundEnd = root ? boundStart + root.duration : getContentDuration();
    if (boundEnd > boundStart && (state.currentTime >= boundEnd - 0.03 || state.currentTime < boundStart - 0.01)) {
      state.currentTime = boundStart;
    }
    const take = getSelectedClip();
    if (motionRecorder.active && take && state.currentTime >= startOf(take) + take.duration - 0.001)
      state.currentTime = startOf(take);
    stageRenderer.syncMediaElements(state.project, state.currentTime, true, state.previewMuted);
    lastFrameTs = performance.now();
    const loop = (ts) => {
      if (!state.isPlaying) return;
      const dt = Math.min(0.1, (ts - lastFrameTs) / 1000);
      lastFrameTs = ts;
      state.currentTime = stageRenderer.advancePlaybackTime(state.project, state.currentTime, dt);
      const activeRoot = state.workspaceMode !== 'timeline' ? workspaceRoot() : null;
      const target = getSelectedClip();
      const loopStart = activeRoot ? startOf(activeRoot) : 0;
      const end = activeRoot
        ? loopStart + activeRoot.duration
        : (motionRecorder.active && target
          ? Math.max(getContentDuration(), startOf(target) + target.duration)
          : getContentDuration());
      if (end > loopStart && state.currentTime >= end) {
        if (state.loopPlayback && !motionRecorder.active) state.currentTime = loopStart;
        else {
          state.currentTime = end;
          setPlaying(false);
          renderStageAndTime();
          return;
        }
      }
      renderStageAndTime();
      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);
  } else {
    cancelAnimationFrame(rafId);
    renderStageAndTime();
    renderMotionPanel();
  }
}

function seekTo(time, { autoScroll = false } = {}) {
  state.currentTime = Math.max(0, Math.min(getContentDuration(), time));
  renderStageAndTime({ autoScroll });
}

function findNextEndOnTrack(track) {
  let end = 0;
  for (const c of state.project.clips) {
    if (c.track === track) end = Math.max(end, c.start + c.duration);
  }
  return end;
}

function createClipFromAsset(asset, preferredTrack = null, startTime = null) {
  const track = preferredTrack || (asset.type === 'audio' ? 'audio' : 'video');
  const start = startTime !== null ? startTime : findNextEndOnTrack(track);
  const duration = asset.type === 'image' ? 5 : Math.max(0.5, asset.duration || 5);
  return {
    id: uid('clip'),
    assetId: asset.id,
    label: asset.name,
    mediaType: asset.type,
    track,
    start,
    duration,
    sourceDuration: asset.duration || duration,
    trimStart: 0,
    x: 0,
    y: 0,
    scale: 100,
    rotation: 0,
    opacity: 1,
    exposure: 100,
    contrast: 100,
    saturation: 100,
    temperature: 0,
    blur: 0,
    blendMode: 'source-over',
    filterPreset: 'none',
    effectPreset: 'none',
    volume: 1,
    muted: false,
    speed: 1,
    fadeIn: 0,
    fadeOut: 0,
    transitionIn: { type: 'none', duration: 0.6 },
  };
}

function insertClip(clip) {
  const root=workspaceRoot();
  if(root?.children){
    clip.start=Math.max(0,state.currentTime-startOf(root)+(root.trimStart||0));
    clip.sourceTrack=clip.track;
    clip.sourceTrackMeta=structuredClone(state.project.tracks[clip.track] || {});
    root.children.unshift(clip);
  }else state.project.clips.push(clip);
  if(root && !root.children)openWorkspace(clip);else choose(clip);
}

function addAssetToTimeline(asset, preferredTrack = null, startTime = null, recordHistory = true) {
  if (recordHistory) commitHistory();
  const clip = createClipFromAsset(asset, preferredTrack, startTime);
  insertClip(clip);
  if (!state.activeRightTab) state.activeRightTab = clip.track === 'audio' ? 'audio' : 'colors';
  finishEdit();
  showToast(`Added "${asset.name}" to timeline`, 'success');
}

function applyClipSpeed(clip, nextSpeed, baseSourceSpan = null) {
  const oldSpeed = Math.max(0.1, clip.speed ?? 1);
  const clampedSpeed = Math.max(0.25, Math.min(4, Number(nextSpeed) || 1));
  const oldDuration = Math.max(0.2, clip.duration || 0.2);
  const sourceSpan = Math.max(0.1, baseSourceSpan ?? (oldDuration * oldSpeed));
  const newDuration = Math.max(0.2, +(sourceSpan / clampedSpeed).toFixed(3));
  const ratio = newDuration / oldDuration;
  const offset = clip.motionOffset || 0;

  if (clip.keyframes) {
    for (const keys of Object.values(clip.keyframes)) {
      for (const k of keys) {
        if (k.time >= offset) {
          k.time = +(offset + (k.time - offset) * ratio).toFixed(3);
        }
      }
    }
  }

  clip.speed = clampedSpeed;
  clip.duration = newDuration;
  if ((clip.fadeIn || 0) + (clip.fadeOut || 0) > newDuration) {
    clip.fadeIn = Math.min(clip.fadeIn || 0, +(newDuration * 0.5).toFixed(2));
    clip.fadeOut = Math.min(clip.fadeOut || 0, +(newDuration - (clip.fadeIn || 0)).toFixed(2));
  }

  const list = ownerOf(clip);
  const following = list
    .filter((c) => c !== clip && c.track === clip.track && c.start >= clip.start + oldDuration - 0.05)
    .sort((a, b) => a.start - b.start);
  const delta = newDuration - oldDuration;
  if (state.rippleMode) {
    for (const peer of following) peer.start = Math.max(0, +(peer.start + delta).toFixed(3));
  } else if (delta > 0 && following.length) {
    const overlap = (clip.start + newDuration) - following[0].start;
    if (overlap > 0.001) {
      for (const peer of following) peer.start = +(peer.start + overlap).toFixed(3);
    }
  }

  const clipAbsStart = startOf(clip);
  if (state.currentTime > clipAbsStart && state.currentTime <= clipAbsStart + oldDuration) {
    state.currentTime = Math.min(state.currentTime, clipAbsStart + newDuration - 0.001);
  }
}

function addTextClip(preset, { track = 'text', start = state.currentTime, x = 0, y = null } = {}) {
  commitHistory();
  const clip = {
    id: uid('text'),
    label: preset.label,
    mediaType: 'text',
    track,
    start: Math.max(0, start),
    duration: 4.5,
    x,
    y: y !== null ? y : (preset.y ?? 0),
    scale: 100,
    rotation: 0,
    opacity: 1,
    fadeIn: 0.25,
    fadeOut: 0.25,
    animIn: preset.animIn || 'none',
    animLoop: preset.animLoop || 'none',
    animOut: preset.animOut || 'none',
    animInDur: 0.6,
    animOutDur: 0.6,
    transitionIn: { type: 'none', duration: 0.5 },
    text: {
      content: preset.content,
      secondaryText: preset.secondaryText || '',
      stylePreset: preset.stylePreset || preset.id || 'plain',
      fontFamily: preset.fontFamily || (preset.id === 'typewriter' ? '"Courier New", monospace' : '"Segoe UI Variable", "Segoe UI", sans-serif'),
      fontSize: preset.fontSize || 48,
      lineHeight: 1.24,
      fontWeight: '700',
      italic: false,
      align: 'center',
      color: preset.color || '#ffffff',
      bgEnabled: Boolean(preset.bgEnabled),
      bgColor: preset.bgColor || '#14141d',
      outlineWidth: preset.outlineWidth || 0,
      outlineColor: preset.outlineColor || '#090911',
      shadowBlur: preset.shadowBlur || 0,
      animation: preset.animation || 'fade',
    },
  };
  insertClip(clip);
  state.activeRightTab = 'text';
  finishEdit();
}

function onAssetLateHydrated(asset) {
  if (!asset) return;
  let updatedClips = false;
  const updateClipMeta = (clips) => {
    for (const c of clips) {
      if (c.assetId === asset.id) {
        if ((c.sourceDuration || 0) <= 5.01 && asset.duration > 5.01) {
          c.sourceDuration = asset.duration;
          if (Math.abs(c.duration - 5) < 0.05 && (c.trimStart || 0) === 0 && (c.speed ?? 1) === 1) {
            c.duration = asset.duration;
          }
          updatedClips = true;
        }
      }
      if (c.children) updateClipMeta(c.children);
    }
  };
  updateClipMeta(state.project?.clips || []);
  if (state.activeLeftTab === 'media' && dom.drawerBody) renderLeftDrawer();
  if (updatedClips && timeline) timeline.render();
  if (stageRenderer && timeline) renderStageAndTime();
  scheduleSave();
}

async function handleFilesImported(fileList) {
  const files = Array.from(fileList || []);
  if (!files.length) return;
  const relinkTarget = state.relinkAssetId
    ? state.project.mediaLibrary.find((a) => a.id === state.relinkAssetId)
    : null;
  state.relinkAssetId = null;

  for (const file of files) {
    try {
      const asset = await importLocalFile(file, onAssetLateHydrated);
      if (relinkTarget && files.length === 1) {
        Object.assign(relinkTarget, {
          ...asset,
          id: relinkTarget.id,
          missingBlob: false,
        });
        showToast(`Relinked "${file.name}"`, 'success');
      } else {
        state.project.mediaLibrary.push(asset);
      }
    } catch (err) {
      showToast(`Failed to import ${file.name}: ${err.message}`, 'error');
    }
  }
  renderLeftDrawer();
  timeline.render();
  renderStageAndTime();
  scheduleSave();
  if (!relinkTarget) showToast(`Imported ${files.length} file(s)`, 'success');
}

async function applyStarterTemplate(tpl) {
  commitHistory();
  state.project.aspectRatio = tpl.ratio;
  state.rootId=null;state.key=null;state.multi.clear();motionRecorder.stop();state.workspaceMode='timeline';
  state.project.clips = [];
  state.project.title = tpl.name;
  syncHeaderFromProject();
  syncViewportAspectRatio();

  const visualPreset = tpl.id === 'highlight' ? 'sunset' : tpl.id === 'cyber' ? 'cyber' : 'studio';
  const audioPreset = tpl.id === 'highlight' ? 'ambient' : 'pulse';
  const [visualAsset, audioAsset] = await Promise.all([
    generateSampleVisualClip(visualPreset),
    generateSynthAudioAsset(audioPreset),
  ]);
  state.project.mediaLibrary.push(visualAsset, audioAsset);

  const vClip = createClipFromAsset(visualAsset, 'video', 0);
  vClip.duration = 6;
  const aClip = createClipFromAsset(audioAsset, 'audio', 0);
  aClip.duration = Math.min(6, audioAsset.duration);
  state.project.clips.push(vClip, aClip);

  const tClip = {
    id: uid('text'),
    label: tpl.name,
    mediaType: 'text',
    track: 'text',
    start: 0.4,
    duration: 4.8,
    x: 0,
    y: -14,
    rotation: 0,
    opacity: 1,
    fadeIn: 0.3,
    fadeOut: 0.4,
    transitionIn: { type: 'none', duration: 0.5 },
    text: {
      content: tpl.name,
      fontFamily: '"Segoe UI Variable", "Segoe UI", sans-serif',
      fontSize: 54,
      fontWeight: '700',
      align: 'center',
      color: '#ffffff',
      bgEnabled: false,
      bgColor: '#14141d',
      outlineWidth: 0,
      outlineColor: '#090911',
      shadowBlur: 12,
      animation: 'slideUp',
    },
  };
  state.project.clips.push(tClip);
  choose(tClip);
  state.currentTime = 1.2;
  state.activeRightTab = 'text';
  renderAll();
  scheduleSave();
}

function splitSelectedClip() {
  let targets = selectedClips().filter(
    (c) => state.currentTime > startOf(c) + 0.05 && state.currentTime < startOf(c) + c.duration - 0.05,
  );
  if (!targets.length && !selectedClips().length) {
    const root = workspaceRoot();
    const list = editList();
    const t = state.currentTime - (list === root?.children ? startOf(root) - (root.trimStart || 0) : 0);
    targets = list.filter((c) => t > c.start + 0.05 && t < c.start + c.duration - 0.05);
  }
  if (!targets.length) return;
  commitHistory();
  for (const clip of targets) {
    const left = state.currentTime - startOf(clip),
      copy = copyClip(clip, uid);
    copy.start += left;
    copy.duration -= left;
    copy.trimStart = (clip.trimStart || 0) + left * (clip.speed || 1);
    copy.motionOffset = (clip.motionOffset || 0) + left;
    copy.transitionIn = { type: 'none', duration: 0.5 };
    copy.animIn = 'none';
    clip.transitionOut = null;
    clip.animOut = 'none';
    clip.duration = left;
    const list = ownerOf(clip);
    list.splice(list.indexOf(clip) + 1, 0, copy);
    if (clip === workspaceRoot()) openWorkspace(copy);
    else choose(copy);
  }
  finishEdit();
}
function duplicateSelectedClip() {
  const clips = selectedClips();
  if (!clips.length) return;
  commitHistory();
  const delta = Math.max(...clips.map((c) => c.start + c.duration)) - Math.min(...clips.map((c) => c.start));
  const copies = clips.map((c) => {
    const copy = copyClip(c, uid);
    copy.start += delta;
    ownerOf(c).push(copy);
    return copy;
  });
  if (clips.includes(workspaceRoot())) openWorkspace(copies[0]);
  else choose(copies[0]);
  state.multi = new Set(copies.map((c) => c.id));
  finishEdit();
}
function deleteSelectedClip(forceRipple = false) {
  const clips = selectedClips();
  if (!clips.length) return;
  commitHistory();
  for (const c of clips.sort((a, b) => b.start - a.start)) {
    const list = ownerOf(c);
    list.splice(list.indexOf(c), 1);
    if (forceRipple || state.rippleMode) {
      for (const peer of list)
        if ((state.rippleAllTracks || peer.track === c.track) && peer.start >= c.start + c.duration - 0.05)
          peer.start -= c.duration;
      if (state.rippleMarkers && list === state.project.clips)
        for (const m of state.project.markers || []) if (m.time >= c.start + c.duration) m.time -= c.duration;
    }
  }
  if (state.rootId && !workspaceRoot()) {
    state.workspaceMode = 'timeline';
    state.rootId = null;
  }
  state.selectedClipId = workspaceRoot()?.id;
  state.camera = !!workspaceRoot()?.children;
  state.multi.clear();
  state.key = null;
  finishEdit();
}

function splitAllTracksAtPlayhead() {
  const list = editList(),
    root = workspaceRoot();
  const t = state.currentTime - (list === root?.children ? startOf(root) - (root.trimStart || 0) : 0);
  const targets = list.filter((c) => t > c.start + 0.15 && t < c.start + c.duration - 0.15);
  if (!targets.length) {
    showToast('Move playhead inside clips to split all tracks', 'info');
    return;
  }
  commitHistory();
  targets.forEach((clip) => {
    const leftDur = t - clip.start;
    const rightDur = clip.duration - leftDur;
    const clone = copyClip(clip, uid);
    clone.motionOffset = (clip.motionOffset || 0) + leftDur;
    clone.start = t;
    clone.duration = rightDur;
    clone.trimStart = (clip.trimStart || 0) + leftDur * (clip.speed || 1);
    clone.transitionIn = { type: 'none', duration: 0.5 };
    clone.animIn = 'none';
    clip.transitionOut = null;
    clip.animOut = 'none';
    clip.duration = leftDur;
    list.splice(list.indexOf(clip) + 1, 0, clone);
  });
  renderAll();
  scheduleSave();
  showToast(`Split ${targets.length} clip(s) across tracks`, 'success');
}

function nudgeSelectedClip(deltaSec) {
  const clip = getSelectedClip();
  if (!clip) return;
  commitHistory();
  clip.start = Math.max(0, +(clip.start + deltaSec).toFixed(2));
  renderAll();
  scheduleSave();
}

function mergeSelectedWithNextClip() {
  const clip = getSelectedClip();
  if (!clip) return;
  const peers = ownerOf(clip)
    .filter((c) => c.track === clip.track && c.id !== clip.id && c.start >= clip.start + clip.duration - 0.5)
    .sort((a, b) => a.start - b.start);
  const nextClip = peers[0];
  if (!nextClip) { showToast('No adjacent next clip on this track to merge', 'info'); return; }
  commitHistory();
  clip.duration = Math.max(clip.duration, (nextClip.start + nextClip.duration) - clip.start);
  ownerOf(clip).splice(ownerOf(clip).indexOf(nextClip),1);
  renderAll();
  scheduleSave();
  showToast('Merged adjacent clips', 'success');
}

function freezeFrameSelectedClip() {
  const clip = getSelectedClip();
  if (!clip) return;
  commitHistory();
  const freeze = JSON.parse(JSON.stringify(clip));
  freeze.id = uid('freeze');
  freeze.label = `${clip.label || 'Frame'} (Freeze)`;
  freeze.start = clip.start + clip.duration;
  freeze.duration = 3.0;
  freeze.trimStart = (clip.trimStart || 0) + Math.max(0, state.currentTime - clip.start);
  freeze.effectPreset = 'frameFreeze';
  freeze.effectStack = ['frameFreeze'];
  ownerOf(clip).push(freeze);
  state.selectedClipId = freeze.id;
  renderAll();
  scheduleSave();
  showToast('Added 3.0s Freeze Frame clip', 'success');
}

function deleteTimelineGap(trackId, gapStart, gapDur) {
  commitHistory();
  for (const c of state.project.clips) {
    if ((state.rippleAllTracks || c.track === trackId) && c.start >= gapStart + gapDur - 0.05) {
      c.start = Math.max(0, c.start - gapDur);
    }
  }
  if (state.rippleMarkers && Array.isArray(state.project.markers)) {
    for (const m of state.project.markers) {
      if (m.time >= gapStart + gapDur - 0.05) m.time = Math.max(0, m.time - gapDur);
    }
  }
  renderAll();
  scheduleSave();
}

function addTimelineMarker(color = '#f7c948') {
  commitHistory();
  state.project.markers = state.project.markers || [];
  state.project.markers.push({
    id: uid('mk'),
    time: +state.currentTime.toFixed(2),
    color,
    label: `Marker ${state.project.markers.length + 1}`,
  });
  state.project.markers.sort((a, b) => a.time - b.time);
  renderAll();
  scheduleSave();
  showToast(`Added marker at ${state.currentTime.toFixed(1)}s`, 'info');
}

function jumpToMarker(dir = 1) {
  const markers = (state.project.markers || []).slice().sort((a, b) => a.time - b.time);
  if (!markers.length) { showToast('No markers in project yet', 'info'); return; }
  const t = state.currentTime;
  const target = dir > 0
    ? (markers.find((m) => m.time > t + 0.05) || markers[0])
    : ([...markers].reverse().find((m) => m.time < t - 0.05) || markers[markers.length - 1]);
  seekTo(target.time, { autoScroll: true });
}

function addElementClip(label, elementData, track = 'overlay', duration = 3.5) {
  commitHistory();
  const clip = {
    id: uid('el'),
    label,
    mediaType: 'image',
    track,
    start: state.currentTime,
    duration,
    x: 0,
    y: 0,
    scale: 100,
    rotation: 0,
    opacity: 1,
    blendMode: 'source-over',
    filterPreset: 'none',
    effectPreset: 'none',
    animIn: 'popIn',
    animLoop: 'none',
    animOut: 'fadeOut',
    animInDur: 0.45,
    animOutDur: 0.45,
    fadeIn: 0,
    fadeOut: 0,
    transitionIn: { type: 'none', duration: 0.5 },
    elementData,
  };
  insertClip(clip);
  state.activeRightTab = 'animations';
  finishEdit();
  showToast(`Inserted "${label}" at ${state.currentTime.toFixed(1)}s`, 'success');
}

function detachAudioFromSelectedClip() {
  const clip = getSelectedClip();
  if (!clip || clip.mediaType !== 'video' || clip.muted) return;
  commitHistory();
  const audioClip = {
    id: uid('audio'),
    assetId: clip.assetId,
    label: `${clip.label} (Audio)`,
    mediaType: 'audio',
    track: 'audio',
    start: clip.start,
    duration: clip.duration,
    sourceDuration: clip.sourceDuration,
    trimStart: clip.trimStart || 0,
    volume: clip.volume ?? 1,
    muted: false,
    speed: clip.speed ?? 1,
    fadeIn: clip.fadeIn || 0,
    fadeOut: clip.fadeOut || 0,
  };
  clip.muted = true;
  ownerOf(clip).push(audioClip);
  state.selectedClipId = audioClip.id;
  state.activeRightTab = 'audio';
  renderAll();
  scheduleSave();
}

function renderLeftDrawer() {
  const tab = state.activeLeftTab;
  const body = dom.drawerBody;
    const titles = {
    media: 'My media',
    record: 'Record & create',
    content: 'Content library',
    elements: 'Elements library',
    templates: 'Templates & Intros',
    text: 'Text & Typography',
    transitions: 'Transitions',
  };
  dom.drawerTitle.textContent = titles[tab] || 'My media';
  body.innerHTML = '';
  body.classList.remove('media-drop-active');
  body.ondragenter = null;
  body.ondragover = null;
  body.ondragleave = null;
  body.ondrop = null;

  if (tab === 'media') {
    const dropOverlay = document.createElement('div');
    dropOverlay.className = 'media-drop-overlay';
    dropOverlay.hidden = true;
    dropOverlay.innerHTML = '<strong>Release to drop</strong><span>Add files to your media library</span>';

    const isFileDrag = (event) => Array.from(event.dataTransfer?.types || []).includes('Files');
    body.ondragenter = (event) => {
      if (!isFileDrag(event)) return;
      event.preventDefault();
      body.classList.add('media-drop-active');
      dropOverlay.hidden = false;
    };
    body.ondragover = (event) => {
      if (!isFileDrag(event)) return;
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    };
    body.ondragleave = (event) => {
      if (!isFileDrag(event) || (event.relatedTarget && body.contains(event.relatedTarget))) return;
      body.classList.remove('media-drop-active');
      dropOverlay.hidden = true;
    };
    body.ondrop = (event) => {
      if (!isFileDrag(event)) return;
      event.preventDefault();
      body.classList.remove('media-drop-active');
      dropOverlay.hidden = true;
      handleFilesImported(event.dataTransfer.files);
    };

    const splitCta = document.createElement('div');
    splitCta.className = 'import-split-btn';
    splitCta.innerHTML = `
      <button type="button" class="import-split-main" id="btn-import-media">Import media</button>
      <button type="button" class="import-split-caret" id="btn-import-sample" title="Generate sample local clip">▾</button>
    `;
    splitCta.querySelector('#btn-import-media').addEventListener('click', () => dom.fileInput.click());
    splitCta.querySelector('#btn-import-sample').addEventListener('click', async () => {
      const asset = await generateSampleVisualClip('studio');
      state.project.mediaLibrary.push(asset);
      renderLeftDrawer();
      scheduleSave();
      showToast('Generated local visual media card', 'success');
    });

    const lib = state.project.mediaLibrary;
    const validIds = new Set(lib.map((a) => a.id));
    for (const sid of Array.from(state.selectedMediaIds)) {
      if (!validIds.has(sid)) state.selectedMediaIds.delete(sid);
    }

    const deleteMediaAssets = (idsToRemove) => {
      const idSet = new Set(idsToRemove);
      if (!idSet.size) return;
      const stripUsedClips = (clips) => {
        for (let i = clips.length - 1; i >= 0; i -= 1) {
          const c = clips[i];
          if (c.assetId && idSet.has(c.assetId)) {
            clips.splice(i, 1);
          } else if (Array.isArray(c.children)) {
            stripUsedClips(c.children);
          }
        }
      };
      const hadUsedClips = state.project.clips.some((c) => c.assetId && idSet.has(c.assetId));
      if (hadUsedClips) commitHistory();
      stripUsedClips(state.project.clips);
      if (state.selectedClipId && !clipPath(state.selectedClipId).length) {
        state.selectedClipId = null;
        state.multi.clear();
      }
      state.project.mediaLibrary = state.project.mediaLibrary.filter((a) => {
        if (!idSet.has(a.id)) return true;
        try { a.element?.pause?.(); a.element?.removeAttribute?.('src'); a.element?.remove?.(); } catch {}
        if (a.objectUrl) try { URL.revokeObjectURL(a.objectUrl); } catch {}
        deleteMediaBlob(a.id).catch(() => {});
        state.selectedMediaIds.delete(a.id);
        return false;
      });
      renderAll();
      scheduleSave();
      showToast(`Deleted ${idSet.size} media item${idSet.size > 1 ? 's' : ''}`, 'info');
    };

    const selectedCount = state.selectedMediaIds.size;
    const allSelected = lib.length > 0 && selectedCount === lib.length;
    const subBar = document.createElement('div');
    subBar.className = 'media-sub-bar';
    subBar.innerHTML = `
      <div class="media-sub-left">
        <input type="checkbox" id="chk-select-all-media" aria-label="Select all media" ${allSelected ? 'checked' : ''} ${lib.length === 0 ? 'disabled' : ''}>
        ${selectedCount > 0 ? `<button type="button" class="mini-pill-btn media-delete-selected-btn" id="btn-delete-selected-media" title="Delete selected media files">🗑 Delete (${selectedCount})</button>` : ''}
      </div>
      <div class="media-sub-right">
        <button type="button" class="icon-btn" id="btn-media-filter-cycle" title="Filter media type">☰</button>
        <button type="button" class="icon-btn" id="btn-media-add-demo" title="Quick add local demo clip">+</button>
      </div>
    `;
    const selectAllChk = subBar.querySelector('#chk-select-all-media');
    if (selectAllChk) {
      selectAllChk.indeterminate = selectedCount > 0 && selectedCount < lib.length;
      selectAllChk.addEventListener('change', () => {
        if (selectAllChk.checked) lib.forEach((a) => state.selectedMediaIds.add(a.id));
        else state.selectedMediaIds.clear();
        renderLeftDrawer();
      });
    }
    subBar.querySelector('#btn-delete-selected-media')?.addEventListener('click', () => {
      deleteMediaAssets(Array.from(state.selectedMediaIds));
    });
    subBar.querySelector('#btn-media-add-demo').addEventListener('click', async () => {
      const asset = await generateSampleVisualClip('sunset');
      state.project.mediaLibrary.push(asset);
      addAssetToTimeline(asset, 'video');
    });

    const grid = document.createElement('div');
    grid.className = 'media-grid';
    for (const asset of state.project.mediaLibrary) {
      const isSelected = state.selectedMediaIds.has(asset.id);
      const card = document.createElement('div');
      card.className = `media-card${isSelected ? ' selected' : ''}`;
      card.draggable = true;
      card.addEventListener('dragstart', (ev) => ev.dataTransfer.setData('text/ramu-asset-id', asset.id));

      const durText = asset.missingBlob ? 'Relink' : asset.type === 'image' ? '0:05' : formatTimecode(asset.duration || 5);
      card.innerHTML = `
        <div class="media-thumb">
          <img src="${asset.thumbnailUrl}" alt="${asset.name}">
          <input type="checkbox" class="media-card-check" aria-label="Select ${asset.name}" ${isSelected ? 'checked' : ''}>
          <span class="media-dur-pill">${durText}</span>
          <span class="media-check-dot">${asset.missingBlob ? '!' : '✓'}</span>
          <div class="media-hover-actions">
            <button type="button" class="media-del-hover" title="Delete media from project">✕</button>
            <button type="button" class="media-add-hover" title="${asset.missingBlob ? 'Relink local file' : 'Add to timeline'}">${asset.missingBlob ? '↻' : '+'}</button>
          </div>
        </div>
        <div class="media-filename" title="${asset.name}">${asset.name}</div>
      `;
      const cardCheck = card.querySelector('.media-card-check');
      cardCheck.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (cardCheck.checked) state.selectedMediaIds.add(asset.id);
        else state.selectedMediaIds.delete(asset.id);
        renderLeftDrawer();
      });
      card.querySelector('.media-del-hover').addEventListener('click', (ev) => {
        ev.stopPropagation();
        deleteMediaAssets([asset.id]);
      });
      if (asset.missingBlob) {
        card.title = 'Original file not cached — click to relink local file';
        card.addEventListener('click', () => {
          state.relinkAssetId = asset.id;
          dom.fileInput.click();
        });
      }
      card.querySelector('.media-add-hover').addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (asset.missingBlob) {
          state.relinkAssetId = asset.id;
          dom.fileInput.click();
        } else {
          addAssetToTimeline(asset);
        }
      });
      grid.appendChild(card);
    }

    if (state.project.mediaLibrary.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'content-group-box';
      empty.innerHTML = `
        <span class="prop-label">No local media imported</span>
        <span class="visual-tile-label">Click <strong>Import media</strong> above, drop files here, or click <strong>▾</strong> to generate a sample clip.</span>
      `;
      body.append(splitCta, subBar, empty, dropOverlay);
    } else {
      body.append(splitCta, subBar, grid, dropOverlay);
    }
    return;
  }

  if (tab === 'record') {
    const box = document.createElement('div');
    box.className = 'tile-grid-2';
    const items = [
      { id: 'screen', label: 'Screen and camera', icon: '🖥' },
      { id: 'camera', label: 'Camera', icon: '📷' },
      { id: 'screen', label: 'Screen', icon: '🖵' },
      { id: 'audio', label: 'Audio', icon: '🎙' },
    ];
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'visual-tile';
      btn.innerHTML = `<div class="visual-tile-box" style="font-size:22px;">${item.icon}</div><span class="visual-tile-label">${item.label}</span>`;
      btn.addEventListener('click', () => openRecorderModal(item.id, item.label));
      box.appendChild(btn);
    }
    body.append(box);
    return;
  }

  if (tab === 'content') {
    const search = document.createElement('div');
    search.className = 'search-box';
    search.innerHTML = `<span>🔍</span><input type="text" placeholder="Search" value="${state.contentSearch}">`;
    search.querySelector('input').addEventListener('input', (e) => {
      state.contentSearch = e.target.value;
    });

    const pills = document.createElement('div');
    pills.className = 'filter-pills';
    for (const [k, lbl] of [['all', 'All'], ['audio', 'Audio ▾'], ['visuals', 'Visuals ▾']]) {
      const p = document.createElement('button');
      p.type = 'button';
      p.className = `filter-pill${state.contentFilter === k ? ' active' : ''}`;
      p.textContent = lbl;
      p.addEventListener('click', () => { state.contentFilter = k; renderLeftDrawer(); });
      pills.appendChild(p);
    }

    const shapesGroup = document.createElement('div');
    shapesGroup.className = 'content-group-box';
    shapesGroup.innerHTML = `<div class="section-header-row"><span>Shapes &amp; Overlays</span><span>›</span></div>`;
    const shapesGrid = document.createElement('div');
    shapesGrid.className = 'tile-grid-2';
    for (const [shape, lbl] of [['rect', 'Frame box'], ['circle', 'Purple badge'], ['arrow', 'Pointer arrow']]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'visual-tile';
      btn.innerHTML = `<div class="visual-tile-box">${lbl}</div><span class="visual-tile-label">${lbl}</span>`;
      btn.addEventListener('click', async () => {
        const asset = await generateShapeStickerAsset(shape);
        state.project.mediaLibrary.push(asset);
        addAssetToTimeline(asset, 'overlay');
      });
      shapesGrid.appendChild(btn);
    }
    shapesGroup.appendChild(shapesGrid);

    const musicGroup = document.createElement('div');
    musicGroup.className = 'content-group-box';
    musicGroup.innerHTML = `<div class="section-header-row"><span>Music &amp; Sound effects</span><span>›</span></div>`;
    const musicGrid = document.createElement('div');
    musicGrid.className = 'tile-grid-2';
    for (const [kind, lbl] of [['ambient', 'Night drive'], ['pulse', 'Studio beat'], ['chime', 'Logo chime'], ['whoosh', 'Whoosh SFX']]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'visual-tile';
      btn.innerHTML = `<div class="visual-tile-box" style="background:#1c254f;">🎵 ${lbl}</div><span class="visual-tile-label">${lbl}</span>`;
      btn.addEventListener('click', async () => {
        const asset = await generateSynthAudioAsset(kind);
        state.project.mediaLibrary.push(asset);
        addAssetToTimeline(asset, 'audio');
      });
      musicGrid.appendChild(btn);
    }
    musicGroup.appendChild(musicGrid);

    const bgGroup = document.createElement('div');
    bgGroup.className = 'content-group-box';
    bgGroup.innerHTML = `<div class="section-header-row"><span>Backgrounds</span><span>›</span></div>`;
    const bgGrid = document.createElement('div');
    bgGrid.className = 'tile-grid-2';
    for (const [preset, lbl, col] of [['studio', 'Crimson glow', '#450426'], ['sunset', 'Violet aura', '#5000b0'], ['cyber', 'Emerald mist', '#02685c']]) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'visual-tile';
      btn.innerHTML = `<div class="visual-tile-box" style="background:${col};">${lbl}</div><span class="visual-tile-label">${lbl}</span>`;
      btn.addEventListener('click', async () => {
        const asset = await generateSampleVisualClip(preset);
        state.project.mediaLibrary.push(asset);
        addAssetToTimeline(asset, 'video');
      });
      bgGrid.appendChild(btn);
    }
    bgGroup.appendChild(bgGrid);

    body.append(search, pills);
    if (state.contentFilter === 'all' || state.contentFilter === 'visuals') body.append(shapesGroup, bgGroup);
    if (state.contentFilter === 'all' || state.contentFilter === 'audio') body.append(musicGroup);
    return;
  }

  if (tab === 'elements') {
    renderElementsDrawer({
      body,
      state,
      onInsertEmoji: (em) => addElementClip(`${em.char} Emoji`, { kind: 'emoji', char: em.char }, 'overlay', 3.5),
      onInsertCallout: (g) => addElementClip(g.label, { kind: 'callout', graphicId: g.id }, 'overlay', 4.0),
      onInsertViralHud: (hud) => {
        commitHistory();
        const clip = {
          id: uid('el'),
          label: hud.label,
          mediaType: 'image',
          track: 'overlay',
          start: state.currentTime,
          duration: hud.defaultDur || 4.0,
          x: 0,
          y: hud.defaultY ?? 0,
          scale: 100,
          rotation: 0,
          opacity: 1,
          blendMode: 'source-over',
          filterPreset: 'none',
          effectPreset: 'none',
          animIn: 'popIn',
          animLoop: 'none',
          animOut: 'fadeOut',
          animInDur: 0.35,
          animOutDur: 0.35,
          fadeIn: 0,
          fadeOut: 0,
          transitionIn: { type: 'none', duration: 0.5 },
          elementData: {
            kind: 'viralHud',
            hudId: hud.id,
            eras: hud.eras,
            text: hud.text,
            topLeft: hud.topLeft,
            topRight: hud.topRight,
            color: hud.color,
          },
        };
        insertClip(clip);
        state.activeRightTab = 'animations';
        finishEdit();
        showToast(`Inserted "${hud.label}" overlay at ${state.currentTime.toFixed(1)}s`, 'success');
      },
      onInsertSfx: async (sfx) => {
        const url = getSoundEffectWavUrl(sfx.id);
        const res = await fetch(url);
        const blob = await res.blob();
        const file = new File([blob], `${sfx.label}.wav`, { type: 'audio/wav' });
        const asset = await importLocalFile(file);
        state.project.mediaLibrary.push(asset);
        addAssetToTimeline(asset, 'audio', state.currentTime);
      },
      onInsertStarterIntro: (st) => {
        addTextClip({
          id: st.id,
          label: st.label,
          content: st.text,
          fontSize: 54,
          color: '#ffffff',
          animIn: st.animIn,
          animLoop: st.animLoop,
          animOut: st.animOut,
          stylePreset: st.id,
        });
      },
      onInsertRawrIntro: (tpl) => addElementClip(`${tpl.label} (.rawr)`, { kind: 'introRawr', templateId: tpl.id }, 'overlay', 2.8),
      onInsertTextTemplate: (tpl) => {
        addTextClip({
          id: tpl.id,
          label: tpl.label,
          content: tpl.text,
          fontSize: tpl.style === 'topBanner' ? 38 : 52,
          color: '#ffffff',
          bgEnabled: tpl.style !== 'plain',
          bgColor: tpl.style === 'topBanner' ? '#974cff' : '#14141d',
          y: tpl.style === 'lowerThird' ? 34 : tpl.style === 'topBanner' ? -36 : 0,
          stylePreset: tpl.style,
          animIn: 'popIn',
          animOut: 'fadeOut',
        });
      },
    });
    return;
  }

  if (tab === 'templates') {
    const viralBox = document.createElement('div');
    viralBox.className = 'content-group-box';
    viralBox.innerHTML = `
      <div class="section-header-row"><span>Viral CapCut / AE Edit Styles (1-Click Apply)</span></div>
      <div class="viral-opts-grid">
        <input type="text" class="select-field" id="viral-opt-title" placeholder="Title / Text (optional)" value="${state.viralTitleOpt || ''}">
        <input type="number" class="select-field" id="viral-opt-bpm" min="60" max="220" placeholder="BPM" value="${state.viralBpmOpt || 132}" title="Beat BPM for flash/velocity cuts">
      </div>
      <div class="tile-grid-1" id="viral-recipes-list" style="margin-top:8px;"></div>
    `;
    viralBox.querySelector('#viral-opt-title').addEventListener('input', (e) => { state.viralTitleOpt = e.target.value; });
    viralBox.querySelector('#viral-opt-bpm').addEventListener('input', (e) => { state.viralBpmOpt = Number(e.target.value) || 132; });
    const vList = viralBox.querySelector('#viral-recipes-list');
    for (const rec of VIRAL_STYLE_RECIPES) {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'viral-style-card';
      card.innerHTML = `
        <div class="viral-style-head">
          <strong>${rec.label}</strong>
          <span class="viral-style-badge">${rec.badge}</span>
        </div>
        <span class="viral-style-desc">${rec.description}</span>
      `;
      card.addEventListener('click', () => {
        const clip = getSelectedClip() || state.project.clips.find((c) => c.mediaType !== 'audio' && !c.track.startsWith('text'));
        if (!clip) {
          showToast('Add or select a video or image clip on the timeline first', 'info');
          return;
        }
        commitHistory();
        const res = applyViralStyleRecipe({
          project: state.project,
          targetClip: clip,
          styleId: rec.id,
          options: {
            bpm: Number(state.viralBpmOpt) || rec.defaultBpm,
            titleText: state.viralTitleOpt?.trim() || undefined,
          },
          uidFn: uid,
          ownerOf,
          startOf,
        });
        if (!res.ok) {
          showToast(res.error, 'error');
          return;
        }
        finishEdit();
        showToast(`Applied ${rec.label}! Hit Play to preview.`, 'success');
      });
      vList.appendChild(card);
    }

    const hStarter = document.createElement('div');
    hStarter.className = 'section-header-row';
    hStarter.innerHTML = '<span>Starter Intros (One-Click Insert at Playhead)</span>';
    const gStarter = document.createElement('div');
    gStarter.className = 'tile-grid-2';
    for (const st of STARTER_INTROS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'visual-tile';
      btn.innerHTML = `<div class="visual-tile-box intro-preview-box">${st.label}</div><span class="visual-tile-label">${st.desc}</span>`;
      btn.addEventListener('click', () => addTextClip({
        id: st.id, label: st.label, content: st.text, fontSize: 54, color: '#ffffff',
        animIn: st.animIn, animLoop: st.animLoop, animOut: st.animOut, stylePreset: st.id,
      }));
      gStarter.appendChild(btn);
    }

    const hRawr = document.createElement('div');
    hRawr.className = 'section-header-row';
    hRawr.innerHTML = '<span>Animated Intro Templates (.rawr)</span>';
    const gRawr = document.createElement('div');
    gRawr.className = 'tile-grid-2';
    for (const tpl of ANIMATED_INTRO_TEMPLATES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'visual-tile';
      btn.innerHTML = `<div class="visual-tile-box" style="background:linear-gradient(135deg,${tpl.color},${tpl.secondary});font-weight:700;">${tpl.label}</div><span class="visual-tile-label">${tpl.label} (${tpl.ext})</span>`;
      btn.addEventListener('click', () => addElementClip(`${tpl.label} (.rawr)`, { kind: 'introRawr', templateId: tpl.id }, 'overlay', 2.8));
      gRawr.appendChild(btn);
    }

    const hFull = document.createElement('div');
    hFull.className = 'section-header-row';
    hFull.innerHTML = '<span>Full Project Templates</span>';
    const grid = document.createElement('div');
    grid.className = 'tile-grid-2';
    for (const tpl of STARTER_TEMPLATES) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'visual-tile';
      btn.innerHTML = `<div class="visual-tile-box" style="background:linear-gradient(135deg,#273ac1,#7c2ae8);font-weight:700;text-align:center;">${tpl.ratio}</div><span class="visual-tile-label"><strong>${tpl.name}</strong><br>${tpl.desc}</span>`;
      btn.addEventListener('click', () => applyStarterTemplate(tpl));
      grid.appendChild(btn);
    }
    body.append(viralBox, hStarter, gStarter, hRawr, gRawr, hFull, grid);
    return;
  }

  if (tab === 'text') {
    const groups = ['Plain text', 'Text styles', 'Title'];
    for (const g of groups) {
      const header = document.createElement('div');
      header.className = 'section-header-row';
      header.innerHTML = `<span>${g}</span>`;
      const grid = document.createElement('div');
      grid.className = 'tile-grid-2';
      for (const preset of TEXT_STYLES.filter((t) => t.group === g)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'visual-tile';
        btn.draggable = true;
        btn.title = 'Click to add at playhead, or drag onto timeline / stage';
        btn.innerHTML = `<div class="visual-tile-box" style="font-weight:700;color:${preset.color};">${preset.label}</div><span class="visual-tile-label">${preset.label}</span>`;
        btn.addEventListener('dragstart', (ev) => ev.dataTransfer.setData('text/ramu-text-preset', JSON.stringify(preset)));
        btn.addEventListener('click', () => addTextClip(preset));
        grid.appendChild(btn);
      }
      body.append(header, grid);
    }
    const hAnim = document.createElement('div');
    hAnim.className = 'section-header-row';
    hAnim.innerHTML = '<span>Animated Vector &amp; Rich Text</span>';
    const gAnim = document.createElement('div');
    gAnim.className = 'tile-grid-2';
    ANIMATED_TEXT_TEMPLATES.forEach((tpl) => {
      const preset = {
        id: tpl.id, label: tpl.label, content: tpl.text, fontSize: tpl.style === 'topBanner' ? 38 : 50,
        color: '#ffffff', bgEnabled: true, bgColor: tpl.style === 'topBanner' ? '#974cff' : '#14141d',
        y: tpl.style === 'lowerThird' ? 34 : tpl.style === 'topBanner' ? -36 : 0, stylePreset: tpl.style,
        animIn: 'popIn', animOut: 'fadeOut',
      };
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'visual-tile';
      btn.draggable = true;
      btn.title = 'Click to add at playhead, or drag onto timeline / stage';
      btn.innerHTML = `<div class="visual-tile-box" style="font-weight:700;">${tpl.label}</div><span class="visual-tile-label">Vector / Rich Text</span>`;
      btn.addEventListener('dragstart', (ev) => ev.dataTransfer.setData('text/ramu-text-preset', JSON.stringify(preset)));
      btn.addEventListener('click', () => addTextClip(preset));
      gAnim.appendChild(btn);
    });
    body.append(hAnim, gAnim);
    return;
  }

  if (tab === 'transitions') {
    renderTransitionsDrawer({
      body,
      state,
      clip: getSelectedClip(),
      selectedClips: selectedClips(),
      commitHistory,
      renderAll,
      scheduleSave,
      showToast,
      buildRangeControl,
    });
    return;
  }
}

function buildRangeControl({ label, min, max, step = 1, value, unit = '', onInput, onChangeCommit }) {
  const wrap = document.createElement('div');
  wrap.className = 'prop-group';
  const row = document.createElement('div');
  row.className = 'prop-row';
  const lbl = document.createElement('span');
  lbl.className = 'prop-label';
  lbl.textContent = label;
  const val = document.createElement('span');
  val.className = 'prop-val';
  val.textContent = `${value}${unit}`;
  row.append(lbl, val);

  const input = document.createElement('input');
  input.type = 'range';
  input.min = String(min);
  input.max = String(max);
  input.step = String(step);
  input.value = String(value);

  let committed = false;
  input.addEventListener('pointerdown', () => { committed = false; });
  input.addEventListener('input', () => {
    if (!committed) { onChangeCommit?.(); committed = true; }
    const num = Number(input.value);
    val.textContent = `${num}${unit}`;
    onInput(num);
  });
  wrap.append(row, input);
  return wrap;
}

function renderRightRailAndDrawer() {
  const clip = getSelectedClip();
  const isTextClip = Boolean(clip?.text || clip?.track?.startsWith('text'));
  const tabs = isTextClip
    ? [
        { id: 'captions', label: 'Captions', icon: 'CC' },
        { id: 'text', label: 'Text', icon: 'T' },
        { id: 'animations', label: 'Animations', icon: '◈' },
        { id: 'fade', label: 'Fade', icon: '◐' },
        { id: 'effects', label: 'Effects', icon: '✨' },
        { id: 'colors', label: 'Adjust colors', icon: '◑' },
        { id: 'tracks', label: 'Tracks & Notes', icon: '☰' },
      ]
    : [
        { id: 'captions', label: 'Captions', icon: 'CC' },
        { id: 'audio', label: 'Audio', icon: '🔊' },
        { id: 'crop', label: 'Crop', icon: '⊡' },
        { id: 'animations', label: 'Animations', icon: '◈' },
        { id: 'fade', label: 'Fade', icon: '◐' },
        { id: 'filters', label: 'Filters', icon: '◎' },
        { id: 'effects', label: 'Effects', icon: '✨' },
        { id: 'colors', label: 'Adjust colors', icon: '◑' },
        { id: 'speed', label: 'Speed', icon: '⏱' },
        { id: 'tracks', label: 'Tracks & Notes', icon: '☰' },
      ];

  dom.rightRail.innerHTML = '';
  for (const t of tabs) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `right-rail-btn${state.activeRightTab === t.id ? ' active' : ''}`;
    btn.innerHTML = `<span style="font-size:14px;">${t.icon}</span><span>${t.label}</span>`;
    btn.addEventListener('click', () => {
      state.activeRightTab = state.activeRightTab === t.id ? null : t.id;
      renderRightRailAndDrawer();
      syncViewportAspectRatio();
    });
    dom.rightRail.appendChild(btn);
  }

  if (!state.activeRightTab) {
    dom.rightDrawer.hidden = true;
    return;
  }

  dom.rightDrawer.hidden = false;
  const activeMeta = tabs.find((t) => t.id === state.activeRightTab) || tabs[0];
  dom.rightDrawerTitle.textContent = activeMeta.label;
  const body = dom.propertyBody;
  body.innerHTML = '';

  const onUpdate = () => {
    renderStageAndTime();
    timeline.render();renderMotionPanel();
    scheduleSave();
  };

  if (state.activeRightTab === 'captions') {
    body.innerHTML = `
      <div class="content-group-box" style="text-align:center;padding:18px 12px;">
        <div style="font-weight:600;margin-bottom:6px;">Generate autocaptions with AI</div>
        <p class="visual-tile-label">Clipchamp's cloud speech-to-text API requires Microsoft cloud authentication and is unavailable offline.</p>
        <button type="button" class="primary-btn" id="btn-add-manual-caption" style="margin-top:6px;">+ Add manual caption clip</button>
      </div>
    `;
    body.querySelector('#btn-add-manual-caption').addEventListener('click', () => addTextClip(TEXT_STYLES[8]));
    return;
  }

  if (state.activeRightTab === 'tracks') {
    renderTracksNotesPanel({
      body,
      state,
      commitHistory,
      renderAll,
      scheduleSave,
      showToast,
      onAddMarker: addTimelineMarker,
      onJumpMarker: jumpToMarker,
    });
    return;
  }

  if (!clip) {
    body.innerHTML = `<p class="visual-tile-label" style="padding:8px 0;">Select a clip on the timeline to adjust its ${activeMeta.label.toLowerCase()}.</p>`;
    return;
  }

  if (state.activeRightTab === 'crop') {
    if (clip.track.startsWith('audio')) {
      body.innerHTML = '<p class="visual-tile-label">Audio clips cannot be cropped visually. Use Split or timeline trim handles to cut audio.</p>';
      return;
    }
    const crop = { left: 0, right: 0, top: 0, bottom: 0, ...clip.crop };
    const applyDraft = (next) => {
      if (next.left + next.right >= 98 || next.top + next.bottom >= 98) {
        showToast('Keep at least 2% visible area between crop edges', 'info');
        return false;
      }
      clip.crop = { ...next };
      onUpdate();
      return true;
    };
    const presetsBox = document.createElement('div');
    presetsBox.className = 'content-group-box';
    presetsBox.innerHTML = '<div class="section-header-row"><span>Quick Crop Presets</span></div><div class="filter-pills"></div>';
    const pills = presetsBox.querySelector('.filter-pills');
    const presetDefs = [
      ['Reset (0%)', { left: 0, right: 0, top: 0, bottom: 0 }],
      ['Center 10%', { left: 10, right: 10, top: 10, bottom: 10 }],
      ['Tight 20%', { left: 20, right: 20, top: 20, bottom: 20 }],
      ['1:1 Square', { left: 12, right: 12, top: 0, bottom: 0 }],
      ['9:16 Vertical', { left: 28, right: 28, top: 0, bottom: 0 }],
      ['21:9 Cinema', { left: 0, right: 0, top: 16, bottom: 16 }],
    ];
    for (const [label, preset] of presetDefs) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'mini-pill-btn';
      b.textContent = label;
      b.addEventListener('click', () => {
        commitHistory();
        Object.assign(crop, preset);
        clip.crop = { ...crop };
        renderRightRailAndDrawer();
        onUpdate();
      });
      pills.appendChild(b);
    }
    body.appendChild(presetsBox);
    for (const edge of ['left', 'right', 'top', 'bottom']) {
      body.appendChild(
        buildRangeControl({
          label: `Crop ${edge[0].toUpperCase() + edge.slice(1)}`,
          min: 0,
          max: 85,
          value: crop[edge] || 0,
          unit: '%',
          onChangeCommit: commitHistory,
          onInput: (val) => {
            const candidate = { ...crop, [edge]: val };
            if (applyDraft(candidate)) crop[edge] = val;
          },
        }),
      );
    }
    return;
  }

  if (state.activeRightTab === 'animations') {
    const props=state.camera ? cameraProps : ['x','y','z','scale','rotation','opacity'];
    const ranges={x:[-200,200],y:[-200,200],z:[-100,100],scale:[.05,5],rotation:[-360,360],opacity:[0,1],cameraX:[-150,150],cameraY:[-150,150],cameraZ:[-100,100],cameraPitch:[-180,180],cameraYaw:[-180,180],zoom:[.1,8],roll:[-360,360],focus:[0,30]};
    for(const p of props){
      const [min,max]=ranges[p];
      body.append(buildRangeControl({label:motionProperties[p][0],min,max,step:motionProperties[p][2],value:+valueAt(clip,p,keyTime(clip)).toFixed(3),
        onChangeCommit:commitHistory,onInput:v=>{writeProperty(clip,p,v);renderMotionPanel();onUpdate();}}));
    }
    if(state.camera)return;
    const presets=document.createElement('div');body.append(presets);
    renderAnimationsPanel({
      body: presets,
      clip,
      commitHistory,
      onUpdate,
      buildRangeControl,
      onPreviewClip: () => {
        seekTo(startOf(clip));
        setPlaying(true);
      },
      onSwitchWorkspace: (mode) => {
        state.workspaceMode = mode;
        renderMotionPanel();
      },
    });
    return;
  }

  if (state.activeRightTab === 'colors') {
    body.append(
      buildRangeControl({ label: 'Exposure', min: 20, max: 200, value: valueAt(clip,'exposure',keyTime(clip)), unit: '%', onChangeCommit: commitHistory, onInput: (v) => { writeProperty(clip,'exposure',v); onUpdate(); } }),
      buildRangeControl({ label: 'Contrast', min: 20, max: 200, value: valueAt(clip,'contrast',keyTime(clip)), unit: '%', onChangeCommit: commitHistory, onInput: (v) => { writeProperty(clip,'contrast',v); onUpdate(); } }),
      buildRangeControl({ label: 'Saturation', min: 0, max: 250, value: valueAt(clip,'saturation',keyTime(clip)), unit: '%', onChangeCommit: commitHistory, onInput: (v) => { writeProperty(clip,'saturation',v); onUpdate(); } }),
      buildRangeControl({ label: 'Temperature', min: -45, max: 80, value: clip.temperature ?? 0, unit: '', onChangeCommit: commitHistory, onInput: (v) => { clip.temperature = v; onUpdate(); } }),
      buildRangeControl({ label: 'Tint', min: -60, max: 60, value: clip.tint ?? 0, unit: '', onChangeCommit: commitHistory, onInput: (v) => { clip.tint = v; onUpdate(); } }),
      buildRangeControl({ label: 'Vibrance', min: -50, max: 100, value: clip.vibrance ?? 0, unit: '%', onChangeCommit: commitHistory, onInput: (v) => { clip.vibrance = v; onUpdate(); } }),
      buildRangeControl({ label: 'Highlights', min: -60, max: 60, value: clip.highlights ?? 0, unit: '', onChangeCommit: commitHistory, onInput: (v) => { clip.highlights = v; onUpdate(); } }),
      buildRangeControl({ label: 'Shadows', min: -60, max: 60, value: clip.shadows ?? 0, unit: '', onChangeCommit: commitHistory, onInput: (v) => { clip.shadows = v; onUpdate(); } }),
      buildRangeControl({ label: 'Whites', min: -60, max: 60, value: clip.whites ?? 0, unit: '', onChangeCommit: commitHistory, onInput: (v) => { clip.whites = v; onUpdate(); } }),
      buildRangeControl({ label: 'Blacks', min: -60, max: 60, value: clip.blacks ?? 0, unit: '', onChangeCommit: commitHistory, onInput: (v) => { clip.blacks = v; onUpdate(); } }),
      buildRangeControl({ label: 'Gamma', min: 50, max: 200, value: clip.gamma ?? 100, unit: '%', onChangeCommit: commitHistory, onInput: (v) => { clip.gamma = v; onUpdate(); } }),
      buildRangeControl({ label: 'Gain', min: 50, max: 200, value: clip.gain ?? 100, unit: '%', onChangeCommit: commitHistory, onInput: (v) => { clip.gain = v; onUpdate(); } }),
      buildRangeControl({ label: 'Offset', min: -50, max: 50, value: clip.offset ?? 0, unit: '', onChangeCommit: commitHistory, onInput: (v) => { clip.offset = v; onUpdate(); } }),
      buildRangeControl({ label: 'Hue Rotate', min: -180, max: 180, value: clip.hue ?? 0, unit: '°', onChangeCommit: commitHistory, onInput: (v) => { clip.hue = v; onUpdate(); } }),
      buildRangeControl({ label: 'Transparency', min: 0, max: 100, value: Math.round((1 - valueAt(clip,'opacity',keyTime(clip))) * 100), unit: '%', onChangeCommit: commitHistory, onInput: (v) => { writeProperty(clip,'opacity',1 - v / 100); onUpdate(); } }),
    );

    const lutGroup = document.createElement('div');
    lutGroup.className = 'content-group-box';
    lutGroup.innerHTML = `
      <div class="section-header-row"><span>Custom 3D LUT (.cube)</span></div>
      <div class="filter-pills">
        <button type="button" class="mini-pill-btn active" id="btn-import-lut">Import .cube LUT</button>
        ${clip.customLut ? `<button type="button" class="mini-pill-btn" id="btn-clear-lut">Clear (${clip.customLut.title})</button>` : ''}
      </div>
    `;
    lutGroup.querySelector('#btn-import-lut').addEventListener('click', () => $('hidden-lut-input').click());
    lutGroup.querySelector('#btn-clear-lut')?.addEventListener('click', () => { commitHistory(); clip.customLut = null; renderRightRailAndDrawer(); onUpdate(); });

    const blendGroup = document.createElement('div');
    blendGroup.className = 'prop-group';
    blendGroup.innerHTML = `
      <span class="prop-label">Blend mode (26 modes)</span>
      <select class="select-field" id="prop-blend-mode">
        ${TRACK_BLEND_MODES.map((m) => `<option value="${m}">${m}</option>`).join('')}
      </select>
    `;
    const sel = blendGroup.querySelector('#prop-blend-mode');
    sel.value = clip.blendMode || 'source-over';
    sel.addEventListener('change', () => { commitHistory(); clip.blendMode = sel.value; onUpdate(); });

    const resetBtn = document.createElement('button');
    resetBtn.type = 'button';
    resetBtn.className = 'full-ghost-btn';
    resetBtn.textContent = '↺ Reset Color & Grading';
    resetBtn.addEventListener('click', () => {
      commitHistory();
      Object.assign(clip, {
        exposure: 100, contrast: 100, saturation: 100, temperature: 0,
        tint: 0, vibrance: 0, highlights: 0, shadows: 0, whites: 0, blacks: 0,
        gamma: 100, gain: 100, offset: 0, hue: 0, customLut: null, opacity: 1, blendMode: 'source-over',
      });
      renderRightRailAndDrawer();
      onUpdate();
    });
    body.append(lutGroup, blendGroup, resetBtn);
    return;
  }

  if (state.activeRightTab === 'effects') {
    const selectedAsset = clip.assetId ? state.project.mediaLibrary.find((a) => a.id === clip.assetId) : null;
    const thumbSource = selectedAsset?.element || null;
    const cacheKey = selectedAsset?.id || 'default';

    const search = document.createElement('div');
    search.className = 'search-box';
    search.innerHTML = `<span>🔍</span><input type="text" placeholder="Search ${EFFECTS.length - 1} effects (incl. 360° VR)" value="${state.effectSearch}">`;

    const catRow = document.createElement('div');
    catRow.className = 'filter-pills';
    catRow.style.gap = '4px';

    const controlsBox = document.createElement('div');
    const activeEff = EFFECT_MAP[clip.effectPreset || 'none'];
    if (activeEff && activeEff.id !== 'none') {
      controlsBox.className = 'content-group-box';
      const p = activeEff.param || 'intensity';
      if (p === 'chroma' || p === 'customKey') {
        const keyProp = p === 'chroma' ? 'chromaKeyColor' : 'customColor';
        const presetColor = {
          green: '#00b140',
          blue: '#0047bb',
          red: '#d2232d',
        }[clip.chromaColor || activeEff.defaultColor || 'green'];
        controlsBox.innerHTML = `
          <div class="prop-row">
            <label class="prop-label" for="eff-key-color">Color to remove</label>
            <input type="color" id="eff-key-color" value="${clip[keyProp] || presetColor}" aria-label="Color to remove" style="width:36px;height:26px;background:none;border:none;">
            <button type="button" class="mini-pill-btn" id="btn-pick-key-color" title="Pick a color from the screen">Pick color</button>
          </div>
          <span class="visual-tile-label">Choose or sample any color. Raise the threshold to remove more similar colors.</span>
        `;
        const colorInput = controlsBox.querySelector('#eff-key-color');
        let colorChangeCommitted = false;
        colorInput.addEventListener('input', () => {
          if (!colorChangeCommitted) {
            commitHistory();
            colorChangeCommitted = true;
          }
          clip[keyProp] = colorInput.value;
          onUpdate();
        });
        colorInput.addEventListener('change', () => { colorChangeCommitted = false; });
        controlsBox.querySelector('#btn-pick-key-color').addEventListener('click', async () => {
          const EyeDropper = window.EyeDropper;
          if (!EyeDropper) {
            showToast('Screen color picking is not supported in this browser. Use the color swatch instead.', 'info');
            return;
          }
          try {
            const { sRGBHex } = await new EyeDropper().open();
            commitHistory();
            clip[keyProp] = sRGBHex;
            colorInput.value = sRGBHex;
            onUpdate();
          } catch (error) {
            if (error?.name !== 'AbortError')
              showToast(`Could not pick color: ${error?.message || String(error)}`, 'error');
          }
        });
        controlsBox.appendChild(buildRangeControl({
          label: 'Removal threshold', min: 5, max: 95, value: valueAt(clip,'chromaThreshold',keyTime(clip)), unit: '%',
          onChangeCommit: commitHistory,
          onInput: (v) => { writeProperty(clip,'chromaThreshold',v); onUpdate(); },
        }));
      } else if (p === 'bw') {
        controlsBox.innerHTML = `
          <div class="prop-row"><span class="prop-label">Removal color</span>
            <select class="select-field" id="eff-bw-col" style="width:110px;">
              <option value="black">Black</option>
              <option value="white">White</option>
            </select>
          </div>
        `;
        const colSel = controlsBox.querySelector('#eff-bw-col');
        colSel.value = clip.bwMode || 'black';
        colSel.addEventListener('change', () => { commitHistory(); clip.bwMode = colSel.value; onUpdate(); });
        controlsBox.appendChild(buildRangeControl({
          label: 'Color threshold', min: 5, max: 90, value: valueAt(clip,'bwThreshold',keyTime(clip)), unit: '%',
          onChangeCommit: commitHistory,
          onInput: (v) => { writeProperty(clip,'bwThreshold',v); onUpdate(); },
        }));
      } else if (p === 'customColor' || p === 'backdropKey') {
        const lbl = p === 'backdropKey' ? 'Backdrop color' : 'Accent color';
        const keyProp = p === 'backdropKey' ? 'backdropColor' : 'customColor';
        const defHex = p === 'backdropKey' ? '#1e1965' : '#974cff';
        controlsBox.innerHTML = `
          <div class="prop-row"><span class="prop-label">${lbl}</span>
            <input type="color" id="eff-custom-col" value="${clip[keyProp] || defHex}" style="width:36px;height:26px;background:none;border:none;">
          </div>
        `;
        controlsBox.querySelector('#eff-custom-col').addEventListener('input', (e) => { clip[keyProp] = e.target.value; onUpdate(); });
        controlsBox.appendChild(buildRangeControl({
          label: 'Intensity', min: 10, max: 150, value: valueAt(clip,'effectIntensity',keyTime(clip)), unit: '%',
          onChangeCommit: commitHistory,
          onInput: (v) => { writeProperty(clip,'effectIntensity',v); onUpdate(); },
        }));
      } else if (p === 'angle') {
        controlsBox.appendChild(buildRangeControl({
          label: 'Angle', min: -180, max: 180, value: valueAt(clip,'effectAngle',keyTime(clip)), unit: '°',
          onChangeCommit: commitHistory,
          onInput: (v) => { writeProperty(clip,'effectAngle',v); onUpdate(); },
        }));
      } else if (p === 'speed') {
        controlsBox.appendChild(buildRangeControl({
          label: 'Speed', min: 10, max: 200, value: valueAt(clip,'effectSpeed',keyTime(clip)), unit: '%',
          onChangeCommit: commitHistory,
          onInput: (v) => { writeProperty(clip,'effectSpeed',v); onUpdate(); },
        }));
      } else {
        controlsBox.appendChild(buildRangeControl({
          label: 'Intensity', min: 10, max: 150, value: valueAt(clip,'effectIntensity',keyTime(clip)), unit: '%',
          onChangeCommit: commitHistory,
          onInput: (v) => { writeProperty(clip,'effectIntensity',v); onUpdate(); },
        }));
      }
    }

    const grid = document.createElement('div');
    grid.className = 'tile-grid-3';
    let batchToken = 0;

    const populateEffectsGrid = () => {
      batchToken += 1;
      const myToken = batchToken;
      grid.innerHTML = '';
      const q = state.effectSearch.trim().toLowerCase();
      const filtered = EFFECTS.filter((eff) => {
        if (state.effectCategory !== 'all' && eff.id !== 'none' && eff.category !== state.effectCategory) return false;
        if (q && !eff.label.toLowerCase().includes(q)) return false;
        return true;
      });

      const pendingImgs = [];
      for (const eff of filtered) {
        const activeEffectStack = getEffectStack(clip);
        const isActive = eff.id === 'none' ? activeEffectStack.length === 0 : activeEffectStack.includes(eff.id);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `visual-tile${isActive ? ' active' : ''}`;
        if (eff.id === 'none') {
          btn.innerHTML = `
            <div class="effect-tile-box"><span style="font-size:18px;color:#b7b7c8;">⊘</span></div>
            <span class="visual-tile-label">${eff.label}</span>
          `;
        } else {
          btn.innerHTML = `
            <div class="effect-tile-box"><img class="effect-thumb-img" alt="${eff.label}"></div>
            <span class="visual-tile-label">${eff.label}</span>
          `;
          pendingImgs.push({ img: btn.querySelector('img'), effId: eff.id });
        }
        btn.addEventListener('click', () => {
          commitHistory();
          const stack = toggleEffectStack(clip, eff.id);
          if (eff.defaultColor && stack.includes(eff.id) && clip.effectPreset === eff.id)
            clip.chromaColor = eff.defaultColor;
          renderRightRailAndDrawer();
          onUpdate();
        });
        grid.appendChild(btn);
      }

      // Render thumbnails in smooth chunks so all 196 effects open instantaneously
      let idx = 0;
      const pumpBatch = () => {
        if (myToken !== batchToken) return;
        const end = Math.min(pendingImgs.length, idx + 24);
        for (; idx < end; idx += 1) {
          const item = pendingImgs[idx];
          item.img.src = renderCatalogThumbnail(thumbSource, { effectId: item.effId, cacheKey });
        }
        if (idx < pendingImgs.length) requestAnimationFrame(pumpBatch);
      };
      pumpBatch();
    };

    const renderCats = () => {
      catRow.innerHTML = '';
      for (const cat of EFFECT_CATEGORIES) {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = `filter-pill${state.effectCategory === cat.id ? ' active' : ''}`;
        pill.style.padding = '3px 7px';
        pill.style.fontSize = '11px';
        pill.textContent = cat.label;
        pill.addEventListener('click', () => {
          state.effectCategory = cat.id;
          renderCats();
          populateEffectsGrid();
        });
        catRow.appendChild(pill);
      }
    };

    renderCats();
    populateEffectsGrid();
    search.querySelector('input').addEventListener('input', (e) => {
      state.effectSearch = e.target.value;
      populateEffectsGrid();
    });
    const stackHint = document.createElement('span');
    stackHint.className = 'visual-tile-label';
    stackHint.textContent = 'Select multiple effects to combine them. Select an active effect to remove it.';
    body.append(search, catRow);
    if (controlsBox.childNodes.length) body.append(controlsBox);
    body.append(stackHint, grid);
    return;
  }

  if (state.activeRightTab === 'filters') {
    const selectedAsset = clip.assetId ? state.project.mediaLibrary.find((a) => a.id === clip.assetId) : null;
    const thumbSource = selectedAsset?.element || null;
    const cacheKey = selectedAsset?.id || 'default';
    renderFiltersPanel({
      writeProperty,
      body,
      state,
      clip,
      thumbSource,
      cacheKey,
      renderCatalogThumbnail,
      commitHistory,
      onUpdate,
      buildRangeControl,
      showToast,
    });
    return;
  }

  if (state.activeRightTab === 'audio') {
    renderAudioDspPanel({
      writeProperty,
      body,
      state,
      clip,
      commitHistory,
      onUpdate,
      onSplitClip: splitSelectedClip,
      detachAudioFromSelectedClip,
      onVisualizerChange: (mode) => {
        state.stageVisualizerMode = mode;
        renderStageAndTime();
      },
      buildRangeControl,
      showToast,
    });
    return;
  }

  if (state.activeRightTab === 'fade') {
    body.append(
      buildRangeControl({ label: 'Fade in', min: 0, max: 5, step: 0.1, value: clip.fadeIn ?? 0, unit: 's', onChangeCommit: commitHistory, onInput: (v) => { clip.fadeIn = v; onUpdate(); } }),
      buildRangeControl({ label: 'Fade out', min: 0, max: 5, step: 0.1, value: clip.fadeOut ?? 0, unit: 's', onChangeCommit: commitHistory, onInput: (v) => { clip.fadeOut = v; onUpdate(); } }),
    );
    return;
  }

  if (state.activeRightTab === 'speed') {
    const speedPresets = [0.25, 0.5, 1, 1.5, 2, 3, 4];
    const presetBox = document.createElement('div');
    presetBox.className = 'content-group-box';
    presetBox.innerHTML = `
      <div class="section-header-row"><span>Speed Presets</span><span class="prop-val" id="speed-span-readout">Clip: ${clip.duration.toFixed(1)}s</span></div>
      <div class="filter-pills">
        ${speedPresets.map((sp) => `<button type="button" class="mini-pill-btn${Math.abs((clip.speed ?? 1) - sp) < 0.02 ? ' active' : ''}" data-spd="${sp}">${sp}x</button>`).join('')}
      </div>
    `;
    const maxDur = clip.track.startsWith('text') || clip.mediaType === 'image' || clip.elementData
      ? Math.max(120, Math.ceil(clip.duration * 2))
      : Math.max(10, +(((clip.sourceDuration || (clip.duration * (clip.speed ?? 1))) - (clip.trimStart || 0)) / Math.max(0.25, clip.speed ?? 1)).toFixed(1));
    const durCtrl = buildRangeControl({
      label: 'Duration',
      min: 0.2,
      max: Math.max(maxDur, Number(clip.duration.toFixed(1))),
      step: 0.1,
      value: Number(clip.duration.toFixed(1)),
      unit: 's',
      onChangeCommit: commitHistory,
      onInput: (v) => {
        const clamped = Math.max(0.2, Math.min(maxDur, v));
        clip.duration = clamped;
        const readout = presetBox.querySelector('#speed-span-readout');
        if (readout) readout.textContent = `Clip: ${clip.duration.toFixed(1)}s`;
        onUpdate();
      },
    });
    const durInput = durCtrl.querySelector('input');
    const durVal = durCtrl.querySelector('.prop-val');

    const syncSpeedReadouts = () => {
      const nextMax = clip.track.startsWith('text') || clip.mediaType === 'image' || clip.elementData
        ? Math.max(120, Math.ceil(clip.duration * 2))
        : Math.max(10, +(((clip.sourceDuration || (clip.duration * (clip.speed ?? 1))) - (clip.trimStart || 0)) / Math.max(0.25, clip.speed ?? 1)).toFixed(1));
      durInput.max = String(Math.max(nextMax, Number(clip.duration.toFixed(1))));
      durInput.value = String(Number(clip.duration.toFixed(1)));
      durVal.textContent = `${Number(clip.duration.toFixed(1))}s`;
      const readout = presetBox.querySelector('#speed-span-readout');
      if (readout) readout.textContent = `Clip: ${clip.duration.toFixed(1)}s`;
      presetBox.querySelectorAll('[data-spd]').forEach((b) => {
        b.classList.toggle('active', Math.abs((clip.speed ?? 1) - Number(b.dataset.spd)) < 0.02);
      });
    };

    presetBox.querySelectorAll('[data-spd]').forEach((b) => {
      b.addEventListener('click', () => {
        commitHistory();
        applyClipSpeed(clip, Number(b.dataset.spd));
        syncSpeedReadouts();
        onUpdate();
      });
    });

    let dragBaseSpan = null;
    const speedCtrl = buildRangeControl({
      label: 'Speed',
      min: 0.25,
      max: 4,
      step: 0.05,
      value: Number((clip.speed ?? 1).toFixed(2)),
      unit: 'x',
      onChangeCommit: commitHistory,
      onInput: (v) => {
        applyClipSpeed(clip, v, dragBaseSpan);
        syncSpeedReadouts();
        onUpdate();
      },
    });
    speedCtrl.querySelector('input').addEventListener('pointerdown', () => {
      dragBaseSpan = clip.duration * (clip.speed ?? 1);
    });

    const rampBox = document.createElement('div');
    rampBox.className = 'content-group-box';
    rampBox.innerHTML = `
      <div class="section-header-row"><span>Time Remapping / Speed Ramps</span></div>
      <div class="filter-pills">
        <button type="button" class="mini-pill-btn${(clip.speedRamp || 'none') === 'none' ? ' active' : ''}" data-ramp="none">Uniform</button>
        <button type="button" class="mini-pill-btn${clip.speedRamp === 'rampIn' ? ' active' : ''}" data-ramp="rampIn">Ramp Fast→Slow</button>
        <button type="button" class="mini-pill-btn${clip.speedRamp === 'rampOut' ? ' active' : ''}" data-ramp="rampOut">Ramp Slow→Fast</button>
        <button type="button" class="mini-pill-btn${clip.speedRamp === 'pulseRamp' ? ' active' : ''}" data-ramp="pulseRamp">Hero Dip</button>
      </div>
    `;
    rampBox.querySelectorAll('[data-ramp]').forEach((b) => {
      b.addEventListener('click', () => {
        commitHistory();
        clip.speedRamp = b.dataset.ramp;
        renderRightRailAndDrawer();
        onUpdate();
      });
    });
    const beatCutBox = document.createElement('div');
    beatCutBox.className = 'content-group-box';
    beatCutBox.innerHTML = `
      <div class="section-header-row"><span>Beat-Sync &amp; Flash Cutter</span></div>
      <div class="filter-pills">
        <button type="button" class="mini-pill-btn active" id="btn-beat-velocity">AE Velocity Beat Cuts</button>
        <button type="button" class="mini-pill-btn active" id="btn-beat-flash">4-Frame Flash Strobe</button>
        <button type="button" class="mini-pill-btn" id="btn-beat-carousel">Carousel Card Splits</button>
      </div>
      <span class="visual-tile-label" style="margin-top:4px;display:block;">Splits the selected clip on beats with automatic shakes, strobes, or card pans.</span>
    `;
    const runBeatCut = (mode, opts) => {
      if (clip.mediaType === 'audio') {
        showToast('Select a visual or video clip to beat-cut', 'info');
        return;
      }
      commitHistory();
      const res = beatSplitAndAnimateClip({ clip, owner: ownerOf(clip), mode, uidFn: uid, ...opts });
      finishEdit();
      showToast(`Created ${res.slicesCreated} beat-synced slices (${res.intervalSec}s intervals)`, 'success');
    };
    beatCutBox.querySelector('#btn-beat-velocity').addEventListener('click', () => runBeatCut('velocity', { bpm: Number(state.viralBpmOpt) || 132 }));
    beatCutBox.querySelector('#btn-beat-flash').addEventListener('click', () => runBeatCut('flash', { framesPerCut: 5 }));
    beatCutBox.querySelector('#btn-beat-carousel').addEventListener('click', () => runBeatCut('carousel', { bpm: 90 }));

    body.append(presetBox, speedCtrl, durCtrl, rampBox, beatCutBox);
    return;
  }

  if (state.activeRightTab === 'text' && isTextClip) {
    if (!clip.text) clip.text = { content: clip.label || 'Text', fontSize: 48, color: '#ffffff' };
    const t = clip.text;
    const textWrap = document.createElement('div');
    textWrap.className = 'prop-group';
    textWrap.innerHTML = `
      <span class="prop-label">Primary Text (multi-line · or double-click stage)</span>
      <textarea class="textarea-field" rows="4" id="prop-text-content" placeholder="Type lines here..."></textarea>
      <span class="prop-label">Secondary / Subtitle Text</span>
      <textarea class="textarea-field" rows="2" id="prop-text-secondary" placeholder="Optional subtitle lines..."></textarea>
      <span class="prop-label">Font Family</span>
      <select class="select-field" id="prop-text-font">
        <option value='"Segoe UI Variable", "Segoe UI", sans-serif'>Segoe UI Variable</option>
        <option value='"Segoe UI", sans-serif'>Segoe UI</option>
        <option value='Georgia, serif'>Georgia Serif</option>
        <option value='"Courier New", monospace'>Courier Mono</option>
        <option value='Impact, sans-serif'>Impact Display</option>
      </select>
      <div class="filter-pills" style="margin-top:4px;">
        <button type="button" class="mini-pill-btn${t.fontWeight === '800' ? ' active' : ''}" id="txt-bold"><strong>B</strong> Bold</button>
        <button type="button" class="mini-pill-btn${t.italic ? ' active' : ''}" id="txt-italic"><em>I</em> Italic</button>
        <button type="button" class="mini-pill-btn${t.align === 'left' ? ' active' : ''}" data-al="left">Left</button>
        <button type="button" class="mini-pill-btn${(t.align || 'center') === 'center' ? ' active' : ''}" data-al="center">Center</button>
        <button type="button" class="mini-pill-btn${t.align === 'right' ? ' active' : ''}" data-al="right">Right</button>
      </div>
    `;
    const area = textWrap.querySelector('#prop-text-content');
    area.value = t.content ?? '';
    area.addEventListener('input', () => {
      t.content = area.value;
      clip.label = (area.value.split('\n')[0] || 'Text').slice(0, 32);
      onUpdate();
    });
    const secIn = textWrap.querySelector('#prop-text-secondary');
    secIn.value = t.secondaryText ?? '';
    secIn.addEventListener('input', () => { t.secondaryText = secIn.value; onUpdate(); });
    const fSel = textWrap.querySelector('#prop-text-font');
    fSel.value = t.fontFamily || '"Segoe UI Variable", "Segoe UI", sans-serif';
    fSel.addEventListener('change', () => { commitHistory(); t.fontFamily = fSel.value; onUpdate(); });
    textWrap.querySelector('#txt-bold').addEventListener('click', () => { commitHistory(); t.fontWeight = t.fontWeight === '800' ? '500' : '800'; renderRightRailAndDrawer(); onUpdate(); });
    textWrap.querySelector('#txt-italic').addEventListener('click', () => { commitHistory(); t.italic = !t.italic; renderRightRailAndDrawer(); onUpdate(); });
    textWrap.querySelectorAll('[data-al]').forEach((b) => b.addEventListener('click', () => { commitHistory(); t.align = b.dataset.al; renderRightRailAndDrawer(); onUpdate(); }));

    const colorRow = document.createElement('div');
    colorRow.className = 'prop-group';
    colorRow.innerHTML = `
      <div class="prop-row"><span class="prop-label">Primary Color</span><input type="color" id="prop-txt-color" value="${t.color || '#ffffff'}" style="width:36px;height:26px;background:none;border:none;"></div>
      <div class="prop-row"><span class="prop-label">Background Color</span><input type="color" id="prop-txt-bg" value="${t.bgColor?.startsWith('#') ? t.bgColor : '#14141d'}" style="width:36px;height:26px;background:none;border:none;"></div>
    `;
    colorRow.querySelector('#prop-txt-color').addEventListener('input', (e) => { t.color = e.target.value; onUpdate(); });
    colorRow.querySelector('#prop-txt-bg').addEventListener('input', (e) => { t.bgEnabled = true; t.bgColor = e.target.value; onUpdate(); });

    const posWrap = document.createElement('div');
    posWrap.className = 'prop-group';
    posWrap.innerHTML = `<span class="prop-label">Quick Align (or drag freely anywhere, even outside frame)</span><div class="pos-grid-3x3"></div>`;
    const grid = posWrap.querySelector('.pos-grid-3x3');
    const coords = [
      [-28, -32], [0, -32], [28, -32],
      [-28, 0], [0, 0], [28, 0],
      [-28, 32], [0, 32], [28, 32],
    ];
    coords.forEach(([px, py]) => {
      const cell = document.createElement('button');
      cell.type = 'button';
      cell.className = `pos-cell-btn${Math.abs((clip.x || 0) - px) < 10 && Math.abs((clip.y || 0) - py) < 10 ? ' active' : ''}`;
      cell.addEventListener('click', () => {
        commitHistory();
        writeProperty(clip,'x',px);
        writeProperty(clip,'y',py);renderMotionPanel();
        renderRightRailAndDrawer();
        onUpdate();
      });
      grid.appendChild(cell);
    });

    body.append(
      textWrap,
      buildRangeControl({ label: 'Size', min: 14, max: 180, value: t.fontSize || 48, unit: 'px', onChangeCommit: commitHistory, onInput: (v) => { t.fontSize = v; onUpdate(); } }),
      buildRangeControl({ label: 'Line Height', min: 0.8, max: 2.2, step: 0.05, value: Number((t.lineHeight || 1.24).toFixed(2)), unit: '×', onChangeCommit: commitHistory, onInput: (v) => { t.lineHeight = v; onUpdate(); } }),
      buildRangeControl({ label: 'Position X', min: -200, max: 200, step: 1, value: Math.round(valueAt(clip, 'x', keyTime(clip))), unit: '%', onChangeCommit: commitHistory, onInput: (v) => { writeProperty(clip, 'x', v); renderMotionPanel(); onUpdate(); } }),
      buildRangeControl({ label: 'Position Y', min: -200, max: 200, step: 1, value: Math.round(valueAt(clip, 'y', keyTime(clip))), unit: '%', onChangeCommit: commitHistory, onInput: (v) => { writeProperty(clip, 'y', v); renderMotionPanel(); onUpdate(); } }),
      colorRow,
      posWrap,
    );
  }
}

function renderSizePopover() {
  const pop = $('size-popover');
  pop.innerHTML = '';
  for (const item of RATIO_META) {
    if (item.divider) {
      const sep = document.createElement('div');
      sep.className = 'ctx-sep';
      pop.appendChild(sep);
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'size-option';
    const active = state.project.aspectRatio === item.key;
    btn.innerHTML = `
      <span class="size-option-check">${active ? '✓' : ''}</span>
      <span style="display:inline-block;width:${item.w}px;height:${item.h}px;border:1.5px solid #c1c1d1;border-radius:2px;"></span>
      <div>
        <div><strong>${item.name}</strong> ${item.key}</div>
        ${item.sub ? `<div class="size-option-sub">${item.sub}</div>` : ''}
      </div>
    `;
    btn.addEventListener('click', () => {
      commitHistory();
      state.project.aspectRatio = item.key;
      pop.hidden = true;
      syncViewportAspectRatio();
      renderStageAndTime();
      scheduleSave();
    });
    pop.appendChild(btn);
  }
}

function openCrop(clip) {
  const prevCrop = clip.crop ? { ...clip.crop } : null;
  const body = document.createElement('div');
  const draft = { left: 0, right: 0, top: 0, bottom: 0, ...clip.crop };
  for (const edge of ['left', 'right', 'top', 'bottom']) {
    body.append(
      buildRangeControl({
        label: edge[0].toUpperCase() + edge.slice(1),
        min: 0,
        max: 90,
        value: draft[edge] || 0,
        unit: '%',
        onInput: (value) => {
          const candidate = { ...draft, [edge]: value };
          if (candidate.left + candidate.right >= 98 || candidate.top + candidate.bottom >= 98) return;
          draft[edge] = value;
          clip.crop = { ...draft };
          renderStageAndTime();
        },
      }),
    );
  }
  const btnRow = document.createElement('div');
  btnRow.style.cssText = 'display:flex;gap:8px;justify-content:flex-end;margin-top:8px;';
  const reset = document.createElement('button');
  reset.type = 'button';
  reset.className = 'ghost-btn';
  reset.textContent = 'Reset';
  reset.onclick = () => {
    commitHistory();
    clip.crop = { left: 0, right: 0, top: 0, bottom: 0 };
    closeModal();
    finishEdit();
  };
  const apply = document.createElement('button');
  apply.type = 'button';
  apply.className = 'primary-btn';
  apply.textContent = 'Apply crop';
  apply.onclick = () => {
    if (draft.left + draft.right >= 98 || draft.top + draft.bottom >= 98) {
      showToast('Keep a visible area between the crop edges', 'info');
      return;
    }
    const nextCrop = { ...draft };
    clip.crop = prevCrop;
    commitHistory();
    clip.crop = nextCrop;
    closeModal();
    finishEdit();
  };
  btnRow.append(reset, apply);
  body.append(btnRow);
  openModal('Crop clip', body);
}

function showContextMenu(clip, x, y) {
  const menu = $('clip-context-menu');
  menu.innerHTML = '';
  const items = [
    { label: 'Duplicate', kbd: 'CTRL+D', action: duplicateSelectedClip },
    ...(clip.children ? [{label:'Open compound',action:()=>openWorkspace(clip)}] : []),
    ...(clip.mediaType!=='audio' ? [{label:'Crop…',action:()=>openCrop(clip)}] : []),
    { label:'Cut',kbd:'CTRL+X',action:()=>clipClipboard('cut') },
    { label:'Copy',kbd:'CTRL+C',action:()=>clipClipboard('copy') },
    { label:'Paste',kbd:'CTRL+V',action:()=>clipClipboard('paste') },
    ...(state.multi.size>1 ? [{label:'Join Clips',kbd:'CTRL+J',action:joinSelection}] : []),
    ...(clip.children ? [{label:'Unjoin',action:()=>unjoin(clip)}] : []),
    { label: 'Lift (Leave Gap)', kbd: 'DEL', action: () => deleteSelectedClip(false) },
    { label: 'Ripple Delete (Close Gap)', kbd: 'SHIFT+DEL', action: () => deleteSelectedClip(true) },
    { sep: true },
    { label: 'Split Clip', kbd: 'S', action: splitSelectedClip },
    { label: 'Nudge -0.5s', action: () => nudgeSelectedClip(-0.5) },
    { label: 'Nudge +0.5s', action: () => nudgeSelectedClip(0.5) },
    { label: 'Merge with Next', action: mergeSelectedWithNextClip },
    { label: 'Freeze Frame', action: freezeFrameSelectedClip },
    { label: 'Rename Clip', action: () => {
      const next = window.prompt('Clip name:', clip.label || '');
      if (next !== null) { commitHistory(); clip.label = next.trim() || clip.label; renderAll(); scheduleSave(); }
    } },
    { label: 'Edit Duration (s)', action: () => {
      const val = Number(window.prompt('Clip duration (seconds):', String(clip.duration)));
      if (Number.isFinite(val) && val >= 0.3) { commitHistory(); clip.duration = val; renderAll(); scheduleSave(); }
    } },
    { label: clip.groupId ? 'Ungroup Clip' : 'Group Track Clips', action: () => {
      commitHistory();
      if (clip.groupId) { delete clip.groupId; }
      else {
        const gid = uid('grp');
        state.project.clips.filter((c) => c.track === clip.track).forEach((c) => { c.groupId = gid; });
      }
      renderAll();
      scheduleSave();
    } },
    { sep: true },
    { label: clip.muted ? 'Unmute audio' : 'Mute audio', action: () => { commitHistory(); clip.muted = !clip.muted; renderAll(); scheduleSave(); } },
    ...(clip.mediaType === 'video' && !clip.muted ? [{ label: 'Detach audio', action: detachAudioFromSelectedClip }] : []),
  ];

  for (const it of items) {
    if (it.sep) {
      const sep = document.createElement('div');
      sep.className = 'ctx-sep';
      menu.appendChild(sep);
      continue;
    }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ctx-item';
    btn.innerHTML = `<span>${it.label}</span>${it.kbd ? `<span class="ctx-kbd">${it.kbd}</span>` : ''}`;
    btn.addEventListener('click', () => {
      menu.hidden = true;
      it.action();
    });
    menu.appendChild(btn);
  }

  menu.style.left = `${Math.min(window.innerWidth - 210, x)}px`;
  menu.hidden=false;
  menu.style.top=Math.max(0,Math.min(innerHeight-menu.offsetHeight,y))+'px';
}

function renderMotionPanel() {
  const tlScroll = $('timeline-scroll');
  const mw = $('motion-workspace');
  if (!mw || !tlScroll) return;
  const isTl = state.workspaceMode === 'timeline';
  tlScroll.hidden = !isTl;
  mw.hidden = isTl;
  document.querySelectorAll('.workspace-tab-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.workspace === state.workspaceMode);
    btn.setAttribute('aria-selected', String(btn.dataset.workspace === state.workspaceMode));
  });
  const tabs = $('workspace-tabs');
  if (isTl) {
    if (tabs.parentElement !== $('btn-loop-toggle').parentElement) $('btn-loop-toggle').before(tabs);
    return;
  }
  const root = workspaceRoot(),
    target = getSelectedClip();
  const rows = [];
  if (root?.children) {
    rows.push({ clip: root, start: 0, camera: true });
    const appendChildren = (children, parentOffset) => {
      for (const clip of children) {
        const start = parentOffset + clip.start - (clip.motionOffset || 0);
        rows.push({ clip, start, camera: false });
        if (clip.children && state.expanded.has(`children:${clip.id}`)) {
          appendChildren(clip.children, start - (clip.trimStart || 0));
        }
      }
    };
    appendChildren(root.children, -(root.trimStart || 0));
    rows.push({ clip: root, start: 0, camera: false });
  } else if (root) rows.push({ clip: root, start: 0, camera: false });
  state.keyAction = (action) => {
    const ref = state.key,
      keys = target?.keyframes?.[ref?.prop],
      k = keys?.find((k) => k.time === ref.time);
    if (!k) return;
    commitHistory();
    if (action === 'delete') {
      keys.splice(keys.indexOf(k), 1);
      state.key = null;
    } else {
      let t = keyTime(target);
      if (keys.some((key) => Math.abs(key.time - t) < 0.001)) t = k.time + 0.1;
      while (keys.some((key) => Math.abs(key.time - t) < 0.001)) t += 0.1;
      if (t > (target.motionOffset || 0) + target.duration) {
        t = k.time - 0.1;
        while (keys.some((key) => Math.abs(key.time - t) < 0.001)) t -= 0.1;
      }
      if (t >= (target.motionOffset || 0) && t <= (target.motionOffset || 0) + target.duration) {
        t = +t.toFixed(3);
        keys.push({ ...structuredClone(k), time: t });
        keys.sort((a, b) => a.time - b.time);
        ref.time = t;
      }
    }
    finishEdit();
  };
  if (mw.contains(tabs)) $('btn-loop-toggle').before(tabs);
  renderMotionWorkspace({
    container: mw,
    root,
    originTime: startOf(root),
    target,
    rows,
    state,
    recorder: motionRecorder,
    open: openWorkspace,
    parent: clipPath(root?.id).at(-2),
    select: (clip, camera, extend, preserve) => {
      choose(clip, camera, extend, preserve);
      finishEdit(false);
    },
    play: (fromTime) => {
      seekTo(fromTime);
      setPlaying(true);
    },
    seek: (t, refresh = true) => {
      setPlaying(false);
      seekTo(t);
      if (refresh) renderMotionPanel();
    },
    history: commitHistory,
    change: writeProperty,
    save: finishEdit,
    record: recorderAction,
    context: showContextMenu,
    timing: (clip, edge, dt) => {
      commitHistory();
      if (state.snapEnabled) {
        const peers = ownerOf(clip).filter((c) => c !== clip && !state.multi.has(c.id));
        const points = [
          0,
          state.currentTime - startOf(clip) + clip.start,
          ...peers.flatMap((c) => [c.start, c.start + c.duration]),
        ];
        const anchor = clip.start + (edge === 'right' ? clip.duration : 0);
        const snapped = timeline.applySnap(anchor + dt, points, state.pxPerSec, true);
        dt = snapped.snappedAt === null ? Math.round(dt * 30) / 30 : snapped.time - anchor;
      }
      if (edge === 'left') {
        dt = Math.max(-(clip.trimStart || 0), -clip.start, Math.min(clip.duration - 0.1, dt));
        clip.start += dt;
        clip.trimStart = (clip.trimStart || 0) + dt * (clip.speed || 1);
        clip.motionOffset = (clip.motionOffset || 0) + dt;
        clip.duration -= dt;
      } else if (edge === 'right') clip.duration = Math.max(0.1, clip.duration + dt);
      else {
        const group = selectedClips();
        dt = Math.max(-Math.min(...group.map((c) => c.start)), dt);
        for (const c of group) c.start += dt;
      }
      finishEdit();
    },
    reorder: (from, to) => {
      const list = root.children;
      if (!list) return;
      const i = list.findIndex((c) => c.id === from),
        j = list.findIndex((c) => c.id === to);
      if (i < 0 || j < 0 || i === j) return;
      commitHistory();
      list.splice(j, 0, list.splice(i, 1)[0]);
      finishEdit();
    },
  });
  const toolbar = mw.querySelector('.motion-toolbar');
  if (toolbar) toolbar.prepend(tabs);
  else $('btn-loop-toggle').before(tabs);
}

function renderAll() {
  renderLeftDrawer();
  renderRightRailAndDrawer();
  timeline.render();
  renderMotionPanel();
  renderStageAndTime();
  updateHistoryButtons();
}

function openModal(title, contentEl) {
  dom.modalTitle.textContent = title;
  dom.modalContent.innerHTML = '';
  dom.modalContent.appendChild(contentEl);
  dom.modalBackdrop.hidden = false;
}

function closeModal() {
  if (state.captureRecorder && state.captureRecorder.state === 'recording') {
    state.captureCancelled = true;
    try { state.captureRecorder.stop(); } catch {}
  }
  state.captureRecorder = null;
  if (state.activeStream) {
    state.activeStream.getTracks().forEach((t) => t.stop());
    state.activeStream = null;
  }
  dom.modalBackdrop.hidden = true;
}

function openProjectsModal() {
  if (!$('ramu-app').hidden) saveProject(state.project);
  const page = $('projects-home');
  const wrap = document.createElement('div');
  wrap.className = 'home-page-content';
  const enterEditor = () => {
    page.hidden = true;
    $('ramu-app').hidden = false;
    syncHeaderFromProject();
    syncViewportAspectRatio();
    renderAll();
  };
  const topRow = document.createElement('div');
  topRow.className='home-actions';
  topRow.innerHTML = `
    <button type="button" class="primary-btn" id="proj-new">＋ Create new video</button>
    <button type="button" class="ghost-btn" id="proj-export-json">Export current project</button>
  `;
  topRow.querySelector('#proj-new').addEventListener('click', () => {
    state.rootId=null;state.multi.clear();state.key=null;motionRecorder.stop();state.workspaceMode='timeline';
    state.project = createEmptyProject();
    state.selectedClipId = null;
    state.currentTime = 0;
    history.clear();
    saveProject(state.project);
    enterEditor();
  });
  topRow.querySelector('#proj-export-json').addEventListener('click', () => {
    const clean = { ...state.project, mediaLibrary: state.project.mediaLibrary.map(({ objectUrl, element, thumbnailUrl, filmstrip, ...rest }) => rest) };
    const blob = new Blob([JSON.stringify(clean, null, 2)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `${(state.project.title || 'ramu-project').replace(INVALID_TITLE_RE, '_')}.ramu.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  });

  const brand = document.createElement('div');
  brand.className = 'home-page-brand';
  brand.innerHTML = '<img src="assets/images/favicon.svg" alt="" width="30" height="30"><span>Ramu Editor</span>';
  const welcome = document.createElement('section');
  welcome.className = 'home-welcome';
  welcome.innerHTML = '<p class="home-eyebrow">YOUR CREATIVE WORKSPACE</p><h1>What will you create today?</h1><p>Pick up where you left off, or start a fresh video project.</p>';
  const section=document.createElement('section');section.className='home-recent';section.innerHTML='<div class="home-section-head"><div><p class="home-eyebrow">YOUR WORK</p><h2>Recent projects</h2></div><input id="home-search" placeholder="Search projects" aria-label="Search projects"></div>';
  const list = document.createElement('div');list.className='home-project-grid';
  for (const item of listSavedProjects()) {
    const row = document.createElement('div');
    row.className = 'home-project-card';
    const preview = document.createElement('div');
    preview.className = 'home-preview';
    preview.innerHTML = '<span class="home-thumb">▶</span>';
    const info = document.createElement('div');
    info.className = 'home-card-info';
    const title = document.createElement('strong');
    title.textContent = item.title || 'Untitled video';
    const metadata = document.createElement('span');
    metadata.className = 'visual-tile-label';
    metadata.textContent = `${item.aspectRatio} · ${item.clipCount} clips`;
    info.append(title, metadata);
    const actions = document.createElement('div');
    actions.className = 'home-card-actions';
    actions.innerHTML = '<button type="button" class="ghost-btn open-proj">Open project</button><button type="button" class="ghost-btn del-proj">Delete</button>';
    row.append(preview, info, actions);
    const openBtn = row.querySelector('.open-proj');
    const triggerOpen = async () => {
      if (openBtn.disabled) return;
      openBtn.disabled = true;
      const prevLabel = openBtn.textContent;
      openBtn.textContent = 'Opening…';
      try {
        const loaded = loadProjectById(item.id);
        if (!loaded) {
          showToast('Saved project data was missing or corrupted.', 'error');
          return;
        }
        const inMemoryMap = state.project?.id === item.id
          ? new Map((state.project.mediaLibrary || []).filter((a) => a.element && !a.missingBlob).map((a) => [a.id, a]))
          : new Map();
        const toRestore = [];
        const reused = [];
        for (const meta of (loaded.mediaLibrary || [])) {
          const cachedAsset = inMemoryMap.get(meta.id);
          if (cachedAsset) reused.push(cachedAsset);
          else toRestore.push(meta);
        }
        const restored = toRestore.length ? await restoreLibraryAssets(toRestore, onAssetLateHydrated) : [];
        const byId = new Map([...reused, ...restored].map((a) => [a.id, a]));
        loaded.mediaLibrary = (loaded.mediaLibrary || []).map((m) => byId.get(m.id)).filter(Boolean);

        state.rootId = null;
        state.multi.clear();
        state.key = null;
        motionRecorder.stop();
        state.workspaceMode = 'timeline';
        state.project = loaded;
        state.selectedClipId = null;
        state.currentTime = 0;
        history.clear();
        saveProject(state.project);
        enterEditor();
      } catch (err) {
        showToast(`Could not open project: ${err.message}`, 'error');
      } finally {
        openBtn.disabled = false;
        openBtn.textContent = prevLabel;
      }
    };
    openBtn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      triggerOpen();
    });
    preview.style.cursor = 'pointer';
    preview.addEventListener('click', triggerOpen);
    row.querySelector('.del-proj').addEventListener('click', (ev) => {
      ev.stopPropagation();
      deleteProjectById(item.id);
      openProjectsModal();
    });
    list.appendChild(row);
  }
  const empty = document.createElement('p');
  empty.className = 'home-empty-state';
  empty.textContent = 'Your saved projects will show up here.';
  empty.hidden = list.childElementCount > 0;
  section.append(empty, list);
  const templates=document.createElement('section');templates.className='home-templates';templates.innerHTML='<h2>Start with a format</h2><div class="home-template-grid"></div>';for(const [name,color] of [['YouTube','#3920a5'],['Instagram','#b91aa5'],['Intro & outro','#e57a34'],['Gaming','#541dde'],['Corporate','#294369'],['Slideshows','#7137cc'],['Celebrations','#a62a82'],['Birthday','#c3446c'],['Text overlays','#4836a0']]){const b=document.createElement('button');b.className='home-template';b.innerHTML='<span style="background:'+color+'">✦</span>'+name;b.onclick=()=>{topRow.querySelector('#proj-new').click()};templates.querySelector('.home-template-grid').append(b)}
  const search=section.querySelector('#home-search');search.oninput=()=>list.querySelectorAll('.home-project-card').forEach(c=>c.hidden=!c.textContent.toLowerCase().includes(search.value.toLowerCase()));
  wrap.append(brand, welcome, topRow, templates, section);
  page.replaceChildren(wrap);
  $('modal-card').classList.remove('home-modal');
  $('ramu-app').hidden = true;
  page.hidden = false;
}

function openExportModal() {
  const wrap = document.createElement('div');
  wrap.style.cssText='display:flex;flex-direction:column;gap:12px;';
  const mime = pickSupportedWebmMime();
  const dur = getContentDuration();
  wrap.innerHTML = `
    <p class="visual-tile-label">Fast offline WebCodecs + Web Audio render. Duration: <strong>${dur.toFixed(1)}s</strong></p>
    <div style="display:grid;grid-template-columns:1fr 1fr 1fr;gap:8px;">
      <div><span class="prop-label">Format</span><select class="select-field" id="export-fmt"><option value="mp4" selected>MP4 (H.264)</option><option value="webm">WebM (VP8)</option></select></div>
      <div><span class="prop-label">Resolution</span><select class="select-field" id="export-res"><option value="480">480p</option><option value="720" selected>720p HD</option><option value="1080">1080p Full HD</option></select></div>
      <div><span class="prop-label">Frame rate</span><select class="select-field" id="export-fps"><option value="24">24 fps</option><option value="30" selected>30 fps</option><option value="60">60 fps</option></select></div>
    </div>
    <div class="progress-bar-track"><div class="progress-bar-fill" id="export-progress-bar"></div></div>
    <div class="prop-row">
      <span id="export-status" class="prop-label">Ready to export</span>
      <span style="display:flex;align-items:center;gap:10px;">
        <span id="export-stopwatch" class="prop-label" style="font-variant-numeric:tabular-nums;">⏱ 0:00.0</span>
        <span id="export-pct" class="prop-val" style="font-variant-numeric:tabular-nums;">0%</span>
      </span>
    </div>
    <div style="display:flex;gap:8px;justify-content:flex-end;" id="export-actions">
      <button type="button" class="ghost-btn" id="btn-export-cancel">Close</button>
      <button type="button" class="primary-btn" id="btn-export-start" ${dur <= 0.05 || (mime === null && typeof VideoEncoder === 'undefined') ? 'disabled' : ''}>Export MP4 Video</button>
    </div>
  `;

  let controller = null;
  let stopwatchTimer = null;
  const fmtSel = wrap.querySelector('#export-fmt');
  const bar = wrap.querySelector('#export-progress-bar');
  const statusEl = wrap.querySelector('#export-status');
  const stopwatchEl = wrap.querySelector('#export-stopwatch');
  const pctEl = wrap.querySelector('#export-pct');
  const startBtn = wrap.querySelector('#btn-export-start');
  fmtSel.addEventListener('change', () => {
    startBtn.textContent = fmtSel.value === 'mp4' ? 'Export MP4 Video' : 'Export WebM Video';
  });
  const stopClock = () => {
    if (stopwatchTimer) { clearInterval(stopwatchTimer); stopwatchTimer = null; }
  };
  const fmtElapsed = (ms) => {
    const tenths = Math.max(0, Math.floor(ms / 100));
    const totalSec = Math.floor(tenths / 10);
    const t = tenths % 10;
    const mins = Math.floor(totalSec / 60);
    const secs = totalSec % 60;
    return `⏱ ${mins}:${String(secs).padStart(2, '0')}.${t}`;
  };
  wrap.querySelector('#btn-export-cancel').addEventListener('click', () => { stopClock(); controller?.abort(); closeModal(); });

  startBtn.addEventListener('click', async () => {
    controller = new AbortController();
    startBtn.disabled = true;
    setPlaying(false);
    const tStart = performance.now();
    stopwatchEl.textContent = '⏱ 0:00.0';
    stopClock();
    stopwatchTimer = setInterval(() => {
      if (!document.body.contains(stopwatchEl)) { stopClock(); return; }
      stopwatchEl.textContent = fmtElapsed(performance.now() - tStart);
    }, 100);
    statusEl.textContent = 'Rendering offline frames…';
    try {
      const result = await exportTimelineToVideo({
        project: state.project,
        stageRenderer,
        totalDuration: dur,
        targetHeight: Number(wrap.querySelector('#export-res').value),
        fps: Number(wrap.querySelector('#export-fps').value),
        format: fmtSel.value,
        aspectRatio: ASPECT_RATIOS[state.project.aspectRatio] || ASPECT_RATIOS['16:9'],
        signal: controller.signal,
        onProgress: (p, _t, label) => {
          const pct = Math.round(p * 100);
          bar.style.width = `${pct}%`;
          pctEl.textContent = `${pct}%`;
          if (label) statusEl.textContent = label;
        },
      });
      stopClock();
      const totalElapsedSec = result.elapsedSec || (performance.now() - tStart) / 1000;
      stopwatchEl.textContent = fmtElapsed(totalElapsedSec * 1000);
      const sizeStr = result.blob.size >= 1024 * 1024
        ? `${(result.blob.size / (1024 * 1024)).toFixed(2)} MB`
        : `${(result.blob.size / 1024).toFixed(1)} KB`;
      const speedNote = ` in ${totalElapsedSec.toFixed(1)}s (${(dur / Math.max(0.05, totalElapsedSec)).toFixed(1)}× speed)`;
      const modeTag = result.mode ? ` · ${result.mode}` : '';
      const outExt = result.format === 'mp4' || result.mimeType?.includes('mp4') ? 'mp4' : 'webm';
      statusEl.textContent = `Export complete${speedNote} — ${result.width}×${result.height}, ${sizeStr}${modeTag}`;
      const dlLink = document.createElement('a');
      dlLink.href = URL.createObjectURL(result.blob);
      dlLink.download = `${(state.project.title || 'ramu-video').replace(INVALID_TITLE_RE, '_')}.${outExt}`;
      dlLink.className = 'primary-btn';
      dlLink.textContent = `Download .${outExt}`;
      dlLink.style.textDecoration = 'none';
      wrap.querySelector('#export-actions').appendChild(dlLink);
      showToast('Video export finished!', 'success');
    } catch (err) {
      stopClock();
      if (err.name !== 'AbortError') statusEl.textContent = `Export error: ${err.message}`;
      startBtn.disabled = false;
    }
  });
  openModal('Export Video', wrap);
}

function openRecorderModal(mode, title) {
  const wrap = document.createElement('div');
  wrap.style.cssText = 'display:flex;flex-direction:column;gap:10px;';
  wrap.innerHTML = `
    <video id="rec-preview" autoplay muted playsinline style="width:100%;max-height:240px;background:#090911;border-radius:8px;"></video>
    <p id="rec-status" class="visual-tile-label">Requesting local ${mode} permission…</p>
    <div style="display:flex;justify-content:flex-end;"><button type="button" class="primary-btn" id="rec-stop" disabled>Stop &amp; Save</button></div>
  `;
  openModal(title, wrap);
  const previewEl = wrap.querySelector('#rec-preview');
  const statusEl = wrap.querySelector('#rec-status');
  const stopBtn = wrap.querySelector('#rec-stop');
  state.captureCancelled = false;

  startLocalCapture(mode).then((stream) => {
    state.activeStream = stream;
    previewEl.srcObject = stream;
    const chunks = [];
    const rec = new MediaRecorder(stream);
    state.captureRecorder = rec;
    rec.ondataavailable = (e) => { if (e.data.size > 0) chunks.push(e.data); };
    rec.onstop = async () => {
      if (state.captureCancelled) return;
      const blob = new Blob(chunks, { type: rec.mimeType || 'video/webm' });
      const file = new File([blob], `${mode}-recording-${Date.now()}.webm`, { type: mode === 'audio' ? 'audio/webm' : 'video/webm' });
      const asset = await importLocalFile(file);
      state.project.mediaLibrary.push(asset);
      addAssetToTimeline(asset, mode === 'audio' ? 'audio' : 'video');
      state.captureRecorder = null;
      closeModal();
    };
    rec.start();
    statusEl.textContent = 'Recording locally… Click "Stop & Save" when finished.';
    stopBtn.disabled = false;
    stopBtn.addEventListener('click', () => { stopBtn.disabled = true; rec.stop(); });
  }).catch((err) => { statusEl.textContent = `Capture unavailable: ${err.message}`; });
}

function openShortcutsModal() {
  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <table class="audit-table">
      <thead><tr><th>Shortcut</th><th>Action</th></tr></thead>
      <tbody>
        <tr><td><kbd>Space</kbd></td><td>Play / Pause preview</td></tr>
        <tr><td><kbd>Shift + click</kbd></td><td>Toggle a clip in the selection</td></tr>
        <tr><td><kbd>Ctrl + J</kbd></td><td>Join selected clips</td></tr>
        <tr><td><kbd>Double-click</kbd></td><td>Open clip keyframes or a compound timeline</td></tr>
        <tr><td><kbd>Ctrl + X / C / V</kbd></td><td>Cut, copy or paste clips</td></tr>
        <tr><td><kbd>S</kbd></td><td>Split selected clip at playhead</td></tr>
        <tr><td><kbd>Ctrl + Z</kbd> / <kbd>Ctrl + Y</kbd></td><td>Undo / Redo</td></tr>
        <tr><td><kbd>Ctrl + D</kbd></td><td>Duplicate selected clip</td></tr>
        <tr><td><kbd>Delete</kbd></td><td>Delete selected clip</td></tr>
        <tr><td><kbd>←</kbd> / <kbd>→</kbd></td><td>Step backward / forward 1s</td></tr>
      </tbody>
    </table>
  `;
  openModal('Keyboard Shortcuts', wrap);
}

function openDiagnosticsModal() {
  const diag = collectDiagnostics();
  const wrap = document.createElement('div');
  wrap.className='projects-home';
  wrap.innerHTML = `
    <table class="audit-table">
      <tbody>
        ${diag.capabilities.map((c) => `<tr><td><strong>${c.name}</strong></td><td><span class="audit-badge ${c.ok ? 'ok' : 'missing'}">${c.ok ? 'Ready' : 'Unavailable'}</span></td><td>${c.detail}</td></tr>`).join('')}
      </tbody>
    </table>
    <table class="audit-table">
      <tbody>
        ${diag.unavailableDependencies.map((d) => `<tr><td><strong>${d.area}</strong></td><td><span class="audit-badge ${d.status}">${d.status === 'auth' ? 'Auth Gated' : 'Missing'}</span></td><td>${d.detail}<br><em>Local alternative: ${d.alternative}</em></td></tr>`).join('')}
      </tbody>
    </table>
    <div style="display:flex;justify-content:space-between;align-items:center;">
      <span class="visual-tile-label">Preserved original shell (un-bypassed):</span>
      <a href="legacy/clipchamp-shell.html" target="_blank" rel="noopener" class="ghost-btn" style="text-decoration:none;">Open Original Clipchamp Shell ↗</a>
    </div>
  `;
  openModal('Local Studio Audit', wrap);
}

function bindEvents() {
  dom.titleInput.addEventListener('input', () => {
    const cleaned = dom.titleInput.value.replace(INVALID_TITLE_RE, '');
    if (cleaned !== dom.titleInput.value) dom.titleInput.value = cleaned;
    state.project.title = cleaned || 'Untitled video';
    scheduleSave();
  });

  dom.btnUndo.addEventListener('click', () => applySnapshot(history.undo(state.project)));
  dom.btnRedo.addEventListener('click', () => applySnapshot(history.redo(state.project)));
  $('btn-center-selected').addEventListener('click', centerSelectedClip);
  $('btn-app-menu').addEventListener('click', openProjectsModal);
  $('btn-brand-home').addEventListener('click', openProjectsModal);
  $('btn-projects-home').addEventListener('click', openProjectsModal);
  $('btn-profile-projects').addEventListener('click', openProjectsModal);
  $('btn-add-track').addEventListener('click', () => addTimelineTrack('video'));
  $('btn-shortcuts').addEventListener('click', openShortcutsModal);
  $('btn-diagnostics').addEventListener('click', openDiagnosticsModal);
  $('btn-export').addEventListener('click', openExportModal);
  $('btn-share-json').addEventListener('click', openProjectsModal);
  dom.modalClose.addEventListener('click', closeModal);
  dom.modalBackdrop.addEventListener('click', (e) => { if (e.target === dom.modalBackdrop) closeModal(); });

  $('btn-size-menu').addEventListener('click', (e) => {
    e.stopPropagation();
    const pop = $('size-popover');
    if (pop.hidden) renderSizePopover();
    pop.hidden = !pop.hidden;
  });
  $('btn-bg-swatch').addEventListener('click', () => $('stage-bg-picker').click());
  $('stage-bg-picker').addEventListener('input', (e) => {
    state.project.backgroundColor = e.target.value;
    syncHeaderFromProject();
    renderStageAndTime();
    scheduleSave();
  });
  $('btn-quick-captions').addEventListener('click', () => {
    state.activeRightTab = state.activeRightTab === 'captions' ? null : 'captions';
    renderRightRailAndDrawer();
    syncViewportAspectRatio();
  });
  $('btn-quick-crop').addEventListener('click', () => {
    state.activeRightTab = state.activeRightTab === 'crop' ? null : 'crop';
    renderRightRailAndDrawer();
    syncViewportAspectRatio();
  });
  $('btn-fullscreen-stage').addEventListener('click', () => {
    const frame = $('stage-canvas-frame');
    const request = document.fullscreenElement
      ? document.exitFullscreen?.()
      : frame.requestFullscreen?.();
    if (request) request.catch((error) => showToast(`Could not change fullscreen mode: ${error.message}`, 'error'));
    else showToast('Fullscreen mode is not available in this browser', 'error');
  });
  $('fullscreen-play-toggle').addEventListener('click', () => setPlaying(!state.isPlaying));
  $('fullscreen-exit').addEventListener('click', () => {
    document.exitFullscreen()?.catch((error) => showToast(`Could not exit fullscreen: ${error.message}`, 'error'));
  });
  $('fullscreen-scrubber').addEventListener('input', (event) => {
    if (state.isPlaying) setPlaying(false);
    seekTo(Number(event.currentTarget.value));
  });
  document.addEventListener('fullscreenchange', () => {
    syncFullscreenStageLayout();
    renderStageAndTime();
  });
  window.addEventListener('resize', () => {
    if (document.fullscreenElement === $('stage-canvas-frame')) syncFullscreenStageLayout();
  });

  document.querySelectorAll('.left-rail-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.left-rail-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      state.activeLeftTab = btn.dataset.tab;
      state.leftDrawerCollapsed = false;
      $('content-drawer').classList.remove('collapsed');
      $('btn-expand-drawer').hidden = true;
      renderLeftDrawer();
      syncViewportAspectRatio();
    });
  });

  $('btn-collapse-drawer').addEventListener('click', () => {
    state.leftDrawerCollapsed = true;
    $('content-drawer').classList.add('collapsed');
    $('btn-expand-drawer').hidden = false;
    syncViewportAspectRatio();
  });
  $('btn-expand-drawer').addEventListener('click', () => {
    state.leftDrawerCollapsed = false;
    $('content-drawer').classList.remove('collapsed');
    $('btn-expand-drawer').hidden = true;
    syncViewportAspectRatio();
  });
  $('btn-close-right-drawer').addEventListener('click', () => {
    state.activeRightTab = null;
    renderRightRailAndDrawer();
    syncViewportAspectRatio();
  });

  dom.fileInput.addEventListener('change', () => {
    handleFilesImported(dom.fileInput.files);
    dom.fileInput.value = '';
  });

  dom.btnPlayPause.addEventListener('click', () => setPlaying(!state.isPlaying));
  $('btn-jump-start').addEventListener('click', () => { setPlaying(false); seekTo(0, { autoScroll: true }); });
  $('btn-step-back').addEventListener('click', () => seekTo(state.currentTime - 5, { autoScroll: true }));
  $('btn-step-forward').addEventListener('click', () => seekTo(state.currentTime + 5, { autoScroll: true }));

  dom.stageCanvas.addEventListener('pointerdown', (ev) => {
    const rect = dom.stageViewport.getBoundingClientRect();
    if (!rect.width || !rect.height) return;
    const clickX = ((ev.clientX - rect.left) / rect.width) * 100;
    const clickY = ((ev.clientY - rect.top) / rect.height) * 100;
    const t = state.currentTime;
    const trackOrder = state.project.trackOrder || ['text', 'overlay', 'video', 'audio'];
    let hit = null;
    for (const trackId of trackOrder) {
      if (trackId.startsWith('audio') || state.project.tracks?.[trackId]?.hidden) continue;
      const clips = state.project.clips.filter((c) => c.track === trackId && t >= c.start && t < c.start + c.duration);
      for (let i = clips.length - 1; i >= 0; i -= 1) {
        const c = clips[i];
        const m = computeStageBoxMetrics(c, false);
        const boxCenterX = m.cx + m.alignOffsetX;
        const dx = clickX - boxCenterX;
        const dy = clickY - m.cy;
        const rad = (-m.rotation * Math.PI) / 180;
        const lx = dx * Math.cos(rad) - dy * Math.sin(rad);
        const ly = dx * Math.sin(rad) + dy * Math.cos(rad);
        if (Math.abs(lx) <= m.wPct / 2 + 3 && Math.abs(ly) <= m.hPct / 2 + 3) {
          hit = c;
          break;
        }
      }
      if (hit) break;
    }
    if (hit) {
      choose(hit);
      if (hit.text || hit.track.startsWith('text')) state.activeRightTab = 'text';
      renderLeftDrawer();
      renderRightRailAndDrawer();
      renderStageAndTime();
    }
  });

  dom.stageViewport.addEventListener('dragover', (ev) => {
    const types = Array.from(ev.dataTransfer?.types || []);
    if (types.includes('text/ramu-text-preset') || types.includes('text/ramu-asset-id')) {
      ev.preventDefault();
      ev.dataTransfer.dropEffect = 'copy';
    }
  });
  dom.stageViewport.addEventListener('drop', (ev) => {
    const rect = dom.stageViewport.getBoundingClientRect();
    const dropX = rect.width ? ((ev.clientX - rect.left) / rect.width) * 100 - 50 : 0;
    const dropY = rect.height ? ((ev.clientY - rect.top) / rect.height) * 100 - 50 : 0;
    const textJson = ev.dataTransfer?.getData('text/ramu-text-preset');
    if (textJson) {
      ev.preventDefault();
      try {
        const preset = JSON.parse(textJson);
        addTextClip(preset, { x: +dropX.toFixed(1), y: +dropY.toFixed(1) });
      } catch {}
      return;
    }
    const assetId = ev.dataTransfer?.getData('text/ramu-asset-id');
    if (assetId) {
      const asset = state.project.mediaLibrary.find((a) => a.id === assetId);
      if (!asset) return;
      ev.preventDefault();
      commitHistory();
      const track = asset.type === 'audio' ? 'audio' : (state.project.clips.some((c) => c.track === 'video') ? 'overlay' : 'video');
      const clip = createClipFromAsset(asset, track, state.currentTime);
      if (track !== 'audio') {
        clip.x = +dropX.toFixed(1);
        clip.y = +dropY.toFixed(1);
      }
      insertClip(clip);
      if (!state.activeRightTab) state.activeRightTab = track === 'audio' ? 'audio' : 'colors';
      finishEdit();
    }
  });
  $('btn-loop-toggle').addEventListener('click', (e) => {
    state.loopPlayback = !state.loopPlayback;
    e.currentTarget.classList.toggle('active', state.loopPlayback);
  });
  $('btn-mute-preview').addEventListener('click', () => {
    state.previewMuted = !state.previewMuted;
    $('icon-vol-on').hidden = state.previewMuted;
    $('icon-vol-off').hidden = !state.previewMuted;
    renderStageAndTime();
  });

  dom.btnSplit.addEventListener('click', splitSelectedClip);
  $('btn-split-all').addEventListener('click', splitAllTracksAtPlayhead);
  $('btn-add-marker').addEventListener('click', () => addTimelineMarker('#f7c948'));
  $('btn-voiceover').addEventListener('click', () => openRecorderModal('audio', 'Voiceover Recording'));
  dom.btnDuplicate.addEventListener('click', duplicateSelectedClip);
  dom.btnDeleteClip.addEventListener('click', () => deleteSelectedClip(false));
  $('btn-snap-toggle').addEventListener('click', (e) => {
    state.snapEnabled = !state.snapEnabled;
    e.currentTarget.classList.toggle('active', state.snapEnabled);
  });

  document.querySelectorAll('.workspace-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      if(btn.dataset.workspace==='keyframes'){
        const clip=workspaceRoot() || getSelectedClip();
        if(clip){openWorkspace(clip);return;}
      }
      motionRecorder.stop();
      if(workspaceRoot())choose(clipPath(state.rootId)[0]);
      state.workspaceMode=btn.dataset.workspace;state.rootId=null;state.camera=false;state.key=null;
      finishEdit(false);
      renderMotionPanel();
    });
  });

  $('hidden-lut-input').addEventListener('change', async (ev) => {
    const file = ev.target.files?.[0];
    ev.target.value = '';
    if (!file) return;
    const clip = getSelectedClip();
    if (!clip) { showToast('Select a visual clip before importing a LUT', 'info'); return; }
    try {
      const txt = await file.text();
      const lut = parseCubeLut(txt);
      commitHistory();
      clip.customLut = lut;
      renderAll();
      scheduleSave();
      showToast(`Applied 3D LUT: ${lut.title} (${lut.size}³)`, 'success');
    } catch (err) {
      showToast(`Invalid .cube LUT: ${err.message}`, 'error');
    }
  });

  const setZoom = (val) => {
    state.pxPerSec = Math.max(12, Math.min(160, Number(val)));
    timeline.render();
    renderMotionPanel();
  };
  $('btn-zoom-out').addEventListener('click', () => setZoom(state.pxPerSec - 10));
  $('btn-zoom-in').addEventListener('click', () => setZoom(state.pxPerSec + 10));
  $('btn-zoom-fit').addEventListener('click', () => {
    const dur = Math.max(10, getContentDuration() + 4);
    if(workspaceRoot())return setZoom(($('motion-workspace').clientWidth-196)/workspaceRoot().duration);
    const avail = Math.max(320, $('timeline-scroll').clientWidth - 28);
    setZoom(Math.round(avail / dur));
  });
  $('btn-collapse-timeline').addEventListener('click', () => {
    state.timelineExpanded = !state.timelineExpanded;
    $('timeline-dock').style.height = state.timelineExpanded ? '180px' : '242px';
    syncViewportAspectRatio();
  });

  $('timeline-resizer').addEventListener('pointerdown', (ev) => {
    ev.preventDefault();
    const startY = ev.clientY;
    const dock = $('timeline-dock');
    const startH = dock.getBoundingClientRect().height;
    const onMove = (mEv) => {
      const nextH = Math.max(170, Math.min(window.innerHeight * 0.55, startH + (startY - mEv.clientY)));
      dock.style.height = `${nextH}px`;
      syncViewportAspectRatio();
    };
    const onUp = () => {
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
  });

  $('track-lanes').addEventListener('pointerdown', (ev) => {
    if (ev.target.classList.contains('track-lane')) {
      state.selectedClipId = null;state.multi.clear();
      renderAll();
    }
  });

  window.addEventListener('click', () => {
    $('size-popover').hidden = true;
    $('clip-context-menu').hidden = true;
  });
  window.addEventListener('resize', syncViewportAspectRatio);

  window.addEventListener('keydown', (ev) => {
    const tag = document.activeElement?.tagName;
    if (!dom.modalBackdrop.hidden || tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    const mod=ev.ctrlKey || ev.metaKey, key=ev.key.toLowerCase();
    if(mod && key==='j'){ev.preventDefault();joinSelection();return;}
    if(state.key && state.workspaceMode==='keyframes' && ((mod && key==='d') || key==='delete' || key==='backspace')){
      ev.preventDefault();state.keyAction(key==='d'?'duplicate':'delete');return;
    }
    if(mod && ['x','c','v'].includes(key)){ev.preventDefault();clipClipboard({x:'cut',c:'copy',v:'paste'}[key]);return;}
    if (ev.code === 'Space') { ev.preventDefault(); if(!ev.repeat)setPlaying(!state.isPlaying); }
    else if (key==='s' && !mod) {ev.preventDefault();if(ev.shiftKey)splitAllTracksAtPlayhead();else splitSelectedClip();}
    else if (ev.key === 'Delete' || ev.key === 'Backspace') deleteSelectedClip();
    else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'z') {
      ev.preventDefault();
      applySnapshot(ev.shiftKey ? history.redo(state.project) : history.undo(state.project));
    } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'y') {
      ev.preventDefault();
      applySnapshot(history.redo(state.project));
    } else if ((ev.ctrlKey || ev.metaKey) && ev.key.toLowerCase() === 'd') {
      ev.preventDefault();
      duplicateSelectedClip();
    } else if (ev.key === 'ArrowLeft') seekTo(state.currentTime - 1, { autoScroll: true });
    else if (ev.key === 'ArrowRight') seekTo(state.currentTime + 1, { autoScroll: true });
    else if (ev.key === 'Home') { setPlaying(false); seekTo(0, { autoScroll: true }); }
    else if (ev.key === 'End') { setPlaying(false); seekTo(getContentDuration(), { autoScroll: true }); }
    else if (ev.key === '?') openShortcutsModal();
  });
}

function createAgentBridge() {
  return {
    state,
    getState: () => state,
    getProject: () => state.project,
    setProject: (nextProject) => {
      if (nextProject) state.project = nextProject;
    },
    get timeline() { return timeline; },
    get stageRenderer() { return stageRenderer; },
    history,
    motionRecorder,
    dom,
    ASPECT_RATIOS,
    EFFECTS,
    EFFECT_CATEGORIES,
    EFFECT_MAP,
    FILTERS,
    TRANSITION_PRESETS,
    TRACK_BLEND_MODES,
    TEXT_STYLES,
    STARTER_TEMPLATES,
    ANIMATED_INTRO_TEMPLATES,
    ANIMATED_TEXT_TEMPLATES,
    STARTER_INTROS,
    importLocalFile,
    generateSampleVisualClip,
    generateShapeStickerAsset,
    generateSynthAudioAsset,
    getSoundEffectWavUrl,
    uid,
    copyClip,
    makeCompound,
    restoreChildren,
    setKey,
    parseCubeLut,
    getSelectedClip,
    selectedClips,
    workspaceRoot,
    choose,
    clipPath,
    ownerOf,
    startOf,
    keyTime,
    getContentDuration,
    seekTo,
    setPlaying,
    openLeftTab: (tabId) => {
      document.querySelector(`.left-rail-btn[data-tab="${tabId}"]`)?.click();
    },
    openRightTab: (tabId) => {
      state.activeRightTab = tabId || 'colors';
      renderRightRailAndDrawer();
      syncViewportAspectRatio();
    },
    findNextEndOnTrack,
    createClipFromAsset,
    insertClip,
    addAssetToTimeline,
    addTextClip,
    addElementClip,
    addTimelineTrack,
    applyClipSpeed,
    splitSelectedClip,
    splitAllTracksAtPlayhead,
    duplicateSelectedClip,
    deleteSelectedClip,
    nudgeSelectedClip,
    mergeSelectedWithNextClip,
    freezeFrameSelectedClip,
    deleteTimelineGap,
    addTimelineMarker,
    jumpToMarker,
    detachAudioFromSelectedClip,
    centerSelectedClip,
    joinSelection,
    unjoin,
    openWorkspace,
    applyStarterTemplate,
    commitHistory,
    applySnapshot,
    updateHistoryButtons,
    finishEdit,
    renderAll,
    renderLeftDrawer,
    renderRightRailAndDrawer,
    renderMotionPanel,
    renderStageAndTime,
    syncHeaderFromProject,
    syncViewportAspectRatio,
    scheduleSave,
    saveProject: () => saveProject(state.project),
    showToast,
    openModal,
    closeModal,
    openExportModal,
    openProjectsModal,
    formatTimecode,
    getEffectStack,
    toggleEffectStack,
    audioEngine,
  };
}

async function initApp() {
  Object.assign(dom, {
    titleInput: $('project-title-input'),
    btnUndo: $('btn-undo'),
    btnRedo: $('btn-redo'),
    drawerTitle: $('drawer-title'),
    drawerBody: $('drawer-body'),
    rightDrawer: $('right-drawer'),
    rightDrawerTitle: $('right-drawer-title'),
    rightRail: $('right-rail'),
    propertyBody: $('property-body'),
    stageViewport: $('stage-viewport'),
    stageCanvas: $('stage-canvas'),
    timecodeDisplay: $('timecode-display'),
    btnPlayPause: $('btn-play-pause'),
    iconPlay: $('icon-play'),
    iconPause: $('icon-pause'),
    btnSplit: $('btn-split'),
    btnDuplicate: $('btn-duplicate'),
    btnDeleteClip: $('btn-delete-clip'),
    fileInput: $('hidden-file-input'),
    modalBackdrop: $('modal-backdrop'),
    modalTitle: $('modal-title'),
    modalContent: $('modal-content'),
    modalClose: $('modal-close'),
  });

  const activeId = getActiveProjectId();
  const saved = activeId ? loadProjectById(activeId) : null;
  if (saved) {
    saved.mediaLibrary = await restoreLibraryAssets(saved.mediaLibrary || [], onAssetLateHydrated);
    state.project = saved;
  } else {
    state.project = createEmptyProject('Untitled video', '16:9');
  }

  stageRenderer = new StageRenderer(dom.stageCanvas, () => state, () => {
    if (!state.isPlaying) renderStageAndTime();
  });
  timeline = new TimelineController({
    scrollEl: $('timeline-scroll'),
    wrapEl: $('timeline-canvas-wrap'),
    rulerEl: $('time-ruler'),
    lanesEl: $('track-lanes'),
    playheadEl: $('playhead'),
    snapGuideEl: $('snap-guide'),
    getState: () => state,
    onSeek: (t) => { setPlaying(false); seekTo(t); },
    onSelectClip: (id,extend,preserve) => {
      choose(clipPath(id).at(-1),false,extend,preserve);
      document.querySelectorAll('.timeline-clip').forEach(el=>el.classList.toggle('selected',state.multi.has(el.dataset.clipId)));
      renderLeftDrawer();renderRightRailAndDrawer();renderStageAndTime();
    },
    onOpenClip:openWorkspace,
    onMutateClip: (id, patch) => {
      const clip = clipPath(id).at(-1);
      if (!clip) return;
      Object.assign(clip, patch);
      timeline.render();
      renderStageAndTime();
      scheduleSave();
    },
    onCommitHistory: commitHistory,
    onDropAsset: (assetId, track, dropTime, insertBeforeTrackId) => {
      const asset = state.project.mediaLibrary.find((a) => a.id === assetId);
      if (!asset) return;
      let validTrack = asset.type === 'audio'
        ? (track.startsWith('audio') ? track : 'audio')
        : (track.startsWith('overlay') || track.startsWith('video') ? track : 'video');
      const creatingTrack = Boolean(insertBeforeTrackId);
      if (insertBeforeTrackId) {
        commitHistory();
        const kind = asset.type === 'audio' ? 'audio' : 'video';
        validTrack = addTimelineTrack(kind, insertBeforeTrackId, { recordHistory: false, refresh: false });
      }
      addAssetToTimeline(asset, validTrack, dropTime, !creatingTrack);
    },
    onDropTextPreset: (preset, track, dropTime, insertBeforeTrackId) => {
      let validTrack = track.startsWith('text') || track.startsWith('overlay') ? track : 'text';
      if (insertBeforeTrackId) {
        validTrack = addTimelineTrack('text', insertBeforeTrackId, { recordHistory: false, refresh: false });
      }
      addTextClip(preset, { track: validTrack, start: dropTime });
    },
    onCreateTrack: (kind, beforeTrackId) =>
      addTimelineTrack(kind, beforeTrackId, { recordHistory: false, refresh: false }),
    onContextMenu: showContextMenu,
    onCutTransitionClick: () => {
      document.querySelector('.left-rail-btn[data-tab="transitions"]')?.click();
    },
    onDeleteGap: deleteTimelineGap,
    onMarkerClick: (m) => { setPlaying(false); seekTo(m.time); },
  });

  bindEvents();
  syncHeaderFromProject();
  syncViewportAspectRatio();
  renderAll();
  initAgentMode(createAgentBridge());

  const loader = $('app-loader');
  const animation = loader.querySelector('video');
  const showHome = () => openProjectsModal();
  const hideLoader = () => {
    const elapsed = performance.now() - window.__loaderStartedAt;
    setTimeout(() => {
      loader.classList.add('fade-out');
      document.documentElement.classList.remove('async-loader-show-spinner');
      setTimeout(() => { loader.hidden = true; showHome(); }, 280);
    }, Math.max(0, 4270 - elapsed));
  };
  if (animation.readyState >= 1 && animation.duration >= 4.27) hideLoader();
  else animation.addEventListener('loadedmetadata', hideLoader, { once: true });
  animation.play().catch(() => {});
}

window.addEventListener('DOMContentLoaded', () => {
  window.__loaderStartedAt = performance.now();
  initApp().catch((err) => {
    console.error('Ramu Editor initialization error:', err);
    $('loader-status').textContent = `Initialization error: ${err.message}`;
  });
});
