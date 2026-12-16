# Ramu Editor (`ramu_editor`)

A clean, locally runnable frontend video editor built from the audited clone directory, pairing preserved static fonts/animations/bundles with independent browser-native editing engines.

## Quick Start

```bash
./start.sh
# or with custom port:
PORT=8080 ./start.sh --open
```

Then open `http://127.0.0.1:4173/`.

## Directory Structure

- `index.html` — Root entry point for **Ramu Editor**
- `start.sh` / `server.mjs` — Local static server with HTTP Range (`206`) video seeking & proper MIME types
- `css/ramu-editor.css` — Fluent-inspired dark studio styles matching the preserved design tokens
- `js/` — Independent local editor modules:
  - `app.js` — Workspace controller, undo/redo, keyboard shortcuts, modals
  - `project-store.js` — `localStorage` project index + `IndexedDB` binary media store
  - `media-engine.js` — Local file import, procedural sample card & WAV synth generators, `MediaDevices` capture
  - `stage-renderer.js` — Canvas 2D compositor, transforms, filters, transitions, text animations, media sync
  - `timeline.js` — Multi-track timeline (`T1`, `V2`, `V1`, `A1`), playhead scrubber, magnetic snap, trim handles
  - `export-engine.js` — Client-side `Canvas.captureStream` + `MediaRecorder` WebM export
  - `diagnostics.js` — Browser capability & missing Clipchamp dependency audit
- `assets/` — Custom Ramu Editor `favicon.svg`, preserved `clipchamp-favicon.svg`, and preserved animated loader videos (`animated-logo-*.webm|mov`)
- `static/` — Preserved original CSS reset + 32 Segoe UI / Segoe UI Variable fonts + original Rspack JS bundles (`runtime`, `frameworks`, `locale-en-US`, `main`, `browser-guard`)
- `legacy/clipchamp-shell.html` — Preserved original Clipchamp entry HTML with fixed local paths (authentication & licensing **not** bypassed)
- `_backup/original-clone-backup.tar.gz` — Complete pre-cleanup archive of the original 45 files

## Local vs. Unavailable Features

### Working Locally in Ramu Editor
- Local video/audio/image drag-and-drop and file picker import
- Procedural demo visual cards & synthesized local WAV audio clips
- Multi-track timeline (`T1`, `V2`, `V1`, `A1`) with drag-move, magnetic snapping, edge trimming, split, duplicate, detach audio, undo/redo
- Live HTML5 Canvas stage preview, aspect ratio switching (`16:9`, `9:16`, `1:1`, `4:5`, `4:3`, `21:9`, `2:3`), on-stage drag positioning
- Color adjustments, filter presets, transitions, fade in/out, playback speed, and animated text overlays
- Client-side WebM video export (`MediaRecorder`)
- Local project save/load/delete/JSON export (`IndexedDB` + `localStorage`)
- Camera/Mic/Screen recording (when hardware & browser permissions are available)

### Unavailable from Original Clipchamp Clone (Not Bypassed)
- **188 lazy JS chunks & 3 CSS chunks**: `/consumer/home`, `/consumer/editor`, `ExportDialog`, `SettingsDialog`, `clipchampstage`, `@onecamera/core-v3`, etc. were absent from the scraped site.
- **Service Worker & 52 WASM/worker/media assets**: `service-worker.js`, `73453` enhanced worker, `ffmpeg_wasm`, `ort-wasm`, `c2pa_bg`, `supermix`/`verse` WASM, and static media previews are missing (so MP4 WASM transcoding and AI tools like auto-captions/upscaling are unavailable).
- **Microsoft 1P Auth (MSAL) & Cloud Backends**: `login.microsoftonline.com`, `app.clipchamp.com`, `ecs.office.com`, OneDrive/Graph API, Content Repo, and Augloop require live cloud credentials and are not bypassed.
