// Compound children use source-local seconds. Only the container moves on the parent timeline.
import { evaluateKeyframes } from './animations-engine.js';

export const motionProperties = {
  x: ['Position X', 0, 1],
  y: ['Position Y', 0, 1],
  scale: ['Scale', 1, 0.01],
  rotation: ['Rotation', 0, 1],
  opacity: ['Opacity', 1, 0.01],
  volume: ['Volume', 1, 0.01],
  effectIntensity: ['Effect intensity', 50, 1],
  effectSpeed: ['Effect speed', 50, 1],
  effectAngle: ['Effect angle', 12, 1],
  chromaThreshold: ['Chroma threshold', 35, 1],
  bwThreshold: ['Removal threshold', 28, 1],
  filterIntensity: ['Filter intensity', 100, 1],
  exposure: ['Exposure', 100, 1],
  contrast: ['Contrast', 100, 1],
  saturation: ['Saturation', 100, 1],
  z: ['Layer depth', 0, 1],
  cameraX: ['Camera X', 0, 1],
  cameraY: ['Camera Y', 0, 1],
  cameraZ: ['Camera Z (Dolly)', 0, 1],
  zoom: ['Zoom', 1, 0.01],
  cameraPitch: ['Camera pitch', 0, 1],
  cameraYaw: ['Camera yaw', 0, 1],
  roll: ['Camera roll', 0, 1],
  focus: ['Focus blur (px)', 0, 0.1],
};
export const cameraProps = ['cameraX', 'cameraY', 'cameraZ', 'cameraPitch', 'cameraYaw', 'roll', 'zoom', 'focus'];
export function motionTime(clip, time) {
  return time - clip.start + (clip.motionOffset || 0);
}
export function valueAt(clip, prop, time) {
  const base = prop === 'scale' ? (clip.scale ?? 100) / 100 : (clip[prop] ?? motionProperties[prop][1]);
  return evaluateKeyframes(clip.keyframes?.[prop], time, base);
}
export function setKey(clip, prop, time, value) {
  clip.keyframes ??= {};
  const keys = (clip.keyframes[prop] ??= []);
  const t = Math.round(time * 1000) / 1000;
  const existing = keys.find((k) => Math.abs(k.time - t) < 0.001);
  if (existing) existing.value = value;
  else keys.push({ time: t, value, interp: 'Smooth', easeDir: 'Ease In-Out' });
  keys.sort((a, b) => a.time - b.time);
}
export function copyClip(clip, uid) {
  const copy = structuredClone(clip);
  function identify(c) {
    c.id = uid('clip');
    c.children?.forEach(identify);
  }
  identify(copy);
  return copy;
}
export function makeCompound(project, clips, uid) {
  const start = Math.min(...clips.map((c) => c.start));
  const duration = Math.max(...clips.map((c) => c.start + c.duration)) - start;
  const track = uid('compound');
  const ordered = clips
    .slice()
    .sort(
      (a, b) =>
        project.trackOrder.indexOf(a.track) - project.trackOrder.indexOf(b.track) ||
        project.clips.indexOf(b) - project.clips.indexOf(a),
    );
  const children = ordered.map((c) => ({
    ...c,
    start: c.start - start,
    sourceTrack: c.track,
    sourceIndex: project.clips.indexOf(c),
    sourceTrackMeta: structuredClone(project.tracks[c.track] || {}),
  }));
  project.trackOrder.unshift(track);
  project.tracks[track] = { id: track, label: 'Compound', kind: 'video' };
  const compound = {
    id: uid('clip'),
    mediaType: 'compound',
    label: 'Compound clip',
    track,
    start,
    duration,
    sourceDuration: duration,
    trimStart: 0,
    children,
  };
  project.clips = project.clips.filter((c) => !clips.includes(c));
  project.clips.push(compound);
  return compound;
}
export function restoreChildren(project, compound) {
  const offset = compound.trimStart || 0;
  const restored = [];
  for (const child of [...compound.children].reverse()) {
    const from = Math.max(offset, child.start);
    const to = Math.min(offset + compound.duration, child.start + child.duration);
    if (to <= from) continue;
    const cut = from - child.start;
    const { sourceTrackMeta, sourceTrack, sourceIndex, ...c } = child;
    c.start = compound.start + from - offset;
    c.duration = to - from;
    c.trimStart = (c.trimStart || 0) + cut * (c.speed || 1);
    c.motionOffset = (c.motionOffset || 0) + cut;
    c.track = sourceTrack || c.track;
    if (!project.trackOrder.includes(c.track)) {
      project.trackOrder.push(c.track);
      project.tracks[c.track] = sourceTrackMeta || { id: c.track, kind: 'video' };
    }
    restored.push(c);
  }
  project.clips = project.clips.filter((c) => c !== compound);
  const indexOf = new Map(compound.children.map((c) => [c.id, c.sourceIndex]));
  for (const c of restored
    .slice()
    .sort((a, b) => (indexOf.get(a.id) ?? Infinity) - (indexOf.get(b.id) ?? Infinity))) {
    project.clips.splice(indexOf.get(c.id) ?? project.clips.length, 0, c);
  }
  if (!project.clips.some((c) => c.track === compound.track)) {
    project.trackOrder = project.trackOrder.filter((t) => t !== compound.track);
    delete project.tracks[compound.track];
  }
  return restored;
}
