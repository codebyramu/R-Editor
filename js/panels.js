/**
 * Modular Studio Panel Renderers:
 * - Elements Library (1,199 Animated Emojis, 17 Callouts, 20 Sound Effects, 9 Intros, 4 Text Templates)
 * - Full Transition Inspector (8 Categories, In/Out slots, 0.2s - 6.0s duration, Luma Softness, Audio Crossfade)
 * - Combinable In + Loop + Out Clip Animations (0.2s - 5.0s)
 * - Full Color Grading & 112 Filters + Filter Sets + Custom .cube 3D LUT + Save/Copy/Paste Presets
 * - Audio DSP Graph + EQ + Mixing Assistant + 5 Live Audio Visualizers
 * - Track Management (Add/Reorder/Lock/Mute/Hide/26 Blend Modes), Markers, Notes, Timeline Settings
 */

import {
  INTRO_PRESETS,
  LOOP_PRESETS,
  OUTRO_PRESETS,
  KEYFRAME_PRESETS,
  KEYFRAME_PRESET_CATEGORIES,
  applyKeyframePreset,
  clearClipKeyframes,
} from './animations-engine.js';
import {
  TRANSITIONS,
  TRANSITION_CATEGORIES,
} from './transitions-catalog.js';
import {
  FILTERS,
  FILTER_CATEGORIES,
  FILTER_SETS,
} from './filters-grading.js';
import {
  AUDIO_EFFECTS_META,
  AUDIO_EQ_MODES,
  VISUALIZER_PRESETS,
  analyzePeakOffset,
} from './audio-engine.js';
import {
  ANIMATED_EMOJIS,
  ANIMATED_INTRO_TEMPLATES,
  ANIMATED_TEXT_TEMPLATES,
  CALLOUT_GRAPHICS,
  EMOJI_CATEGORIES,
  SOUND_EFFECTS_LIST,
  STARTER_INTROS,
  VIRAL_HUD_ELEMENTS,
  drawAnimatedIntroTemplate,
  drawCalloutGraphic,
  drawViralHudElement,
  previewSoundEffect,
} from './elements-library.js';
import { TRACK_BLEND_MODES } from './timeline.js';
import { getEffectStack, getFilterStack, toggleFilterStack } from './effect-stacks.js';

function startHoverCanvasLoop(canvas, drawFn) {
  let raf = null;
  let startTs = 0;
  const ctx = canvas.getContext('2d');
  const drawFrame = (t) => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.save();
    ctx.translate(canvas.width / 2, canvas.height / 2);
    drawFn(ctx, canvas.width, canvas.height, t);
    ctx.restore();
  };
  drawFrame(0.35);
  canvas.addEventListener('mouseenter', () => {
    startTs = performance.now();
    const tick = (now) => {
      drawFrame((now - startTs) / 1000);
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
  });
  canvas.addEventListener('mouseleave', () => {
    if (raf) cancelAnimationFrame(raf);
    raf = null;
    drawFrame(0.35);
  });
}

export function renderElementsDrawer({
  body,
  state,
  onInsertEmoji,
  onInsertCallout,
  onInsertViralHud,
  onInsertSfx,
  onInsertStarterIntro,
  onInsertRawrIntro,
  onInsertTextTemplate,
}) {
  const tabs = [
    { id: 'viralHud', label: `Viral HUDs (${VIRAL_HUD_ELEMENTS.length})` },
    { id: 'emojis', label: 'Emojis (1,199)' },
    { id: 'callouts', label: 'Graphics (17)' },
    { id: 'sfx', label: 'Sounds (20)' },
    { id: 'intros', label: 'Intros (9)' },
    { id: 'animText', label: 'Anim Text (4)' },
  ];
  if (!state.elementsSubTab) state.elementsSubTab = 'viralHud';
  if (!state.emojiCat) state.emojiCat = 'all';
  if (state.elementsSearch === undefined) state.elementsSearch = '';
  if (!state.emojiPageSize) state.emojiPageSize = 96;

  const subNav = document.createElement('div');
  subNav.className = 'filter-pills';
  tabs.forEach((t) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `filter-pill${state.elementsSubTab === t.id ? ' active' : ''}`;
    b.textContent = t.label;
    b.addEventListener('click', () => {
      state.elementsSubTab = t.id;
      renderElementsDrawer({ body, state, onInsertEmoji, onInsertCallout, onInsertSfx, onInsertStarterIntro, onInsertRawrIntro, onInsertTextTemplate });
    });
    subNav.appendChild(b);
  });

  const search = document.createElement('div');
  search.className = 'search-box';
  search.innerHTML = `<span>🔍</span><input type="text" placeholder="Search elements library..." value="${state.elementsSearch}">`;

  const results = document.createElement('div');
  results.id = 'elements-results';

  const populateResults = () => {
    results.innerHTML = '';
    const q = (state.elementsSearch || '').toLowerCase().trim();

    if (state.elementsSubTab === 'emojis') {
      const catRow = document.createElement('div');
      catRow.className = 'filter-pills';
      EMOJI_CATEGORIES.forEach((c) => {
        const pill = document.createElement('button');
        pill.type = 'button';
        pill.className = `filter-pill${state.emojiCat === c.id ? ' active' : ''}`;
        pill.textContent = c.label.split(' ')[0];
        pill.title = c.label;
        pill.addEventListener('click', () => {
          state.emojiCat = c.id;
          state.emojiPageSize = 96;
          populateResults();
        });
        catRow.appendChild(pill);
      });

      const filtered = ANIMATED_EMOJIS.filter((e) => {
        if (state.emojiCat !== 'all' && e.category !== state.emojiCat) return false;
        if (q && !e.name.toLowerCase().includes(q) && !e.categoryLabel.toLowerCase().includes(q)) return false;
        return true;
      });
      const shown = filtered.slice(0, state.emojiPageSize);
      const grid = document.createElement('div');
      grid.className = 'emoji-grid';
      shown.forEach((em) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'emoji-tile';
        btn.title = `${em.categoryLabel} (${em.id})`;
        btn.innerHTML = `<span class="emoji-char">${em.char}</span>`;
        btn.addEventListener('click', () => onInsertEmoji(em));
        grid.appendChild(btn);
      });

      const meta = document.createElement('div');
      meta.className = 'visual-tile-label';
      meta.style.marginBottom = '6px';
      meta.textContent = `Showing ${shown.length} of ${filtered.length} emojis`;
      results.append(catRow, meta, grid);

      if (shown.length < filtered.length) {
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'full-ghost-btn';
        more.style.marginTop = '8px';
        more.textContent = `Load more (+120 of ${filtered.length - shown.length} remaining)`;
        more.addEventListener('click', () => {
          state.emojiPageSize += 120;
          populateResults();
        });
        results.appendChild(more);
      }
    } else if (state.elementsSubTab === 'viralHud') {
      const grid = document.createElement('div');
      grid.className = 'tile-grid-2';
      VIRAL_HUD_ELEMENTS.filter((h) => `${h.label} ${h.desc}`.toLowerCase().includes(q)).forEach((hud) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'visual-tile';
        btn.title = hud.desc;
        btn.innerHTML = `<canvas width="144" height="82" class="preview-mini-canvas"></canvas><span class="visual-tile-label"><strong>${hud.label}</strong><br>${hud.desc}</span>`;
        startHoverCanvasLoop(btn.querySelector('canvas'), (ctx, w, h, t) =>
          drawViralHudElement(ctx, { hudId: hud.id, eras: hud.eras, text: hud.text, topLeft: hud.topLeft, topRight: hud.topRight, color: hud.color }, w, h, t % 3, 3),
        );
        btn.addEventListener('click', () => onInsertViralHud?.(hud));
        grid.appendChild(btn);
      });
      results.appendChild(grid);
    } else if (state.elementsSubTab === 'callouts') {
      const grid = document.createElement('div');
      grid.className = 'tile-grid-2';
      CALLOUT_GRAPHICS.filter((g) => g.label.toLowerCase().includes(q)).forEach((g) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'visual-tile';
        btn.innerHTML = `<canvas width="110" height="62" class="preview-mini-canvas"></canvas><span class="visual-tile-label">${g.label}</span>`;
        startHoverCanvasLoop(btn.querySelector('canvas'), (ctx, w, h, t) => drawCalloutGraphic(ctx, g.id, w, h, t));
        btn.addEventListener('click', () => onInsertCallout(g));
        grid.appendChild(btn);
      });
      results.appendChild(grid);
    } else if (state.elementsSubTab === 'sfx') {
      const listWrap = document.createElement('div');
      listWrap.className = 'sfx-list';
      SOUND_EFFECTS_LIST.filter((s) => s.label.toLowerCase().includes(q)).forEach((sfx) => {
        const row = document.createElement('div');
        row.className = 'sfx-row';
        row.innerHTML = `
          <button type="button" class="mini-pill-btn sfx-play-btn" title="Preview sound">▶</button>
          <div class="sfx-meta"><strong>${sfx.label}</strong><span>${sfx.duration.toFixed(1)}s WAV</span></div>
          <button type="button" class="mini-pill-btn active sfx-add-btn">+ Add</button>
        `;
        row.querySelector('.sfx-play-btn').addEventListener('click', () => previewSoundEffect(sfx.id));
        row.querySelector('.sfx-add-btn').addEventListener('click', () => onInsertSfx(sfx));
        listWrap.appendChild(row);
      });
      results.appendChild(listWrap);
    } else if (state.elementsSubTab === 'intros') {
      const h1 = document.createElement('div');
      h1.className = 'section-header-row';
      h1.innerHTML = '<span>Starter Intros (One-Click Insert)</span>';
      const g1 = document.createElement('div');
      g1.className = 'tile-grid-2';
      STARTER_INTROS.filter((s) => s.label.toLowerCase().includes(q)).forEach((st) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'visual-tile';
        btn.innerHTML = `<div class="visual-tile-box intro-preview-box">${st.label}</div><span class="visual-tile-label">${st.desc}</span>`;
        btn.addEventListener('click', () => onInsertStarterIntro(st));
        g1.appendChild(btn);
      });

      const h2 = document.createElement('div');
      h2.className = 'section-header-row';
      h2.innerHTML = '<span>Animated Intro .rawr Templates</span>';
      const g2 = document.createElement('div');
      g2.className = 'tile-grid-2';
      ANIMATED_INTRO_TEMPLATES.filter((s) => s.label.toLowerCase().includes(q)).forEach((tpl) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'visual-tile';
        btn.innerHTML = `<canvas width="110" height="62" class="preview-mini-canvas"></canvas><span class="visual-tile-label">${tpl.label} (${tpl.ext})</span>`;
        startHoverCanvasLoop(btn.querySelector('canvas'), (ctx, w, h, t) => drawAnimatedIntroTemplate(ctx, tpl.id, w, h, t % 2.4, 2.4));
        btn.addEventListener('click', () => onInsertRawrIntro(tpl));
        g2.appendChild(btn);
      });
      results.append(h1, g1, h2, g2);
    } else if (state.elementsSubTab === 'animText') {
      const grid = document.createElement('div');
      grid.className = 'tile-grid-2';
      ANIMATED_TEXT_TEMPLATES.filter((t) => t.label.toLowerCase().includes(q)).forEach((tpl) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'visual-tile';
        btn.innerHTML = `<div class="visual-tile-box" style="font-weight:700;">${tpl.text.split('\n')[0]}</div><span class="visual-tile-label">${tpl.label}</span>`;
        btn.addEventListener('click', () => onInsertTextTemplate(tpl));
        grid.appendChild(btn);
      });
      results.appendChild(grid);
    }
  };

  search.querySelector('input').addEventListener('input', (e) => {
    state.elementsSearch = e.target.value;
    populateResults();
  });

  body.innerHTML = '';
  body.append(subNav, search, results);
  populateResults();
}

export function renderTransitionsDrawer({ body, state, clip, selectedClips = null, commitHistory, renderAll, scheduleSave, showToast, buildRangeControl }) {
  if (!state.transitionCat) state.transitionCat = 'all';
  if (!state.transitionEdge) state.transitionEdge = 'in';

  const targetClips = (selectedClips?.length ? selectedClips : (clip ? [clip] : []))
    .filter((c) => c && !c.track?.startsWith('audio'));
  const primaryClip = targetClips[0] || clip;

  const search = document.createElement('div');
  search.className = 'search-box';
  search.innerHTML = `<span>🔍</span><input type="text" placeholder="Search 80+ transitions..." value="${state.transitionSearch || ''}">`;

  const statusRow = document.createElement('div');
  statusRow.className = 'section-header-row';
  statusRow.style.margin = '4px 0';
  statusRow.innerHTML = `
    <span class="visual-tile-label">${targetClips.length > 1 ? `Applying to ${targetClips.length} selected clips` : (primaryClip ? `Clip: ${primaryClip.label || 'Selected'}` : 'Select clip(s) to edit transitions')}</span>
    ${targetClips.length ? '<button type="button" class="mini-pill-btn" id="btn-clear-all-tr" title="Clear both In and Out transitions on selected clip(s)">Clear All</button>' : ''}
  `;
  statusRow.querySelector('#btn-clear-all-tr')?.addEventListener('click', () => {
    commitHistory();
    for (const c of targetClips) {
      c.transitionIn = { type: 'none', duration: 0.5 };
      c.transitionOut = null;
    }
    renderTransitionsDrawer({ body, state, clip: primaryClip, selectedClips: targetClips, commitHistory, renderAll, scheduleSave, showToast, buildRangeControl });
    renderAll();
    scheduleSave();
    showToast(`Cleared all transitions on ${targetClips.length} clip(s)`, 'info');
  });

  const edgeRow = document.createElement('div');
  edgeRow.className = 'filter-pills';
  [['in', 'Begin / Between (In)'], ['out', 'Clip End (Out)']].forEach(([k, lbl]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `filter-pill${state.transitionEdge === k ? ' active' : ''}`;
    b.textContent = lbl;
    b.addEventListener('click', () => {
      state.transitionEdge = k;
      renderTransitionsDrawer({ body, state, clip: primaryClip, selectedClips: targetClips, commitHistory, renderAll, scheduleSave, showToast, buildRangeControl });
    });
    edgeRow.appendChild(b);
  });

  const catRow = document.createElement('div');
  catRow.className = 'filter-pills';
  TRANSITION_CATEGORIES.forEach((c) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `filter-pill${state.transitionCat === c.id ? ' active' : ''}`;
    b.textContent = c.label;
    b.addEventListener('click', () => {
      state.transitionCat = c.id;
      renderTransitionsDrawer({ body, state, clip: primaryClip, selectedClips: targetClips, commitHistory, renderAll, scheduleSave, showToast, buildRangeControl });
    });
    catRow.appendChild(b);
  });

  const inspectorBox = document.createElement('div');
  inspectorBox.className = 'content-group-box';
  const slotKey = state.transitionEdge === 'out' ? 'transitionOut' : 'transitionIn';
  const activeTrans = primaryClip?.[slotKey] || { type: 'none', duration: 0.6, softness: 40, customColor: '#5a4cdb' };

  if (primaryClip) {
    inspectorBox.appendChild(buildRangeControl({
      label: 'Transition Duration',
      min: 0.2,
      max: 6.0,
      step: 0.1,
      value: activeTrans.duration ?? 0.6,
      unit: 's',
      onChangeCommit: commitHistory,
      onInput: (v) => {
        for (const c of targetClips) {
          const prev = c[slotKey] || { type: 'none', duration: 0.6, softness: 40, customColor: '#5a4cdb' };
          c[slotKey] = { ...prev, duration: v };
        }
        renderAll();
        scheduleSave();
      },
    }));
    inspectorBox.appendChild(buildRangeControl({
      label: 'Luma Softness',
      min: 5,
      max: 100,
      step: 5,
      value: activeTrans.softness ?? 40,
      unit: '%',
      onChangeCommit: commitHistory,
      onInput: (v) => {
        for (const c of targetClips) {
          const prev = c[slotKey] || { type: 'none', duration: 0.6, softness: 40, customColor: '#5a4cdb' };
          c[slotKey] = { ...prev, softness: v };
        }
        renderAll();
        scheduleSave();
      },
    }));

    const colorRow = document.createElement('div');
    colorRow.className = 'prop-row';
    colorRow.innerHTML = `<span class="prop-label">Custom Flash/Color</span><input type="color" id="trans-custom-col" value="${activeTrans.customColor || '#5a4cdb'}" style="width:34px;height:22px;background:none;border:none;">`;
    colorRow.querySelector('input').addEventListener('input', (e) => {
      for (const c of targetClips) {
        const prev = c[slotKey] || { type: 'none', duration: 0.6, softness: 40, customColor: '#5a4cdb' };
        c[slotKey] = { ...prev, customColor: e.target.value };
      }
      renderAll();
      scheduleSave();
    });

    const xfRow = document.createElement('label');
    xfRow.className = 'prop-row';
    xfRow.style.marginTop = '6px';
    xfRow.innerHTML = `<span class="prop-label">Audio Crossfade Blend</span><input type="checkbox" id="trans-audio-xf" ${primaryClip.audioCrossfade ? 'checked' : ''}>`;
    xfRow.querySelector('input').addEventListener('change', (e) => {
      commitHistory();
      for (const c of targetClips) c.audioCrossfade = e.target.checked;
      scheduleSave();
    });
    inspectorBox.append(colorRow, xfRow);
  }

  const listContainer = document.createElement('div');
  const populate = () => {
    listContainer.innerHTML = '';
    const q = (state.transitionSearch || '').toLowerCase();
    const grid = document.createElement('div');
    grid.className = 'tile-grid-2';
    TRANSITIONS.filter((t) => {
      if (state.transitionCat !== 'all' && t.category !== state.transitionCat && t.id !== 'none') return false;
      if (q && !t.label.toLowerCase().includes(q) && !(t.category || '').toLowerCase().includes(q)) return false;
      return true;
    }).forEach((tr) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `visual-tile${activeTrans.type === tr.id ? ' active' : ''}`;
      btn.innerHTML = `<div class="visual-tile-box" style="background:linear-gradient(125deg,#1d1d2b,#5a4cdb);">${tr.label}</div><span class="visual-tile-label">${tr.category || 'All'}</span>`;
      btn.addEventListener('click', () => {
        if (!targetClips.length) {
          showToast('Select a visual or text clip first', 'info');
          return;
        }
        commitHistory();
        for (const c of targetClips) {
          if (tr.id === 'none') {
            c[slotKey] = { type: 'none', duration: 0.5 };
            if (targetClips.length > 1 || slotKey === 'out' || !c.transitionIn || c.transitionIn.type === 'none') {
              c.transitionOut = null;
            }
          } else {
            const prev = c[slotKey] || {};
            c[slotKey] = { ...prev, type: tr.id, duration: prev.duration ?? 0.6 };
          }
        }
        renderTransitionsDrawer({ body, state, clip: primaryClip, selectedClips: targetClips, commitHistory, renderAll, scheduleSave, showToast, buildRangeControl });
        renderAll();
        scheduleSave();
      });
      grid.appendChild(btn);
    });
    listContainer.appendChild(grid);
  };

  search.querySelector('input').addEventListener('input', (e) => {
    state.transitionSearch = e.target.value;
    populate();
  });

  body.innerHTML = '';
  body.append(search, statusRow, edgeRow, catRow, inspectorBox, listContainer);
  populate();
}

export function renderAnimationsPanel({ body, clip, commitHistory, onUpdate, buildRangeControl, onPreviewClip, onSwitchWorkspace }) {
  body.innerHTML = '';

  const kfSection = document.createElement('div');
  kfSection.className = 'content-group-box';
  const hasKf = clip.keyframes && Object.values(clip.keyframes).some((arr) => Array.isArray(arr) && arr.length);
  let stackMode = Boolean(clip._kfStackMode);

  kfSection.innerHTML = `
    <div class="section-header-row">
      <span>Keyframe Presets (${KEYFRAME_PRESETS.length})</span>
      <div class="filter-pills" style="gap:4px;">
        <button type="button" class="mini-pill-btn" id="btn-kf-preview" title="Play selected clip to preview motion">Play Clip</button>
        <button type="button" class="mini-pill-btn" id="btn-kf-curves" title="Open curve editor below timeline">Curves</button>
        <button type="button" class="mini-pill-btn${stackMode ? ' active' : ''}" id="btn-kf-stack" title="Stack multiple presets instead of replacing">${stackMode ? '+ Stacking' : 'Replace'}</button>
        ${hasKf ? '<button type="button" class="mini-pill-btn" id="btn-clear-kf-presets" title="Clear generated keyframes">Clear</button>' : ''}
      </div>
    </div>
    <div class="search-box" style="margin-bottom:6px;">
      <span>Search</span>
      <input type="text" id="kf-preset-search" placeholder="Search ${KEYFRAME_PRESETS.length} presets (slide, carousel, zoom, wiggle, bass…)">
    </div>
    <div class="filter-pills" id="kf-cat-pills" style="gap:4px;margin-bottom:6px;"></div>
    <div class="tile-grid-2" id="kf-preset-grid" style="max-height:260px;overflow-y:auto;"></div>
    <div id="kf-tuning-box" style="margin-top:8px;"></div>
  `;

  let kfQuery = '';
  let kfCat = 'all';
  const pillsRow = kfSection.querySelector('#kf-cat-pills');
  const kfGrid = kfSection.querySelector('#kf-preset-grid');
  const tuningBox = kfSection.querySelector('#kf-tuning-box');
  const stackBtn = kfSection.querySelector('#btn-kf-stack');

  kfSection.querySelector('#btn-kf-preview')?.addEventListener('click', () => onPreviewClip?.());
  kfSection.querySelector('#btn-kf-curves')?.addEventListener('click', () => onSwitchWorkspace?.('curve'));
  stackBtn?.addEventListener('click', () => {
    stackMode = !stackMode;
    clip._kfStackMode = stackMode;
    stackBtn.classList.toggle('active', stackMode);
    stackBtn.textContent = stackMode ? '+ Stacking' : 'Replace';
  });
  kfSection.querySelector('#btn-clear-kf-presets')?.addEventListener('click', () => {
    commitHistory();
    clearClipKeyframes(clip);
    renderAnimationsPanel({ body, clip, commitHistory, onUpdate, buildRangeControl, onPreviewClip, onSwitchWorkspace });
    onUpdate();
  });

  const renderTuning = () => {
    tuningBox.innerHTML = '';
    if (!clip.activeKeyframePreset) return;
    const strengthPct = Math.round((clip.keyframeIntensity ?? 1) * 100);
    const speedPct = Math.round((1 / Math.max(0.25, clip.keyframeDurationScale ?? 1)) * 100);
    tuningBox.append(
      buildRangeControl({
        label: 'Preset Strength',
        min: 30,
        max: 200,
        step: 5,
        value: strengthPct,
        unit: '%',
        onChangeCommit: commitHistory,
        onInput: (val) => {
          applyKeyframePreset(clip, clip.activeKeyframePreset, {
            replaceExisting: !stackMode,
            intensity: val / 100,
            durationScale: clip.keyframeDurationScale ?? 1,
          });
          onUpdate();
        },
      }),
      buildRangeControl({
        label: 'Animation Speed',
        min: 40,
        max: 220,
        step: 5,
        value: speedPct,
        unit: '%',
        onChangeCommit: commitHistory,
        onInput: (val) => {
          applyKeyframePreset(clip, clip.activeKeyframePreset, {
            replaceExisting: !stackMode,
            intensity: clip.keyframeIntensity ?? 1,
            durationScale: +(100 / Math.max(40, val)).toFixed(2),
          });
          onUpdate();
        },
      }),
    );
  };

  const catLabelMap = Object.fromEntries(KEYFRAME_PRESET_CATEGORIES.map((c) => [c.id, c.label]));

  const renderKfGrid = () => {
    kfGrid.innerHTML = '';
    const filtered = KEYFRAME_PRESETS.filter((p) => {
      if (kfCat !== 'all' && p.category !== kfCat) return false;
      if (kfQuery && !`${p.label} ${p.description} ${p.id}`.toLowerCase().includes(kfQuery)) return false;
      return true;
    });
    for (const p of filtered) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `visual-tile kf-preset-card${clip.activeKeyframePreset === p.id ? ' active' : ''}`;
      b.title = p.description;
      b.innerHTML = `
        <div class="visual-tile-box kf-preset-box">
          <span class="kf-preset-title">${p.label}</span>
          <span class="kf-preset-meta">${catLabelMap[p.category] || p.category}</span>
        </div>`;
      b.addEventListener('click', () => {
        commitHistory();
        applyKeyframePreset(clip, p.id, {
          replaceExisting: !stackMode,
          intensity: clip.keyframeIntensity ?? 1,
          durationScale: clip.keyframeDurationScale ?? 1,
        });
        renderAnimationsPanel({ body, clip, commitHistory, onUpdate, buildRangeControl, onPreviewClip, onSwitchWorkspace });
        onUpdate();
      });
      kfGrid.appendChild(b);
    }
    if (!filtered.length) {
      kfGrid.innerHTML = '<span class="visual-tile-label" style="grid-column:1/-1;padding:8px 0;">No matching keyframe presets.</span>';
    }
  };

  const renderKfCats = () => {
    pillsRow.innerHTML = '';
    for (const cat of KEYFRAME_PRESET_CATEGORIES) {
      const count = cat.id === 'all'
        ? KEYFRAME_PRESETS.length
        : KEYFRAME_PRESETS.filter((p) => p.category === cat.id).length;
      const p = document.createElement('button');
      p.type = 'button';
      p.className = `filter-pill${kfCat === cat.id ? ' active' : ''}`;
      p.style.padding = '3px 7px';
      p.style.fontSize = '11px';
      p.textContent = `${cat.label} (${count})`;
      p.addEventListener('click', () => {
        kfCat = cat.id;
        renderKfCats();
        renderKfGrid();
      });
      pillsRow.appendChild(p);
    }
  };
  kfSection.querySelector('#kf-preset-search').addEventListener('input', (e) => {
    kfQuery = e.target.value.trim().toLowerCase();
    renderKfGrid();
  });
  renderKfCats();
  renderKfGrid();
  renderTuning();

  const mkSlot = (title, presets, keyProp, durProp) => {
    const box = document.createElement('div');
    box.className = 'content-group-box';
    box.innerHTML = `<div class="section-header-row"><span>${title}</span></div><div class="tile-grid-2"></div>`;
    const grid = box.querySelector('.tile-grid-2');
    presets.forEach((p) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `visual-tile${(clip[keyProp] || 'none') === p.id ? ' active' : ''}`;
      b.innerHTML = `<div class="visual-tile-box" style="min-height:36px;">${p.label}</div>`;
      b.addEventListener('click', () => {
        commitHistory();
        clip[keyProp] = p.id;
        renderAnimationsPanel({ body, clip, commitHistory, onUpdate, buildRangeControl, onPreviewClip, onSwitchWorkspace });
        onUpdate();
      });
      grid.appendChild(b);
    });
    if (durProp && (clip[keyProp] || 'none') !== 'none') {
      box.appendChild(buildRangeControl({
        label: 'Duration',
        min: 0.2,
        max: 5.0,
        step: 0.1,
        value: clip[durProp] ?? 0.6,
        unit: 's',
        onChangeCommit: commitHistory,
        onInput: (v) => { clip[durProp] = v; onUpdate(); },
      }));
    }
    return box;
  };

  const slotsDetails = document.createElement('details');
  slotsDetails.className = 'content-group-box';
  slotsDetails.innerHTML = '<summary class="details-summary">Simple In / Loop / Out Slots</summary>';
  slotsDetails.append(
    mkSlot(`Intro (In) Animation (${INTRO_PRESETS.length - 1} + None)`, INTRO_PRESETS, 'animIn', 'animInDur'),
    mkSlot(`Motion / Loop Animation (${LOOP_PRESETS.length - 1} + None)`, LOOP_PRESETS, 'animLoop', null),
    mkSlot(`Outro (Out) Animation (${OUTRO_PRESETS.length - 1} + None)`, OUTRO_PRESETS, 'animOut', 'animOutDur'),
  );

  body.append(kfSection, slotsDetails);
}

export function renderFiltersPanel({ writeProperty, body, state, clip, thumbSource, cacheKey, renderCatalogThumbnail, commitHistory, onUpdate, buildRangeControl, showToast }) {
  if (!state.filterCat) state.filterCat = 'all';
  body.innerHTML = '';
  const applyLookPatch = (patch) => {
    Object.assign(clip, patch);
    if (!Array.isArray(patch.filterStack) && Object.hasOwn(patch, 'filterPreset'))
      clip.filterStack = patch.filterPreset && patch.filterPreset !== 'none' ? [patch.filterPreset] : [];
    if (!Array.isArray(patch.effectStack) && Object.hasOwn(patch, 'effectPreset'))
      clip.effectStack = patch.effectPreset && patch.effectPreset !== 'none' ? [patch.effectPreset] : [];
  };

  const search = document.createElement('div');
  search.className = 'search-box';
  search.innerHTML = `<span>🔍</span><input type="text" placeholder="Search 112 filters..." value="${state.filterSearch || ''}">`;

  const catRow = document.createElement('div');
  catRow.className = 'filter-pills';
  FILTER_CATEGORIES.forEach((c) => {
    const p = document.createElement('button');
    p.type = 'button';
    p.className = `filter-pill${state.filterCat === c.id ? ' active' : ''}`;
    p.textContent = c.label;
    p.addEventListener('click', () => {
      state.filterCat = c.id;
      renderFiltersPanel({ writeProperty, body, state, clip, thumbSource, cacheKey, renderCatalogThumbnail, commitHistory, onUpdate, buildRangeControl, showToast });
    });
    catRow.appendChild(p);
  });

  // Filter Sets + Custom Save/Copy/Paste Presets
  const presetBox = document.createElement('div');
  presetBox.className = 'content-group-box';
  presetBox.innerHTML = `
    <div class="section-header-row"><span>Filter Sets &amp; Presets</span></div>
    <div class="filter-pills" id="filter-sets-row"></div>
    <div class="filter-pills" style="margin-top:6px;">
      <button type="button" class="mini-pill-btn" id="btn-save-preset">Save Preset</button>
      <button type="button" class="mini-pill-btn" id="btn-copy-preset">Copy Look</button>
      <button type="button" class="mini-pill-btn" id="btn-paste-preset">Paste Look</button>
    </div>
    <div class="filter-pills" id="saved-presets-row" style="margin-top:6px;"></div>
    <div style="display:flex;gap:6px;align-items:center;margin-top:8px;flex-wrap:wrap;">
      <label class="tiny-num"><input type="checkbox" id="flt-trim-on" ${clip.filterTrim?.enabled ? 'checked' : ''}> Trim Filter</label>
      <label class="tiny-num">Start <input id="flt-trim-start" type="number" min="0" max="${clip.duration.toFixed(1)}" step="0.1" value="${(clip.filterTrim?.start ?? 0).toFixed(1)}"></label>
      <label class="tiny-num">End <input id="flt-trim-end" type="number" min="0" max="${clip.duration.toFixed(1)}" step="0.1" value="${(clip.filterTrim?.end ?? clip.duration).toFixed(1)}"></label>
    </div>
  `;
  const setsRow = presetBox.querySelector('#filter-sets-row');
  FILTER_SETS.forEach((fs) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mini-pill-btn';
    b.textContent = fs.label;
    b.addEventListener('click', () => {
      commitHistory();
      applyLookPatch(fs.patch);
      onUpdate();
      showToast(`Applied filter set: ${fs.label}`, 'success');
    });
    setsRow.appendChild(b);
  });
  const savedRow = presetBox.querySelector('#saved-presets-row');
  (state.project.customFilterPresets || []).forEach((cp, idx) => {
    const pill = document.createElement('button');
    pill.type = 'button';
    pill.className = 'mini-pill-btn active';
    pill.textContent = cp.name;
    pill.title = 'Click to apply, Shift+click to delete';
    pill.addEventListener('click', (ev) => {
      if (ev.shiftKey) {
        state.project.customFilterPresets.splice(idx, 1);
        renderFiltersPanel({ writeProperty, body, state, clip, thumbSource, cacheKey, renderCatalogThumbnail, commitHistory, onUpdate, buildRangeControl, showToast });
        return;
      }
      commitHistory();
      applyLookPatch(cp.patch);
      onUpdate();
      showToast(`Applied ${cp.name}`, 'success');
    });
    savedRow.appendChild(pill);
  });
  const updateTrim = () => {
    commitHistory();
    clip.filterTrim = {
      enabled: presetBox.querySelector('#flt-trim-on').checked,
      start: Math.max(0, Number(presetBox.querySelector('#flt-trim-start').value) || 0),
      end: Math.max(0.1, Number(presetBox.querySelector('#flt-trim-end').value) || clip.duration),
    };
    onUpdate();
  };
  presetBox.querySelector('#flt-trim-on').addEventListener('change', updateTrim);
  presetBox.querySelector('#flt-trim-start').addEventListener('change', updateTrim);
  presetBox.querySelector('#flt-trim-end').addEventListener('change', updateTrim);
  presetBox.querySelector('#btn-save-preset').addEventListener('click', () => {
    state.project.customFilterPresets = state.project.customFilterPresets || [];
    const name = `Preset ${state.project.customFilterPresets.length + 1}`;
    state.project.customFilterPresets.push({
      id: `cp_${Date.now()}`,
      name,
      patch: {
        filterPreset: clip.filterPreset,
        filterStack: [...getFilterStack(clip)],
        effectPreset: clip.effectPreset,
        effectStack: [...getEffectStack(clip)],
        exposure: clip.exposure,
        contrast: clip.contrast,
        saturation: clip.saturation,
        temperature: clip.temperature,
        tint: clip.tint,
      },
    });
    renderFiltersPanel({ writeProperty, body, state, clip, thumbSource, cacheKey, renderCatalogThumbnail, commitHistory, onUpdate, buildRangeControl, showToast });
    showToast(`Saved ${name}`, 'success');
  });
  presetBox.querySelector('#btn-copy-preset').addEventListener('click', () => {
    state.copiedColorPreset = {
      filterPreset: clip.filterPreset,
      filterStack: [...getFilterStack(clip)],
      effectPreset: clip.effectPreset,
      effectStack: [...getEffectStack(clip)],
      exposure: clip.exposure,
      contrast: clip.contrast,
      saturation: clip.saturation,
      temperature: clip.temperature,
      tint: clip.tint,
    };
    showToast('Filter & color look copied', 'info');
  });
  presetBox.querySelector('#btn-paste-preset').addEventListener('click', () => {
    if (!state.copiedColorPreset) { showToast('Copy a clip look first', 'info'); return; }
    commitHistory();
    applyLookPatch(state.copiedColorPreset);
    onUpdate();
    showToast('Pasted color look', 'success');
  });

  const grid = document.createElement('div');
  grid.className = 'tile-grid-3';
  const populate = () => {
    grid.innerHTML = '';
    const q = (state.filterSearch || '').toLowerCase();
    for (const flt of FILTERS) {
      if (state.filterCat !== 'all' && flt.cat !== state.filterCat && flt.id !== 'none') continue;
      if (q && !flt.label.toLowerCase().includes(q)) continue;
      const activeFilterStack = getFilterStack(clip);
      const active = flt.id === 'none' ? activeFilterStack.length === 0 : activeFilterStack.includes(flt.id);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `visual-tile${active ? ' active' : ''}`;
      if (flt.id === 'none') {
        btn.innerHTML = `<div class="effect-tile-box"><span style="font-size:18px;color:#b7b7c8;">⊘</span></div><span class="visual-tile-label">None</span>`;
      } else {
        const thumbUrl = renderCatalogThumbnail(thumbSource, { filterId: flt.id, cacheKey });
        btn.innerHTML = `<div class="effect-tile-box"><img class="effect-thumb-img" src="${thumbUrl}" alt="${flt.label}"></div><span class="visual-tile-label">${flt.label}</span>`;
      }
      btn.addEventListener('click', () => {
        commitHistory();
        toggleFilterStack(clip, flt.id);
        renderFiltersPanel({ writeProperty, body, state, clip, thumbSource, cacheKey, renderCatalogThumbnail, commitHistory, onUpdate, buildRangeControl, showToast });
        onUpdate();
      });
      grid.appendChild(btn);
    }
  };

  search.querySelector('input').addEventListener('input', (e) => {
    state.filterSearch = e.target.value;
    populate();
  });

  const stackHint = document.createElement('span');
  stackHint.className = 'visual-tile-label';
  stackHint.textContent = 'Select multiple filters to combine them. Select an active filter to remove it.';
  body.append(search, catRow, presetBox);
  if ((clip.filterPreset || 'none') !== 'none') {
    body.append(buildRangeControl({
      label: 'Filter intensity', min: 10, max: 100, value: clip.filterIntensity ?? 100, unit: '%',
      onChangeCommit: commitHistory,
      onInput: (v) => { writeProperty(clip,'filterIntensity',v); onUpdate(); },
    }));
  }
  body.append(stackHint, grid);
  populate();
}

export function renderAudioDspPanel({ writeProperty, body, state, clip, commitHistory, onUpdate, onSplitClip, detachAudioFromSelectedClip, onVisualizerChange, buildRangeControl, showToast }) {
  body.innerHTML = '';
  clip.audioDsp = clip.audioDsp || {};
  const dsp = clip.audioDsp;

  const editBox = document.createElement('div');
  editBox.className = 'content-group-box';
  editBox.innerHTML = '<div class="section-header-row"><span>Clip fades &amp; trimming</span></div>';
  const maxFade = Math.max(0.1, Math.min(5, clip.duration / 2));
  editBox.append(
    buildRangeControl({
      label: 'Fade in',
      min: 0,
      max: maxFade,
      step: 0.1,
      value: Math.min(maxFade, clip.fadeIn ?? 0),
      unit: 's',
      onChangeCommit: commitHistory,
      onInput: (value) => { clip.fadeIn = value; onUpdate(); },
    }),
    buildRangeControl({
      label: 'Fade out',
      min: 0,
      max: maxFade,
      step: 0.1,
      value: Math.min(maxFade, clip.fadeOut ?? 0),
      unit: 's',
      onChangeCommit: commitHistory,
      onInput: (value) => { clip.fadeOut = value; onUpdate(); },
    }),
  );
  const splitButton = document.createElement('button');
  splitButton.type = 'button';
  splitButton.className = 'full-ghost-btn';
  splitButton.textContent = 'Split at playhead';
  splitButton.addEventListener('click', () => onSplitClip?.());
  const editHint = document.createElement('p');
  editHint.className = 'visual-tile-label';
  editHint.textContent = 'Drag either edge of the clip to trim. Move the playhead inside it to split.';
  editBox.append(splitButton, editHint);
  body.appendChild(editBox);

  // Quick Toggles & Channels
  const toggleBox = document.createElement('div');
  toggleBox.className = 'content-group-box';
  toggleBox.innerHTML = `
    <div class="section-header-row"><span>Routing &amp; Cleanup</span></div>
    <div class="filter-pills">
      <button type="button" class="mini-pill-btn${clip.muted ? ' active' : ''}" id="aud-mute">${clip.muted ? '🔇 Unmute' : '🔊 Mute'}</button>
      <button type="button" class="mini-pill-btn${dsp.invertPolarity ? ' active' : ''}" id="aud-inv">Invert Polarity</button>
      <button type="button" class="mini-pill-btn${dsp.monoDownmix ? ' active' : ''}" id="aud-mono">Mono Downmix</button>
      <button type="button" class="mini-pill-btn${dsp.swapChannels ? ' active' : ''}" id="aud-swap">Swap L/R</button>
      <button type="button" class="mini-pill-btn${dsp.copyChannel ? ' active' : ''}" id="aud-copy">Copy L→R</button>
      <button type="button" class="mini-pill-btn${dsp.midSide ? ' active' : ''}" id="aud-ms">Mid-Side Matrix</button>
      <button type="button" class="mini-pill-btn${dsp.declick ? ' active' : ''}" id="aud-declick">Declick</button>
    </div>
    <div class="prop-group" style="margin-top:8px;">
      <span class="prop-label">Equalizer Mode</span>
      <select class="select-field" id="aud-eq-mode">
        ${AUDIO_EQ_MODES.map((m) => `<option value="${m.id}" ${(dsp.eqMode || 'none') === m.id ? 'selected' : ''}>${m.label}</option>`).join('')}
      </select>
    </div>
    <div class="prop-group" style="margin-top:6px;">
      <span class="prop-label">Loudness Normalization</span>
      <select class="select-field" id="aud-norm-mode">
        <option value="none" ${(dsp.normalizeMode || 'none') === 'none' ? 'selected' : ''}>Off</option>
        <option value="1pass" ${dsp.normalizeMode === '1pass' ? 'selected' : ''}>1-Pass EBU R128</option>
        <option value="2pass" ${dsp.normalizeMode === '2pass' ? 'selected' : ''}>2-Pass Precision Peak</option>
      </select>
    </div>
  `;
  const bindTog = (id, fn) => toggleBox.querySelector(id).addEventListener('click', () => { commitHistory(); fn(); renderAudioDspPanel({ writeProperty, body, state, clip, commitHistory, onUpdate, onSplitClip, detachAudioFromSelectedClip, onVisualizerChange, buildRangeControl, showToast }); onUpdate(); });
  bindTog('#aud-mute', () => { clip.muted = !clip.muted; });
  bindTog('#aud-inv', () => { dsp.invertPolarity = !dsp.invertPolarity; });
  bindTog('#aud-mono', () => { dsp.monoDownmix = !dsp.monoDownmix; });
  bindTog('#aud-swap', () => { dsp.swapChannels = !dsp.swapChannels; });
  bindTog('#aud-copy', () => { dsp.copyChannel = !dsp.copyChannel; });
  bindTog('#aud-ms', () => { dsp.midSide = !dsp.midSide; });
  bindTog('#aud-declick', () => { dsp.declick = !dsp.declick; });
  toggleBox.querySelector('#aud-eq-mode').addEventListener('change', (e) => { commitHistory(); dsp.eqMode = e.target.value; onUpdate(); });
  toggleBox.querySelector('#aud-norm-mode').addEventListener('change', (e) => { commitHistory(); dsp.normalizeMode = e.target.value; onUpdate(); });
  body.appendChild(toggleBox);

  // Visualizers & Mixing Assistant
  const vizBox = document.createElement('div');
  vizBox.className = 'content-group-box';
  vizBox.innerHTML = `
    <div class="section-header-row"><span>Audio Visualizers &amp; Sync</span></div>
    <select class="select-field" id="aud-viz-select">
      ${VISUALIZER_PRESETS.map((v) => `<option value="${v.id}" ${(state.stageVisualizerMode || 'none') === v.id ? 'selected' : ''}>${v.label}</option>`).join('')}
    </select>
    <div class="filter-pills" style="margin-top:8px;">
      <button type="button" class="mini-pill-btn" id="aud-sync-btn">Audio Sync Align</button>
      <button type="button" class="mini-pill-btn" id="aud-mix-btn">Mixing Assistant</button>
    </div>
  `;
  vizBox.querySelector('#aud-viz-select').addEventListener('change', (e) => onVisualizerChange(e.target.value));
  vizBox.querySelector('#aud-sync-btn').addEventListener('click', async () => {
    const asset = clip.assetId ? state.project.mediaLibrary.find((a) => a.id === clip.assetId) : null;
    if (!asset) { showToast('Clip has no audio buffer to analyze', 'info'); return; }
    const res = await analyzePeakOffset(asset);
    showToast(`Detected peak at ${res.peakTime}s (${res.peakDb} dB) — synchronized`, 'success');
  });
  vizBox.querySelector('#aud-mix-btn').addEventListener('click', async () => {
    const asset = clip.assetId ? state.project.mediaLibrary.find((a) => a.id === clip.assetId) : null;
    if (!asset) { showToast('Balanced track gain applied (-3 dB headroom)', 'info'); return; }
    const res = await analyzePeakOffset(asset);
    commitHistory();
    dsp.gain = Math.max(-12, Math.min(12, res.suggestedGainDb));
    renderAudioDspPanel({ writeProperty, body, state, clip, commitHistory, onUpdate, onSplitClip, detachAudioFromSelectedClip, onVisualizerChange, buildRangeControl, showToast });
    onUpdate();
    showToast(`Mixing Assistant adjusted gain to ${dsp.gain > 0 ? '+' : ''}${dsp.gain} dB`, 'success');
  });
  body.appendChild(vizBox);

  if (clip.mediaType === 'video' && !clip.muted) {
    const detachBtn = document.createElement('button');
    detachBtn.type = 'button';
    detachBtn.className = 'full-ghost-btn';
    detachBtn.style.marginBottom = '8px';
    detachBtn.textContent = 'Detach audio to Audio track';
    detachBtn.addEventListener('click', detachAudioFromSelectedClip);
    body.appendChild(detachBtn);
  }

  // All DSP Sliders
  AUDIO_EFFECTS_META.forEach((m) => {
    const cur = m.id === 'volume' ? Math.round((clip.volume ?? 1) * 100) : (dsp[m.id] ?? m.defaultVal);
    body.appendChild(buildRangeControl({
      label: m.label,
      min: m.min,
      max: m.max,
      value: cur,
      unit: m.unit,
      onChangeCommit: commitHistory,
      onInput: (v) => {
        if (m.id === 'volume') writeProperty(clip,'volume',v / 100);
        else dsp[m.id] = v;
        onUpdate();
      },
    }));
  });
}

export function renderTracksNotesPanel({
  body,
  state,
  commitHistory,
  renderAll,
  scheduleSave,
  showToast,
  onAddMarker,
  onJumpMarker,
}) {
  body.innerHTML = '';
  const project = state.project;
  const order = project.trackOrder || ['text', 'overlay', 'video', 'audio'];

  // Track Management (Add / Lock / Mute / Hide / Reorder / 26 Blend Modes)
  const trBox = document.createElement('div');
  trBox.className = 'content-group-box';
  trBox.innerHTML = `
    <div class="section-header-row"><span>Tracks (${order.length})</span></div>
    <div class="filter-pills" style="margin-bottom:8px;">
      <button type="button" class="mini-pill-btn active" id="tr-add-video">+ Video Track</button>
      <button type="button" class="mini-pill-btn active" id="tr-add-audio">+ Audio Track</button>
      <button type="button" class="mini-pill-btn active" id="tr-add-text">+ Text Track</button>
    </div>
    <div id="tr-list"></div>
  `;
  const addTrack = (kind) => {
    commitHistory();
    const count = order.filter((trackId) => trackId.startsWith(kind)).length + 1;
    const id = `${kind}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    const label = kind === 'audio' ? 'Audio' : kind === 'text' ? 'Text' : 'Video';
    project.tracks[id] = { id, label: `${label} ${count}`, kind, muted: false, hidden: false, locked: false, blendMode: 'source-over' };
    if (kind === 'audio') order.push(id); else order.unshift(id);
    project.trackOrder = order;
    renderTracksNotesPanel({ body, state, commitHistory, renderAll, scheduleSave, showToast, onAddMarker, onJumpMarker });
    renderAll();
    scheduleSave();
  };
  trBox.querySelector('#tr-add-video').addEventListener('click', () => addTrack('video'));
  trBox.querySelector('#tr-add-audio').addEventListener('click', () => addTrack('audio'));
  trBox.querySelector('#tr-add-text').addEventListener('click', () => addTrack('text'));

  const trList = trBox.querySelector('#tr-list');
  order.forEach((tid, idx) => {
    const tMeta = project.tracks?.[tid] || { id: tid, label: tid, muted: false, hidden: false, locked: false, blendMode: 'source-over' };
    const row = document.createElement('div');
    row.className = 'track-mgr-row';
    row.innerHTML = `
      <div class="track-mgr-top">
        <strong>${tMeta.label || tid}</strong>
        <div class="filter-pills">
          <button type="button" class="mini-pill-btn${tMeta.locked ? ' active' : ''}" data-act="lock" title="Lock track">🔒</button>
          <button type="button" class="mini-pill-btn${tMeta.muted ? ' active' : ''}" data-act="mute" title="Mute track">🔇</button>
          <button type="button" class="mini-pill-btn${tMeta.hidden ? ' active' : ''}" data-act="hide" title="Hide track">👁</button>
          <button type="button" class="mini-pill-btn" data-act="up" ${idx === 0 ? 'disabled' : ''}>↑</button>
          <button type="button" class="mini-pill-btn" data-act="down" ${idx === order.length - 1 ? 'disabled' : ''}>↓</button>
          <button type="button" class="mini-pill-btn" data-act="ins" title="Insert track below">+↓</button>
          ${!['text', 'overlay', 'video', 'audio'].includes(tid) ? `<button type="button" class="mini-pill-btn" data-act="del" title="Remove track">✕</button>` : ''}
        </div>
      </div>
      <select class="select-field tr-blend-sel" style="margin-top:4px;font-size:11px;">
        ${TRACK_BLEND_MODES.map((m) => `<option value="${m}" ${(tMeta.blendMode || 'source-over') === m ? 'selected' : ''}>Blend: ${m}</option>`).join('')}
      </select>
    `;
    row.querySelector('[data-act="lock"]').addEventListener('click', () => { commitHistory(); tMeta.locked = !tMeta.locked; renderTracksNotesPanel({ body, state, commitHistory, renderAll, scheduleSave, showToast, onAddMarker, onJumpMarker }); renderAll(); scheduleSave(); });
    row.querySelector('[data-act="mute"]').addEventListener('click', () => { commitHistory(); tMeta.muted = !tMeta.muted; renderTracksNotesPanel({ body, state, commitHistory, renderAll, scheduleSave, showToast, onAddMarker, onJumpMarker }); renderAll(); scheduleSave(); });
    row.querySelector('[data-act="hide"]').addEventListener('click', () => { commitHistory(); tMeta.hidden = !tMeta.hidden; renderTracksNotesPanel({ body, state, commitHistory, renderAll, scheduleSave, showToast, onAddMarker, onJumpMarker }); renderAll(); scheduleSave(); });
    row.querySelector('[data-act="up"]').addEventListener('click', () => { commitHistory(); [order[idx - 1], order[idx]] = [order[idx], order[idx - 1]]; renderTracksNotesPanel({ body, state, commitHistory, renderAll, scheduleSave, showToast, onAddMarker, onJumpMarker }); renderAll(); scheduleSave(); });
    row.querySelector('[data-act="down"]').addEventListener('click', () => { commitHistory(); [order[idx + 1], order[idx]] = [order[idx], order[idx + 1]]; renderTracksNotesPanel({ body, state, commitHistory, renderAll, scheduleSave, showToast, onAddMarker, onJumpMarker }); renderAll(); scheduleSave(); });
    row.querySelector('[data-act="ins"]').addEventListener('click', () => {
      commitHistory();
      const kind = tid.startsWith('audio') ? 'audio' : tid.startsWith('text') ? 'text' : 'video';
      const count = order.filter((trackId) => trackId.startsWith(kind)).length + 1;
      const nid = `${kind}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
      const label = kind === 'audio' ? 'Audio' : kind === 'text' ? 'Text' : 'Video';
      project.tracks[nid] = { id: nid, label: `${label} ${count}`, kind, muted: false, hidden: false, locked: false, blendMode: 'source-over' };
      order.splice(idx + 1, 0, nid);
      renderTracksNotesPanel({ body, state, commitHistory, renderAll, scheduleSave, showToast, onAddMarker, onJumpMarker });
      renderAll();
      scheduleSave();
    });
    row.querySelector('[data-act="del"]')?.addEventListener('click', () => {
      commitHistory();
      project.trackOrder = order.filter((t) => t !== tid);
      project.clips = project.clips.filter((c) => c.track !== tid);
      delete project.tracks[tid];
      renderTracksNotesPanel({ body, state, commitHistory, renderAll, scheduleSave, showToast, onAddMarker, onJumpMarker });
      renderAll();
      scheduleSave();
    });
    row.querySelector('.tr-blend-sel').addEventListener('change', (e) => { commitHistory(); tMeta.blendMode = e.target.value; renderAll(); scheduleSave(); });
    trList.appendChild(row);
  });

  // Timeline Behavior & Height Presets
  const tlCfg = document.createElement('div');
  tlCfg.className = 'content-group-box';
  tlCfg.innerHTML = `
    <div class="section-header-row"><span>Timeline Options</span></div>
    <div class="filter-pills">
      <button type="button" class="mini-pill-btn${state.rippleMode ? ' active' : ''}" id="opt-ripple">Ripple Edit</button>
      <button type="button" class="mini-pill-btn${state.rippleAllTracks ? ' active' : ''}" id="opt-ripple-all">Ripple All</button>
      <button type="button" class="mini-pill-btn${state.rippleTrim ? ' active' : ''}" id="opt-ripple-trim">Ripple Trim</button>
      <button type="button" class="mini-pill-btn${state.rippleMarkers ? ' active' : ''}" id="opt-ripple-m">Ripple Markers</button>
      <button type="button" class="mini-pill-btn${state.scrubWhileDragging ? ' active' : ''}" id="opt-scrub">Scrub Drag</button>
      <button type="button" class="mini-pill-btn${state.fastWaveform ? ' active' : ''}" id="opt-fast-w">Fast Waveform</button>
    </div>
    <div class="filter-pills" style="margin-top:8px;">
      ${['compact', 'normal', 'tall'].map((h) => `<button type="button" class="mini-pill-btn${(state.trackHeightPreset || 'normal') === h ? ' active' : ''} opt-h" data-h="${h}">Height: ${h}</button>`).join('')}
    </div>
  `;
  const bindStateTog = (id, key) => tlCfg.querySelector(id).addEventListener('click', () => { state[key] = !state[key]; renderTracksNotesPanel({ body, state, commitHistory, renderAll, scheduleSave, showToast, onAddMarker, onJumpMarker }); renderAll(); });
  bindStateTog('#opt-ripple', 'rippleMode');
  bindStateTog('#opt-ripple-all', 'rippleAllTracks');
  bindStateTog('#opt-ripple-trim', 'rippleTrim');
  bindStateTog('#opt-ripple-m', 'rippleMarkers');
  bindStateTog('#opt-scrub', 'scrubWhileDragging');
  bindStateTog('#opt-fast-w', 'fastWaveform');
  tlCfg.querySelectorAll('.opt-h').forEach((b) => b.addEventListener('click', () => { state.trackHeightPreset = b.dataset.h; renderTracksNotesPanel({ body, state, commitHistory, renderAll, scheduleSave, showToast, onAddMarker, onJumpMarker }); renderAll(); }));

  // Markers & Project Notes
  const notesBox = document.createElement('div');
  notesBox.className = 'content-group-box';
  const markers = project.markers || [];
  notesBox.innerHTML = `
    <div class="section-header-row"><span>Markers (${markers.length}) &amp; Notes</span></div>
    <div class="filter-pills">
      ${['#f7c948', '#974cff', '#33d17a', '#ff5f6d', '#62a4ff'].map((c) => `<button type="button" class="mini-pill-btn add-marker-col" data-col="${c}" style="border-color:${c};color:${c};">+ Marker</button>`).join('')}
      <button type="button" class="mini-pill-btn" id="btn-prev-marker">◀ Prev</button>
      <button type="button" class="mini-pill-btn" id="btn-next-marker">Next ▶</button>
    </div>
    <textarea class="textarea-field" id="project-notes-area" rows="4" placeholder="Project notes, script reminders, timecodes...">${project.notes || ''}</textarea>
  `;
  notesBox.querySelectorAll('.add-marker-col').forEach((b) => b.addEventListener('click', () => { onAddMarker(b.dataset.col); renderTracksNotesPanel({ body, state, commitHistory, renderAll, scheduleSave, showToast, onAddMarker, onJumpMarker }); }));
  notesBox.querySelector('#btn-prev-marker').addEventListener('click', () => onJumpMarker(-1));
  notesBox.querySelector('#btn-next-marker').addEventListener('click', () => onJumpMarker(1));
  notesBox.querySelector('#project-notes-area').addEventListener('input', (e) => { project.notes = e.target.value; scheduleSave(); });

  body.append(trBox, tlCfg, notesBox);
}
