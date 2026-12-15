/**
 * Browser capability checks and honest dependency audit comparing
 * Ramu Editor's local functionality against the scraped Clipchamp shell.
 */

import { pickSupportedWebmMime } from './export-engine.js';

export function collectDiagnostics() {
  const ua = navigator.userAgent || '';
  const hasWebmExport = pickSupportedWebmMime() !== null;
  const hasIndexedDb = 'indexedDB' in window;
  const hasAudioCtx = 'AudioContext' in window || 'webkitAudioContext' in window;
  const hasMediaDevices = Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia);
  const hasDisplayCapture = Boolean(navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia);
  const hasWebCodecs = 'VideoEncoder' in window && 'VideoDecoder' in window;

  return {
    capabilities: [
      { name: 'User Agent', ok: true, detail: ua },
      { name: 'IndexedDB & LocalStorage', ok: hasIndexedDb, detail: hasIndexedDb ? 'Available for offline project & media persistence' : 'Unavailable' },
      { name: 'HTML5 Canvas + WebM Export', ok: hasWebmExport, detail: hasWebmExport ? `Supported (${pickSupportedWebmMime() || 'video/webm'})` : 'MediaRecorder unavailable' },
      { name: 'Web Audio API', ok: hasAudioCtx, detail: hasAudioCtx ? 'Available for procedural WAV synthesis & playback' : 'Unavailable' },
      { name: 'Camera / Mic Capture', ok: hasMediaDevices, detail: hasMediaDevices ? 'MediaDevices API present (requires hardware + permission)' : 'Unavailable' },
      { name: 'Screen Capture', ok: hasDisplayCapture, detail: hasDisplayCapture ? 'getDisplayMedia present' : 'Unavailable' },
      { name: 'WebCodecs API', ok: hasWebCodecs, detail: hasWebCodecs ? 'Present' : 'Not detected' },
    ],
    preservedAssets: [
      'static/js/runtime.09e8c4cf.js (Rspack module & chunk loader)',
      'static/js/frameworks.d12c4b1b.js (React / ReactDOM / Router)',
      'static/js/locale-en-US.cfa5310b.js (English locale dictionary)',
      'static/js/main.bc692ab1.js (Original Clipchamp bootstrap/auth/router shell)',
      'static/js/browser-guard.342fce7.js (Browser version guard)',
      'static/css/main.fdcbcb95.css + 32 Segoe UI / Segoe UI Variable fonts',
      'assets/videos/animated-logo-{dark,light}.{webm,mov} (Startup animations)',
      'legacy/clipchamp-shell.html (Original HTML shell with fixed local paths, auth un-bypassed)',
    ],
    unavailableDependencies: [
      {
        area: '188 Lazy UI Chunks & 3 CSS Chunks',
        status: 'missing',
        detail: 'Route bundles for /consumer/home, /consumer/editor, ExportDialog, SettingsDialog, clipchampstage, @onecamera/core-v3, and chunk CSS were not included in the scraped archive.',
        alternative: 'Implemented independent local Ramu Editor UI (stage, multi-track timeline, properties, export).',
      },
      {
        area: 'Service Worker & WASM Workers (52 files)',
        status: 'missing',
        detail: 'service-worker.js, chunk 73453 (enhanced worker), ffmpeg_wasm*.wasm, c2pa_bg*.wasm, ort-wasm*.wasm, supermix/verse WASM, and static media previews are absent.',
        alternative: 'Replaced with browser-native Canvas 2D compositor, Web Audio WAV synth, and MediaRecorder WebM export.',
      },
      {
        area: 'Microsoft 1P Auth & Licensing / Entitlements',
        status: 'auth',
        detail: 'MSAL login (login.microsoftonline.com), authenticatedRouteGuard, and plan entitlements remain un-bypassed in the preserved Clipchamp bundle.',
        alternative: 'No auth/license bypass attempted. Ramu Editor runs independently as a local-only editor.',
      },
      {
        area: 'Cloud APIs (ECS, Content Repo, OneDrive, Augloop, OneDS)',
        status: 'missing',
        detail: 'Remote endpoints (app.clipchamp.com, content.clipchamp.com, ecs.office.com, graph.microsoft.com, my.microsoftpersonalcontent.com) are unreachable/unauthenticated offline.',
        alternative: 'Replaced cloud storage & stock with IndexedDB persistence, local file import, and procedural demo templates/audio.',
      },
    ],
  };
}
