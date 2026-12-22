/**
 * Local project persistence and undo/redo state management for Ramu Editor.
 * Stores project metadata in localStorage and binary media assets in IndexedDB.
 */

export const ASPECT_RATIOS = {
  '16:9': { label: 'Widescreen (16:9)', width: 1280, height: 720 },
  '9:16': { label: 'Portrait (9:16)', width: 720, height: 1280 },
  '1:1': { label: 'Square (1:1)', width: 1080, height: 1080 },
  '4:5': { label: 'Social (4:5)', width: 864, height: 1080 },
  '4:3': { label: 'Classic (4:3)', width: 1080, height: 810 },
  '21:9': { label: 'Cinematic (21:9)', width: 1680, height: 720 },
  '2:3': { label: 'Vertical (2:3)', width: 720, height: 1080 },
};

const DB_NAME = 'ramu_editor_db';
const DB_VERSION = 1;
const STORE_MEDIA = 'media_blobs';
const INDEX_KEY = 'ramu_editor_projects_index_v1';
const ACTIVE_KEY = 'ramu_editor_active_project_v1';
const PROJECT_PREFIX = 'ramu_editor_project_v1_';

let dbPromise = null;

function openDb() {
  if (dbPromise) return dbPromise;
  dbPromise = new Promise((resolve) => {
    if (!('indexedDB' in window)) {
      resolve(null);
      return;
    }
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_MEDIA)) {
        db.createObjectStore(STORE_MEDIA, { keyPath: 'id' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => resolve(null);
  });
  return dbPromise;
}

export async function saveMediaBlob(id, blob, meta = {}) {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => { if (!settled) { settled = true; resolve(val); } };
    const timer = setTimeout(() => done(false), 15000);
    try {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      tx.objectStore(STORE_MEDIA).put({ id, blob, meta, savedAt: Date.now() });
      tx.oncomplete = () => { clearTimeout(timer); done(true); };
      tx.onerror = () => { clearTimeout(timer); done(false); };
      tx.onabort = () => { clearTimeout(timer); done(false); };
    } catch {
      clearTimeout(timer);
      done(false);
    }
  });
}

export async function loadMediaBlob(id) {
  const db = await openDb();
  if (!db) return null;
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => { if (!settled) { settled = true; resolve(val); } };
    const timer = setTimeout(() => done(null), 5000);
    try {
      const tx = db.transaction(STORE_MEDIA, 'readonly');
      const req = tx.objectStore(STORE_MEDIA).get(id);
      req.onsuccess = () => { clearTimeout(timer); done(req.result || null); };
      req.onerror = () => { clearTimeout(timer); done(null); };
      tx.onabort = () => { clearTimeout(timer); done(null); };
    } catch {
      clearTimeout(timer);
      done(null);
    }
  });
}

export async function deleteMediaBlob(id) {
  const db = await openDb();
  if (!db) return false;
  return new Promise((resolve) => {
    let settled = false;
    const done = (val) => { if (!settled) { settled = true; resolve(val); } };
    try {
      const tx = db.transaction(STORE_MEDIA, 'readwrite');
      tx.objectStore(STORE_MEDIA).delete(id);
      tx.oncomplete = () => done(true);
      tx.onerror = () => done(false);
      tx.onabort = () => done(false);
    } catch {
      done(false);
    }
  });
}

export function createEmptyProject(title = 'Untitled video', aspectRatio = '16:9') {
  const id = `proj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  return {
    id,
    title,
    aspectRatio,
    backgroundColor: '#090911',
    updatedAt: Date.now(),
    trackOrder: ['text', 'overlay', 'video', 'audio'],
    tracks: {
      text: { id: 'text', label: 'Text', kind: 'text', muted: false, hidden: false, locked: false, blendMode: 'source-over' },
      overlay: { id: 'overlay', label: 'Overlay', kind: 'video', muted: false, hidden: false, locked: false, blendMode: 'source-over' },
      video: { id: 'video', label: 'Video 1', kind: 'video', muted: false, hidden: false, locked: false, blendMode: 'source-over' },
      audio: { id: 'audio', label: 'Audio 1', kind: 'audio', muted: false, hidden: false, locked: false, blendMode: 'source-over' },
    },
    markers: [],
    notes: '',
    customFilterPresets: [],
    mediaLibrary: [],
    clips: [],
  };
}

export function listSavedProjects() {
  try {
    const raw = localStorage.getItem(INDEX_KEY);
    const list = raw ? JSON.parse(raw) : [];
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

export function getActiveProjectId() {
  try {
    return localStorage.getItem(ACTIVE_KEY);
  } catch {
    return null;
  }
}

export function loadProjectById(id) {
  try {
    const raw = localStorage.getItem(`${PROJECT_PREFIX}${id}`);
    if (!raw) return null;
    const project = JSON.parse(raw);
    function upgradeKeys(clip) {
      for (const keys of Object.values(clip.keyframes || {})) {
        for (const key of keys) {
          if (key.time === undefined && Number.isFinite(key.t)) {
            key.time = key.t;
            key.value = key.v;
            key.interp = key.interp === 'bezier' ? 'Custom Bézier' : key.interp === 'linear' ? 'Linear' : 'Smooth';
            if (key.p1 && key.p2) key.bezier = {p1x:key.p1.x,p1y:key.p1.y,p2x:key.p2.x,p2y:key.p2.y};
          }
        }
      }
      clip.children?.forEach(upgradeKeys);
    }
    project.clips?.forEach(upgradeKeys);
    return project;
  } catch {
    return null;
  }
}

export function saveProject(project) {
  project.updatedAt = Date.now();
  const serializable = {
    ...project,
    mediaLibrary: project.mediaLibrary.map(({ objectUrl, element, thumbnailUrl, blob, ...rest }) => rest),
  };
  try {
    localStorage.setItem(`${PROJECT_PREFIX}${project.id}`, JSON.stringify(serializable));
    localStorage.setItem(ACTIVE_KEY, project.id);
    const index = listSavedProjects().filter((item) => item.id !== project.id);
    index.unshift({
      id: project.id,
      title: project.title,
      aspectRatio: project.aspectRatio,
      clipCount: project.clips.length,
      updatedAt: project.updatedAt,
    });
    localStorage.setItem(INDEX_KEY, JSON.stringify(index.slice(0, 30)));
    return true;
  } catch {
    return false;
  }
}

export function deleteProjectById(id) {
  try {
    localStorage.removeItem(`${PROJECT_PREFIX}${id}`);
    const next = listSavedProjects().filter((item) => item.id !== id);
    localStorage.setItem(INDEX_KEY, JSON.stringify(next));
    if (getActiveProjectId() === id) {
      localStorage.removeItem(ACTIVE_KEY);
    }
  } catch {
    // Ignore storage errors in restricted modes
  }
}

export class HistoryManager {
  constructor(limit = 40) {
    this.limit = limit;
    this.undoStack = [];
    this.redoStack = [];
  }

  snapshot(project) {
    return JSON.stringify({
      title: project.title,
      aspectRatio: project.aspectRatio,
      backgroundColor: project.backgroundColor,
      trackOrder: project.trackOrder,
      tracks: project.tracks,
      markers: project.markers,
      notes: project.notes,
      clips: project.clips,
    });
  }

  push(project) {
    const snap = this.snapshot(project);
    if (this.undoStack[this.undoStack.length - 1] === snap) return;
    this.undoStack.push(snap);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
  }

  canUndo() {
    return this.undoStack.length > 0;
  }

  canRedo() {
    return this.redoStack.length > 0;
  }

  undo(currentProject) {
    if (!this.canUndo()) return null;
    this.redoStack.push(this.snapshot(currentProject));
    return JSON.parse(this.undoStack.pop());
  }

  redo(currentProject) {
    if (!this.canRedo()) return null;
    this.undoStack.push(this.snapshot(currentProject));
    return JSON.parse(this.redoStack.pop());
  }

  clear() {
    this.undoStack = [];
    this.redoStack = [];
  }
}
