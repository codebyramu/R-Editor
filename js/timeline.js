/**
 * Multi-track timeline UI controller matching Clipchamp's visual layout:
 * - Dynamic tracks (add/remove/reorder, Lock, Mute, Hide, 26 Blend Modes)
 * - Dotted ruler, color-coded markers, clickable Delete Gap controls
 * - Magenta text pills, rounded filmstrip visual clips, blue/canvas Fast Waveforms
 * - Live audio gain line & draggable fade handles on clips
 * - Group drag, Ripple Trim/Edit/All/Markers, Scrub While Dragging, Auto Overlap Transitions
 */

export function formatTimeShort(sec) {
  const s = Math.max(0, Math.floor(sec));
  if (s === 0) return '0';
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs}:${mins.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}`;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function formatTimecode(sec) {
  const s = Math.max(0, Math.floor(sec));
  const hrs = Math.floor(s / 3600);
  const mins = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (hrs > 0) return `${hrs}:${mins.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}`;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export const TRACK_BLEND_MODES = [
  'source-over', 'multiply', 'screen', 'overlay', 'darken', 'lighten',
  'color-dodge', 'color-burn', 'hard-light', 'soft-light', 'difference',
  'exclusion', 'xor', 'lighter', 'hue', 'saturation', 'color', 'luminosity',
  'source-in', 'source-out', 'source-atop', 'destination-over',
  'destination-in', 'destination-out', 'destination-atop', 'copy',
];

export class TimelineController {
  constructor({
    scrollEl,
    wrapEl,
    rulerEl,
    lanesEl,
    playheadEl,
    snapGuideEl,
    getState,
    onSeek,
    onSelectClip, onOpenClip,
    onMutateClip,
    onCommitHistory,
    onDropAsset,
    onDropTextPreset,
    onCreateTrack,
    onContextMenu,
    onCutTransitionClick,
    onDeleteGap,
    onMarkerClick,
  }) {
    this.scrollEl = scrollEl;
    this.wrapEl = wrapEl;
    this.rulerEl = rulerEl;
    this.lanesEl = lanesEl;
    this.playheadEl = playheadEl;
    this.snapGuideEl = snapGuideEl;
    this.getState = getState;
    this.onSeek = onSeek;
    this.onOpenClip = onOpenClip;
    this.onSelectClip = onSelectClip;
    this.onMutateClip = onMutateClip;
    this.onCommitHistory = onCommitHistory;
    this.onDropAsset = onDropAsset;
    this.onDropTextPreset = onDropTextPreset;
    this.onCreateTrack = onCreateTrack;
    this.onContextMenu = onContextMenu;
    this.onCutTransitionClick = onCutTransitionClick;
    this.onDeleteGap = onDeleteGap;
    this.onMarkerClick = onMarkerClick;

    this.bindRulerScrub();
  }

  getTotalDuration(project) {
    let maxEnd = 30;
    for (const clip of project.clips) {
      maxEnd = Math.max(maxEnd, clip.start + clip.duration + 10);
    }
    return maxEnd;
  }

  getProjectContentEnd(project) {
    let maxEnd = 0;
    for (const clip of project.clips) {
      maxEnd = Math.max(maxEnd, clip.start + clip.duration);
    }
    return maxEnd;
  }

  findSnapPoints(project, excludeClipId, currentTime) {
    const points = [0, currentTime];
    for (const c of project.clips) {
      if (c.id === excludeClipId) continue;
      points.push(c.start, c.start + c.duration);
    }
    for (const m of (project.markers || [])) {
      points.push(m.time);
    }
    return points;
  }

  applySnap(candidateTime, snapPoints, pxPerSec, snapEnabled) {
    if (!snapEnabled) return { time: Math.max(0, candidateTime), snappedAt: null };
    const thresholdSec = 10 / pxPerSec;
    let best = candidateTime;
    let minDist = thresholdSec;
    let snappedAt = null;
    for (const pt of snapPoints) {
      const dist = Math.abs(candidateTime - pt);
      if (dist <= minDist) {
        minDist = dist;
        best = pt;
        snappedAt = pt;
      }
    }
    return { time: Math.max(0, best), snappedAt };
  }

  bindRulerScrub() {
    const scrubAtEvent = (ev) => {
      const { pxPerSec } = this.getState();
      const rect = this.rulerEl.getBoundingClientRect();
      const x = Math.max(0, ev.clientX - rect.left - 8);
      this.onSeek(x / pxPerSec);
    };

    const startScrub = (ev) => {
      if (ev.target.closest('.timeline-marker-pin')) return;
      ev.preventDefault();
      scrubAtEvent(ev);
      const onMove = (mEv) => scrubAtEvent(mEv);
      const onUp = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
    };

    this.rulerEl.addEventListener('pointerdown', startScrub);
    this.playheadEl.querySelector('.playhead-knob').addEventListener('pointerdown', startScrub);
  }

  attachLaneDropHandlers(laneEl) {
    const hasDropPayload = (ev) => {
      const types = Array.from(ev.dataTransfer?.types || []);
      return types.includes('text/ramu-asset-id') || types.includes('text/ramu-text-preset');
    };
    laneEl.addEventListener('dragover', (ev) => {
      if (!hasDropPayload(ev)) return;
      ev.preventDefault();
      const rect = laneEl.getBoundingClientRect();
      const insertBefore = ev.clientY - rect.top <= 10;
      laneEl.classList.toggle('new-track-before', insertBefore);
      laneEl.classList.toggle('drag-target', !insertBefore);
    });
    laneEl.addEventListener('dragleave', (ev) => {
      if (ev.relatedTarget && laneEl.contains(ev.relatedTarget)) return;
      laneEl.classList.remove('drag-target', 'new-track-before');
    });
    laneEl.addEventListener('drop', (ev) => {
      ev.preventDefault();
      const insertBeforeTrackId = laneEl.classList.contains('new-track-before') ? laneEl.dataset.track : null;
      laneEl.classList.remove('drag-target', 'new-track-before');
      const rect = laneEl.getBoundingClientRect();
      const { pxPerSec } = this.getState();
      const dropTime = Math.max(0, (ev.clientX - rect.left) / pxPerSec);
      const textJson = ev.dataTransfer.getData('text/ramu-text-preset');
      if (textJson) {
        try {
          const preset = JSON.parse(textJson);
          this.onDropTextPreset?.(preset, laneEl.dataset.track, dropTime, insertBeforeTrackId);
        } catch {}
        return;
      }
      const assetId = ev.dataTransfer.getData('text/ramu-asset-id');
      if (!assetId) return;
      this.onDropAsset(assetId, laneEl.dataset.track, dropTime, insertBeforeTrackId);
    });
  }

  renderPlayhead(time, { autoScroll = false } = {}) {
    const { pxPerSec } = this.getState();
    const x = 8 + Math.max(0, time * pxPerSec);
    this.playheadEl.style.left = `${x}px`;
    if (!autoScroll || !this.scrollEl) return;
    const viewW = this.scrollEl.clientWidth;
    if (viewW <= 0) return;
    const left = this.scrollEl.scrollLeft;
    const rightPad = Math.min(80, viewW * 0.18);
    const leftPad = Math.min(48, viewW * 0.12);
    if (x > left + viewW - rightPad) {
      this.scrollEl.scrollLeft = Math.max(0, x - Math.min(viewW * 0.25, 180));
    } else if (x < left + leftPad) {
      this.scrollEl.scrollLeft = Math.max(0, x - leftPad);
    }
  }

  render() {
    const {
      project,
      pxPerSec,
      currentTime,
      selectedClipId,
      snapEnabled,
      fastWaveform = false,
      trackHeightPreset = 'normal',
      scrubWhileDragging = true,
      rippleTrim = false,
    } = this.getState();

    const totalSec = this.getTotalDuration(project);
    const widthPx = Math.max(this.scrollEl.clientWidth || 700, Math.ceil(totalSec * pxPerSec) + 24);
    this.wrapEl.style.width = `${widthPx}px`;
    this.lanesEl.dataset.heightPreset = trackHeightPreset;

    // 1. Ruler ticks + color-coded markers
    this.rulerEl.innerHTML = '';
    const step = pxPerSec >= 80 ? 2 : pxPerSec >= 40 ? 5 : 10;
    for (let s = 0; s <= totalSec; s += step) {
      const tick = document.createElement('div');
      tick.className = 'ruler-tick';
      tick.style.left = `${8 + s * pxPerSec}px`;
      tick.textContent = formatTimeShort(s);
      this.rulerEl.appendChild(tick);

      if (s + step / 2 < totalSec) {
        const dot = document.createElement('div');
        dot.className = 'ruler-dot';
        dot.style.left = `${8 + (s + step / 2) * pxPerSec}px`;
        this.rulerEl.appendChild(dot);
      }
    }

    for (const m of (project.markers || [])) {
      const pin = document.createElement('button');
      pin.type = 'button';
      pin.className = 'timeline-marker-pin';
      pin.style.left = `${8 + m.time * pxPerSec}px`;
      pin.style.background = m.color || '#f7c948';
      pin.title = `${m.label || 'Marker'} (${formatTimeShort(m.time)})`;
      pin.addEventListener('click', (ev) => {
        ev.stopPropagation();
        this.onMarkerClick ? this.onMarkerClick(m) : this.onSeek(m.time);
      });
      this.rulerEl.appendChild(pin);
    }

    // 2. Dynamic Track Lanes matching trackOrder
    const trackOrder = project.trackOrder || ['text', 'overlay', 'video', 'audio'];
    this.lanesEl.innerHTML = '';
    const laneEls = new Map();

    for (const trackId of trackOrder) {
      const tMeta = project.tracks?.[trackId] || { id: trackId, kind: trackId === 'audio' ? 'audio' : trackId === 'text' ? 'text' : 'video' };
      const lane = document.createElement('div');
      const baseKind = trackId.startsWith('text') ? 'text'
        : trackId.startsWith('audio') ? 'audio'
          : trackId.startsWith('overlay') ? 'overlay'
            : (tMeta.kind || 'video');
      lane.className = `track-lane ${baseKind}-lane${trackId === 'video' ? ' main-video-lane' : ''}${tMeta.locked ? ' locked' : ''}${tMeta.hidden ? ' hidden-track' : ''}`;
      lane.dataset.track = trackId;
      this.attachLaneDropHandlers(lane);
      this.lanesEl.appendChild(lane);
      laneEls.set(trackId, lane);
    }

    const assetMap = new Map(project.mediaLibrary.map((a) => [a.id, a]));

    // 3. Render clips
    for (const clip of project.clips) {
      const lane = laneEls.get(clip.track);
      if (!lane) continue;
      const trackLocked = !!project.tracks?.[clip.track]?.locked;
      const visualClass = clip.track.startsWith('text') ? 'text'
        : clip.track.startsWith('audio') ? 'audio'
          : clip.track.startsWith('overlay') ? 'overlay'
            : (clip.mediaType || 'video');
      const clipWidth = Math.max(24, clip.duration * pxPerSec);
      const el = document.createElement('div');
      el.className = `timeline-clip ${visualClass}${(clip.id === selectedClipId || this.getState().multi?.has(clip.id)) ? ' selected' : ''}${clip.groupId ? ' grouped' : ''}`;
      el.style.left = `${clip.start * pxPerSec}px`;
      el.style.width = `${clipWidth}px`;
      el.dataset.clipId = clip.id;

      const asset = assetMap.get(clip.assetId);

      // Filmstrip
      if ((visualClass === 'video' || visualClass === 'image' || visualClass === 'overlay') && asset?.thumbnailUrl) {
        const strip = document.createElement('div');
        strip.className = 'clip-filmstrip';
        const frames = Math.max(1, Math.min(18, Math.ceil(clipWidth / 46)));
        for (let i = 0; i < frames; i += 1) {
          const f = document.createElement('div');
          f.className = 'clip-filmstrip-frame';
          f.style.backgroundImage = `url("${asset.thumbnailUrl}")`;
          strip.appendChild(f);
        }
        el.appendChild(strip);
      }

      // Audio Waveform (Fast Canvas Mode or standard DOM bars)
      if (visualClass === 'audio' || clip.showWaveform) {
        const bars = asset?.waveform || Array.from({ length: 32 }, (_, i) => 25 + Math.round(55 * Math.abs(Math.sin(i * 0.5))));
        if (fastWaveform) {
          const wc = document.createElement('canvas');
          wc.className = 'clip-waveform-canvas';
          wc.width = Math.max(30, Math.min(1200, Math.round(clipWidth)));
          wc.height = 28;
          const wctx = wc.getContext('2d');
          wctx.fillStyle = 'rgba(205,222,255,0.72)';
          const n = Math.max(8, Math.floor(wc.width / 5));
          const bw = wc.width / n;
          for (let i = 0; i < n; i += 1) {
            const h = (bars[i % bars.length] / 100) * 24;
            wctx.fillRect(i * bw + 1, 26 - h, Math.max(2, bw - 2), h);
          }
          el.appendChild(wc);
        } else {
          const wave = document.createElement('div');
          wave.className = 'clip-waveform';
          const count = Math.max(6, Math.min(bars.length, Math.floor(clipWidth / 6)));
          for (let i = 0; i < count; i += 1) {
            const b = document.createElement('div');
            b.className = 'clip-wave-bar';
            b.style.height = `${bars[i % bars.length]}%`;
            wave.appendChild(b);
          }
          el.appendChild(wave);
        }
      }

      // Live audio gain bar & fade indicators
      if (visualClass === 'audio' || clip.mediaType === 'video') {
        const vol = clip.volume ?? 1;
        const gainLine = document.createElement('div');
        gainLine.className = 'clip-gain-line';
        gainLine.style.bottom = `${Math.max(4, Math.min(92, Math.round(vol * 46)))}%`;
        gainLine.title = `Drag to adjust volume (${Math.round(vol * 100)}%)`;
        gainLine.addEventListener('pointerdown', (ev) => {
          if (trackLocked) return;
          ev.stopPropagation();
          this.onCommitHistory();
          const startY = ev.clientY;
          const origVol = clip.volume ?? 1;
          const onMove = (mEv) => {
            const nextVol = Math.max(0, Math.min(2, +(origVol + (startY - mEv.clientY) / 40).toFixed(2)));
            this.onMutateClip(clip.id, { volume: nextVol });
          };
          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        });
        el.appendChild(gainLine);

        const fiHandle = document.createElement('div');
        fiHandle.className = 'clip-fade-handle in';
        fiHandle.title = `Fade In (${(clip.fadeIn ?? 0).toFixed(1)}s)`;
        fiHandle.addEventListener('pointerdown', (ev) => {
          if (trackLocked) return;
          ev.stopPropagation();
          this.onCommitHistory();
          const startX = ev.clientX;
          const orig = clip.fadeIn ?? 0;
          const onMove = (mEv) => this.onMutateClip(clip.id, { fadeIn: Math.max(0, Math.min(clip.duration / 2, +(orig + (mEv.clientX - startX) / pxPerSec).toFixed(1))) });
          const onUp = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        });

        const foHandle = document.createElement('div');
        foHandle.className = 'clip-fade-handle out';
        foHandle.title = `Fade Out (${(clip.fadeOut ?? 0).toFixed(1)}s)`;
        foHandle.addEventListener('pointerdown', (ev) => {
          if (trackLocked) return;
          ev.stopPropagation();
          this.onCommitHistory();
          const startX = ev.clientX;
          const orig = clip.fadeOut ?? 0;
          const onMove = (mEv) => this.onMutateClip(clip.id, { fadeOut: Math.max(0, Math.min(clip.duration / 2, +(orig + (startX - mEv.clientX) / pxPerSec).toFixed(1))) });
          const onUp = () => { window.removeEventListener('pointermove', onMove); window.removeEventListener('pointerup', onUp); };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        });
        el.append(fiHandle, foHandle);
      }

      // Label row
      const labelRow = document.createElement('div');
      labelRow.className = 'clip-label-row';
      if (visualClass === 'text') {
        labelRow.innerHTML = `<span style="opacity:.9;font-weight:700;">T</span> <span></span>`;
        labelRow.querySelector('span:last-child').textContent = clip.label || clip.text?.content || 'Text';
      } else if (visualClass === 'audio') {
        labelRow.innerHTML = `<span>🎵</span> <span></span>`;
        labelRow.querySelector('span:last-child').textContent = clip.label || asset?.name || 'Audio';
      } else if (clip.mediaType === 'video') {
        labelRow.innerHTML = `<span>${clip.muted ? '🔇' : '🔊'}</span> <span></span>`;
        labelRow.querySelector('span:last-child').textContent = clip.label || '';
      } else if (clip.label) {
        labelRow.textContent = clip.label;
      }
      el.appendChild(labelRow);

      const leftHandle = document.createElement('div');
      leftHandle.className = 'clip-trim-handle left';
      const rightHandle = document.createElement('div');
      rightHandle.className = 'clip-trim-handle right';
      el.append(leftHandle, rightHandle);

      for(const t of new Set(Object.values(clip.keyframes || {}).flat().map(k=>k.time))) {
        const offset=t-(clip.motionOffset||0);if(offset<0 || offset>clip.duration)continue;
        const marker=document.createElement('i');marker.className='clip-motion-key';
        marker.style.left=offset*pxPerSec+'px';el.append(marker);
      }
      el.addEventListener('dblclick',()=>this.onOpenClip(clip));
      // Context menu
      el.addEventListener('contextmenu', (ev) => {
        ev.preventDefault();
        ev.stopPropagation();
        this.onSelectClip(clip.id,false,true);
        this.onContextMenu?.(clip, ev.clientX, ev.clientY);
      });

      // Drag clip (+ group members if grouped + auto-overlap crossfade)
      el.addEventListener('pointerdown', (ev) => {
        if (ev.button !== 0 || ev.target.classList.contains('clip-trim-handle') || ev.target.classList.contains('clip-gain-line') || ev.target.classList.contains('clip-fade-handle')) return;
        ev.preventDefault();
        ev.stopPropagation();
        const keepSelection=this.getState().multi?.has(clip.id) && !ev.shiftKey;
        this.onSelectClip(clip.id,ev.shiftKey,keepSelection);
        if (trackLocked || ev.shiftKey) return;

        const startX = ev.clientX;
        const startY = ev.clientY;
        const origStart = clip.start;
        let currentTrack = clip.track;
        const clipKind = clip.track.startsWith('text') ? 'text'
          : clip.track.startsWith('audio') ? 'audio' : 'video';
        const selected=this.getState().multi;
        const groupPeers=project.clips.filter(c=>c.id!==clip.id && !project.tracks?.[c.track]?.locked &&
          (selected?.has(c.id) || (clip.groupId && c.groupId===clip.groupId))).map(c=>({id:c.id,origStart:c.start}));
        const excluded=new Set([clip.id,...groupPeers.map(c=>c.id)]);
        const snapPoints=this.findSnapPoints({...project,clips:project.clips.filter(c=>!excluded.has(c.id))},clip.id,currentTime);
        let moved = false;
        let insertBeforeTrackId = null;

        const onMove = (mEv) => {
          const dx = mEv.clientX - startX;
          const dy = mEv.clientY - startY;
          if ((Math.abs(dx) > 3 || Math.abs(dy) > 3) && !moved) {
            this.onCommitHistory();
            moved = true;
          }
          if (!moved) return;

          const hoveredLane = [...this.lanesEl.querySelectorAll('.track-lane')].find((candidate) => {
            const rect = candidate.getBoundingClientRect();
            return mEv.clientX >= rect.left && mEv.clientX <= rect.right
              && mEv.clientY >= rect.top && mEv.clientY <= rect.bottom;
          });
          const targetTrack = hoveredLane?.dataset.track;
          const targetKind = targetTrack?.startsWith('text') ? 'text'
            : targetTrack?.startsWith('audio') ? 'audio'
              : targetTrack?.startsWith('overlay') || targetTrack?.startsWith('video') ? 'video' : null;
          const canDropOnLane = targetTrack && targetKind === clipKind && !project.tracks?.[targetTrack]?.locked;
          const nextTrack = canDropOnLane ? targetTrack : currentTrack;
          insertBeforeTrackId = canDropOnLane && mEv.clientY - hoveredLane.getBoundingClientRect().top <= 10
            ? targetTrack : null;

          const rawStart = Math.max(0, origStart + dx / pxPerSec);
          const startSnap = this.applySnap(rawStart, snapPoints, pxPerSec, snapEnabled);
          const endSnap = this.applySnap(rawStart + clip.duration, snapPoints, pxPerSec, snapEnabled);

          let nextStart = rawStart;
          let guideAt = null;
          if (startSnap.snappedAt !== null) {
            nextStart = startSnap.time;
            guideAt = startSnap.snappedAt;
          } else if (endSnap.snappedAt !== null) {
            nextStart = Math.max(0, endSnap.time - clip.duration);
            guideAt = endSnap.snappedAt;
          }

          if (guideAt !== null) {
            this.snapGuideEl.hidden = false;
            this.snapGuideEl.style.left = `${8 + guideAt * pxPerSec}px`;
          } else {
            this.snapGuideEl.hidden = true;
          }

          nextStart=Math.max(nextStart,...groupPeers.map(p=>origStart-p.origStart));
          const delta = nextStart - origStart;
          this.onMutateClip(clip.id, { start: nextStart, track: nextTrack });
          currentTrack = nextTrack;
          this.lanesEl.querySelectorAll('.track-lane.drag-target, .track-lane.new-track-before')
            .forEach((lane) => lane.classList.remove('drag-target', 'new-track-before'));
          const destinationLane = [...this.lanesEl.querySelectorAll('.track-lane')]
            .find((lane) => lane.dataset.track === nextTrack);
          destinationLane?.classList.add(insertBeforeTrackId ? 'new-track-before' : 'drag-target');
          for (const peer of groupPeers) {
            this.onMutateClip(peer.id, { start: Math.max(0, peer.origStart + delta) });
          }
          if (scrubWhileDragging) this.onSeek(nextStart);
        };

        const onUp = () => {
          this.snapGuideEl.hidden = true;
          this.lanesEl.querySelectorAll('.track-lane.drag-target, .track-lane.new-track-before')
            .forEach((lane) => lane.classList.remove('drag-target', 'new-track-before'));
          if (insertBeforeTrackId && this.onCreateTrack) {
            const newTrackId = this.onCreateTrack(clipKind, insertBeforeTrackId);
            if (newTrackId) this.onMutateClip(clip.id, { track: newTrackId });
          }
          if(!moved && keepSelection && selected?.size>1)this.onSelectClip(clip.id);
          // Automatic Overlap Transition check
          if (moved && !clip.track.startsWith('text')) {
            const overlaps = project.clips.some((other) =>
              other.id !== clip.id && other.track === clip.track
              && other.start < clip.start && other.start + other.duration > clip.start + 0.08,
            );
            if (overlaps && (!clip.transitionIn || clip.transitionIn.type === 'none')) {
              this.onMutateClip(clip.id, { transitionIn: { type: 'crossFade', duration: 0.6 } });
            }
          }
          window.removeEventListener('pointermove', onMove);
          window.removeEventListener('pointerup', onUp);
        };
        window.addEventListener('pointermove', onMove);
        window.addEventListener('pointerup', onUp);
      });

      const bindTrim = (handleEl, edge) => {
        handleEl.addEventListener('pointerdown', (ev) => {
          ev.stopPropagation();
          this.onSelectClip(clip.id);
          if (trackLocked) return;
          this.onCommitHistory();
          const startX = ev.clientX;
          const origStart = clip.start;
          const origDur = clip.duration;
          const origTrimStart = clip.trimStart || 0;
          const origMotionOffset = clip.motionOffset || 0;
          const maxSourceDur = clip.sourceDuration || (origTrimStart + origDur + 120);
          const following = rippleTrim
            ? project.clips.filter((c) => c.track === clip.track && c.start >= origStart + origDur - 0.05).map((c) => ({ id: c.id, origStart: c.start }))
            : [];

          const onMove = (mEv) => {
            const dt = (mEv.clientX - startX) / pxPerSec;
            const speed = Math.max(0.1, clip.speed || 1);
            if (edge === 'left') {
              const clampedDt = Math.max(-(origTrimStart / speed), Math.min(origDur - 0.3, dt));
              const nextStart = Math.max(0, origStart + clampedDt);
              this.onMutateClip(clip.id, {
                start: nextStart,
                duration: origDur - clampedDt,
                trimStart: Math.max(0, origTrimStart + clampedDt * speed),
                motionOffset: origMotionOffset + clampedDt,
              });
              if (scrubWhileDragging) this.onSeek(nextStart);
            } else {
              const maxDur = clip.track.startsWith('text') || clip.mediaType === 'image' || clip.elementData
                ? 120
                : Math.max(0.3, (maxSourceDur - origTrimStart) / speed);
              const nextDur = Math.max(0.3, Math.min(maxDur, origDur + dt));
              const dDur = nextDur - origDur;
              this.onMutateClip(clip.id, { duration: nextDur });
              for (const fc of following) {
                this.onMutateClip(fc.id, { start: Math.max(0, fc.origStart + dDur) });
              }
              if (scrubWhileDragging) this.onSeek(origStart + nextDur);
            }
          };

          const onUp = () => {
            window.removeEventListener('pointermove', onMove);
            window.removeEventListener('pointerup', onUp);
          };
          window.addEventListener('pointermove', onMove);
          window.addEventListener('pointerup', onUp);
        });
      };
      bindTrim(leftHandle, 'left');
      bindTrim(rightHandle, 'right');

      lane.appendChild(el);
    }

    // 4. Clickable Gaps & Cut Transitions per track
    for (const trackId of trackOrder) {
      const lane = laneEls.get(trackId);
      if (!lane) continue;
      const trackClips = project.clips.filter((c) => c.track === trackId).sort((a, b) => a.start - b.start);
      for (let i = 0; i < trackClips.length; i += 1) {
        const curr = trackClips[i];
        const prevEnd = i === 0 ? 0 : trackClips[i - 1].start + trackClips[i - 1].duration;
        const gapSec = curr.start - prevEnd;
        if (gapSec > 0.35 && this.onDeleteGap) {
          const gapBtn = document.createElement('button');
          gapBtn.type = 'button';
          gapBtn.className = 'timeline-gap-pill';
          gapBtn.style.left = `${(prevEnd + gapSec * 0.5) * pxPerSec}px`;
          gapBtn.title = `Delete ${gapSec.toFixed(1)}s gap`;
          gapBtn.textContent = '× Gap';
          gapBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.onDeleteGap(trackId, prevEnd, gapSec);
          });
          lane.appendChild(gapBtn);
        }
        if (i > 0 && Math.abs(gapSec) < 0.35 && (trackId === 'video' || trackId.startsWith('video') || trackId.startsWith('overlay'))) {
          const transBtn = document.createElement('button');
          transBtn.type = 'button';
          const active = curr.transitionIn?.type && curr.transitionIn.type !== 'none';
          transBtn.className = `clip-cut-transition${active ? ' active' : ''}`;
          transBtn.style.left = `${curr.start * pxPerSec}px`;
          transBtn.title = active ? `Transition: ${curr.transitionIn.type}` : 'Add transition';
          transBtn.textContent = '⇄';
          transBtn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            this.onSelectClip(curr.id);
            this.onCutTransitionClick?.(curr);
          });
          lane.appendChild(transBtn);
        }
      }
    }

    this.renderPlayhead(currentTime);
  }
}
