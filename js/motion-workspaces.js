import { CURVE_PRESETS, CURVE_PRESET_LIST, INTERPOLATION_MODES, EASING_DIRECTIONS, evaluateEasing, KEYFRAME_PRESETS, KEYFRAME_PRESET_CATEGORIES, applyKeyframePreset, clearClipKeyframes } from './animations-engine.js';
import { motionProperties, cameraProps, valueAt, setKey } from './composition.js';

function node(tag, cls, text) {
  const el = document.createElement(tag);
  el.className = cls;
  if (text !== undefined) el.textContent = text;
  return el;
}

export function renderMotionWorkspace({
  container,
  root,
  originTime,
  open,
  parent,
  target,
  rows,
  state,
  recorder,
  select,
  seek,
  save,
  history,
  record,
  change,
  timing,
  reorder,
  context,
  play,
}) {
  const scroll = container.querySelector('.motion-grid-scroll');
  const left = scroll?.scrollLeft || 0,
    top = scroll?.scrollTop || 0;
  container.replaceChildren();
  if (!root) {
    container.append(node('div', 'motion-empty-msg', 'Select a timeline clip to edit its keyframes.'));
    return;
  }
  const px = state.pxPerSec,
    duration = root.duration;
  const width = Math.max(duration * px + 16, container.clientWidth - 188);
  const toolbar = node('div', 'motion-toolbar');
  const button = (parent, label, action, cls = '') => {
    const b = node('button', 'mini-pill-btn ' + cls, label);
    b.type = 'button';
    b.onclick = action;
    parent.append(b);
    return b;
  };
  if (!recorder.active) button(toolbar, '● Record', () => record('start'), 'record-button');
  else {
    button(toolbar, recorder.paused ? '▶ Resume' : 'Ⅱ Pause', () =>
      record(recorder.paused ? 'resume' : 'pause'),
    );
    button(toolbar, '■ Stop', () => record('stop'));
    button(toolbar, 'Cancel', () => record('cancel'));
  }
  button(
    toolbar,
    'Auto key',
    () => {
      state.autoKey = !state.autoKey;
      save(false);
    },
    state.autoKey ? 'active' : '',
  );
  if (state.camera)
    button(toolbar, 'Reset view', () => {
      history();
      for (const p of cameraProps) change(root, p, motionProperties[p][1]);
      save();
    });
  if (parent) button(toolbar, '↑ Parent', () => open(parent));
  if (play) button(toolbar, '▶ Play Clip', () => play(originTime));
  toolbar.append(node('strong', 'motion-clip-title', root.label || 'Clip'));
  const kfTarget = target || root;
  const presetSel = node('select', 'motion-select');
  presetSel.title = `Apply one of ${KEYFRAME_PRESETS.length} predefined keyframe presets`;
  presetSel.add(new Option(`✦ Keyframe Presets (${KEYFRAME_PRESETS.length})`, ''));
  for (const cat of KEYFRAME_PRESET_CATEGORIES) {
    if (cat.id === 'all') continue;
    const grp = document.createElement('optgroup');
    grp.label = cat.label;
    for (const p of KEYFRAME_PRESETS.filter((item) => item.category === cat.id)) {
      grp.append(new Option(p.label, p.id));
    }
    if (grp.children.length) presetSel.append(grp);
  }
  presetSel.value = kfTarget.activeKeyframePreset || '';
  presetSel.onchange = () => {
    if (!presetSel.value) return;
    history();
    applyKeyframePreset(kfTarget, presetSel.value);
    save();
  };
  toolbar.append(presetSel);
  if (kfTarget.keyframes && Object.keys(kfTarget.keyframes).length) {
    button(toolbar, 'Clear Keys', () => {
      history();
      clearClipKeyframes(kfTarget);
      save();
    });
  }
  if (state.camera)
    toolbar.append(node('span', 'motion-camera-hint', '3D POV · keyframe camera and layer depth'));
  if (state.camera) {
    const views = node('div', 'motion-camera-views');
    for (const view of [
      { label: 'Front', pitch: 0, yaw: 0 },
      { label: 'Left', pitch: 0, yaw: -40 },
      { label: 'Right', pitch: 0, yaw: 40 },
      { label: 'Up', pitch: 35, yaw: 0 },
      { label: 'Down', pitch: -35, yaw: 0 },
    ]) {
      button(views, view.label, () => {
        history();
        const t = (root.motionOffset || 0) + Math.max(0, Math.min(root.duration, state.currentTime - originTime));
        setKey(root, 'cameraPitch', t, view.pitch);
        setKey(root, 'cameraYaw', t, view.yaw);
        save();
      });
    }
    toolbar.append(views);
  }
  const clock = node('output', 'motion-clock');
  toolbar.append(clock);
  container.append(toolbar);
  const propsList = state.camera ? cameraProps : Object.keys(motionProperties).filter((p) => !cameraProps.includes(p));
  if (state.workspaceMode === 'curve') {
    const activeProp = state.key?.prop || 'scale';
    const keys = target?.keyframes?.[activeProp] || [];
    const activeKey = keys.find((k) => k.time === state.key?.time) || keys[0] || null;
    const bez = activeKey?.bezier || CURVE_PRESETS.Smooth;
    const mode = activeKey?.interp || bez.mode || 'Cubic';
    const dir = activeKey?.easeDir || bez.dir || 'Ease In-Out';

    const curveWrap = node('div', 'curve-editor-grid');
    const propSel = node('select', 'motion-select');
    for (const p of propsList) propSel.add(new Option(motionProperties[p][0], p));
    propSel.value = activeProp;
    propSel.onchange = () => {
      const k = target?.keyframes?.[propSel.value]?.[0];
      state.key = { id: target.id, prop: propSel.value, time: k ? k.time : 0 };
      select(target, state.camera);
    };
    const addKBtn = node('button', 'mini-pill-btn active', '+ Add ◆ at Playhead');
    addKBtn.type = 'button';
    addKBtn.onclick = () => {
      history();
      const t = Math.max(0, Math.min(target.duration, state.currentTime - originTime));
      setKey(target, propSel.value, t, valueAt(target, propSel.value, t));
      state.key = { id: target.id, prop: propSel.value, time: Math.round(t * 1000) / 1000 };
      select(target, state.camera);
      save();
    };
    toolbar.append(propSel, addKBtn);

    const W = 280, H = 136, pad = 16;
    const pts = [];
    for (let i = 0; i <= 40; i += 1) {
      const tt = i / 40;
      const yy = evaluateEasing(tt, mode, dir, bez);
      pts.push(`${(pad + tt * (W - pad * 2)).toFixed(1)},${(H - pad - yy * (H - pad * 2)).toFixed(1)}`);
    }
    const p1x = pad + (bez.p1x ?? 0.42) * (W - pad * 2);
    const p1y = H - pad - (bez.p1y ?? 0) * (H - pad * 2);
    const p2x = pad + (bez.p2x ?? 0.58) * (W - pad * 2);
    const p2y = H - pad - (bez.p2y ?? 1) * (H - pad * 2);

    const svgBox = node('div', 'curve-svg-box');
    svgBox.innerHTML = `
      <svg viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
        <rect x="${pad}" y="${pad}" width="${W - pad * 2}" height="${H - pad * 2}" fill="#0f101a" stroke="#2c2d42" rx="4" />
        <line x1="${pad}" y1="${H - pad}" x2="${p1x}" y2="${p1y}" stroke="#62a4ff" stroke-dasharray="3 2" />
        <line x1="${W - pad}" y1="${pad}" x2="${p2x}" y2="${p2y}" stroke="#e356ff" stroke-dasharray="3 2" />
        <polyline fill="none" stroke="#974cff" stroke-width="2.5" points="${pts.join(' ')}" />
        <circle class="curve-handle" data-handle="p1" cx="${p1x}" cy="${p1y}" r="6" fill="#62a4ff" />
        <circle class="curve-handle" data-handle="p2" cx="${p2x}" cy="${p2y}" r="6" fill="#e356ff" />
      </svg>
    `;
    const svg = svgBox.querySelector('svg');
    svg.querySelectorAll('.curve-handle').forEach((dot) => {
      dot.addEventListener('pointerdown', (ev) => {
        if (!activeKey) return;
        const h = dot.dataset.handle;
        const rect = svg.getBoundingClientRect();
        drag(ev, (mEv) => {
          const nx = Math.max(0, Math.min(1, (mEv.clientX - rect.left - pad) / (W - pad * 2)));
          const ny = Math.max(-0.4, Math.min(1.4, 1 - (mEv.clientY - rect.top - pad) / (H - pad * 2)));
          activeKey.interp = 'Custom Bézier';
          activeKey.bezier = { ...CURVE_PRESETS.Smooth, ...activeKey.bezier, [`${h}x`]: +nx.toFixed(2), [`${h}y`]: +ny.toFixed(2) };
          dot.setAttribute('cx', pad + nx * (W - pad * 2));
          dot.setAttribute('cy', H - pad - ny * (H - pad * 2));
        }, () => { history(); save(); });
      });
    });

    const presetCol = node('div', 'curve-controls-col');
    const pRow = node('div', 'curve-row');
    CURVE_PRESET_LIST.forEach((cp) => {
      const pb = node('button', 'mini-pill-btn', cp.label);
      pb.type = 'button';
      pb.onclick = () => {
        const k = activeKey || (() => {
          setKey(target, activeProp, 0, valueAt(target, activeProp, 0));
          return target.keyframes[activeProp][0];
        })();
        history();
        k.interp = 'Custom Bézier';
        k.easeDir = cp.dir;
        k.bezier = { p1x: cp.p1x, p1y: cp.p1y, p2x: cp.p2x, p2y: cp.p2y };
        state.key = { id: target.id, prop: activeProp, time: k.time };
        save();
      };
      pRow.append(pb);
    });
    presetCol.append(node('span', 'motion-label', 'Quick Curve Presets (drag P1 blue / P2 magenta on graph):'), pRow);
    curveWrap.append(svgBox, presetCol);
    container.append(curveWrap);
    return;
  }

  const scroller = node('div', 'motion-grid-scroll' + (state.workspaceMode === 'dopesheet' ? ' dopesheet-mode' : '')),
    grid = node('div', 'motion-grid');
  grid.style.setProperty('--time-width', width + 'px');
  grid.style.setProperty('--tick', px * (px < 28 ? 5 : 2) + 'px');
  container.append(scroller);
  scroller.append(grid);
  function row(label, cls) {
    const r = node('div', 'motion-row ' + cls),
      head = node('div', 'motion-head', label);
    const lane = node('div', 'motion-track');
    r.append(head, lane);
    grid.append(r);
    return { head, lane };
  }
  const ruler = row('Time', 'motion-ruler').lane;
  for (let t = 0; t * px < width; t += px < 28 ? 5 : 2) {
    const tick = node('span', 'motion-tick', t + 's');
    tick.style.left = t * px + 'px';
    ruler.append(tick);
  }
  function timeAt(e, lane) {
    return Math.max(0, Math.min(duration, (e.clientX - lane.getBoundingClientRect().left) / px));
  }
  function drag(e, move, end) {
    e.preventDefault();
    const up = (event) => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
      end(event);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
  }
  ruler.onpointerdown = (e) => {
    const rect = ruler.getBoundingClientRect();
    const scrub = (ev) =>
      seek(originTime + Math.max(0, Math.min(duration, (ev.clientX - rect.left) / px)), false);
    scrub(e);
    drag(e, scrub, (ev) => {
      scrub(ev);
      save(false);
    });
  };
  for (const { clip, start, camera } of rows) {
    const selected = clip === target && camera === state.camera;
    const props = camera
      ? cameraProps
      : Object.keys(motionProperties).filter((p) => !cameraProps.includes(p));
    const expanded = state.expanded.has(clip.id + camera);
    const { head, lane } = row('', selected ? 'current' : '');
    const label = camera ? 'Camera POV' : clip.label || clip.text?.content || 'Clip';
    if (!camera && clip.children) head.classList.add('motion-compound-head');
    const toggle = button(head, expanded ? '▾' : '▸', () => {
      const id = clip.id + camera;
      if (expanded) state.expanded.delete(id);
      else state.expanded.add(id);
      select(clip, camera);
    });
    toggle.title = 'Show or hide property lanes';
    if (clip.children && clip !== root) {
      const childKey = `children:${clip.id}`;
      const childToggle = button(head, state.expanded.has(childKey) ? '▾' : '▸', () => {
        if (state.expanded.has(childKey)) state.expanded.delete(childKey);
        else state.expanded.add(childKey);
        select(clip, false);
      }, 'motion-nested-toggle');
      childToggle.title = state.expanded.has(childKey) ? 'Hide nested clips' : 'Show nested clips';
      childToggle.setAttribute('aria-expanded', String(state.expanded.has(childKey)));
    }
    button(head, label, (e) => select(clip, camera, e.shiftKey), 'motion-name');
    if (clip.children && clip !== root) button(head, '↳', () => open(clip)).title = 'Open compound';
    if (clip !== root) {
      head.draggable = true;
      head.ondragstart = (e) => e.dataTransfer.setData('text/clip-order', clip.id);
      head.ondragover = (e) => e.preventDefault();
      head.ondrop = (e) => {
        e.preventDefault();
        reorder(e.dataTransfer.getData('text/clip-order'), clip.id);
      };
    }
    const bar = node(
      'div',
      'motion-span' +
        (camera ? ' camera' : '') +
        (selected || (clip !== root && state.multi.has(clip.id)) ? ' marked' : ''),
    );
    bar.style.left = start * px + 'px';
    bar.style.width = clip.duration * px + 'px';
    lane.append(bar);
    for (const t of new Set(props.flatMap((p) => (clip.keyframes?.[p] || []).map((k) => k.time)))) {
      const diamond = node('i', 'motion-summary-key');
      diamond.style.left = (t - (clip.motionOffset || 0)) * px + 'px';
      bar.append(diamond);
    }
    for (const edge of ['left', 'right']) {
      const grip = node('span', 'motion-grip ' + edge);
      grip.dataset.edge = edge;
      bar.append(grip);
    }
    bar.oncontextmenu = (e) => {
      e.preventDefault();
      select(clip, camera, false, true);
      context(clip, e.clientX, e.clientY);
    };
    bar.title = label + ' · ' + clip.duration.toFixed(2) + ' s';
    bar.onpointerdown = (e) => {
      if (e.button !== 0) return;
      const x = e.clientX,
        edge = e.target.dataset.edge;
      const delta = (ev) => (ev.clientX - x) / px;
      const keepSelection = state.multi.has(clip.id);
      drag(
        e,
        (ev) => {
          bar.style.opacity = '.8';
          if (!edge) bar.style.transform = 'translateX(' + (ev.clientX - x) + 'px)';
        },
        (ev) => {
          select(clip, camera, e.shiftKey, keepSelection && Math.abs(ev.clientX - x) > 3);
          if (Math.abs(ev.clientX - x) > 3) timing(clip, edge, delta(ev));
        },
      );
    };
    if (state.workspaceMode === 'dopesheet') {
      // Dope sheet compact mode automatically expands keyframed/motion rows cleanly
      for (const prop of props.filter((p) => (clip.keyframes?.[p] || []).length > 0)) {
        const [name] = motionProperties[prop];
        const { lane: l } = row(name, 'property-row compact');
        const keys = clip.keyframes?.[prop] || [];
        const origin = start - (clip.motionOffset || 0);
        for (const key of keys) {
          const at = origin + key.time;
          if (at < start - 0.001 || at > start + clip.duration + 0.001) continue;
          const dot = node('button', 'kf-diamond' + (state.key?.id === clip.id && state.key.prop === prop && state.key.time === key.time ? ' active' : ''));
          dot.title = `${name} · ${key.time.toFixed(2)}s · ${key.value}`;
          dot.style.left = at * px + 'px';
          dot.onclick = () => {
            select(clip, camera);
            state.key = { id: clip.id, prop, time: key.time };
            seek(originTime + origin + key.time);
          };
          l.append(dot);
        }
      }
      continue;
    }
    if (!expanded) continue;
    for (const prop of props) {
      const [name, , step] = motionProperties[prop];
      const { head: h, lane: l } = row('', 'property-row');
      h.append(node('span', 'property-name', name));
      const local =
        Math.max(0, Math.min(clip.duration, state.currentTime - originTime - start)) +
        (clip.motionOffset || 0);
      const input = node('input', 'motion-value');
      input.type = 'number';
      input.step = step;
      input.value = +valueAt(clip, prop, local).toFixed(3);
      input.setAttribute('aria-label', name);
      input.onchange = () => {
        if (Number.isFinite(input.valueAsNumber)) {
          select(clip, camera);
          history();
          change(clip, prop, input.valueAsNumber);
          save();
        }
      };
      h.append(input);
      button(h, '◇', () => {
        history();
        setKey(clip, prop, local, valueAt(clip, prop, local));
        state.key = { id: clip.id, prop, time: local };
        select(clip, camera);
        save();
      }).title = 'Add keyframe';
      const keys = clip.keyframes?.[prop] || [];
      const origin = start - (clip.motionOffset || 0);
      if (keys.length > 1) {
        const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        const line = document.createElementNS(svg.namespaceURI, 'polyline');
        const values = keys.map((k) => k.value),
          min = Math.min(...values),
          range = Math.max(...values) - min || 1;
        const points = [];
        for (let x = Math.max(0, origin * px); x <= Math.min(width, (start + clip.duration) * px); x += 3)
          points.push(x + ',' + (23 - (18 * (valueAt(clip, prop, x / px - origin) - min)) / range));
        line.setAttribute('points', points.join(' '));
        svg.append(line);
        l.append(svg);
      }
      for (const key of keys) {
        const at = origin + key.time;
        if (at < start - 0.001 || at > start + clip.duration + 0.001) continue;
        const active = state.key?.id === clip.id && state.key.prop === prop && state.key.time === key.time;
        const dot = node('button', 'kf-diamond' + (active ? ' active' : ''));
        dot.title = name + ' · ' + key.time.toFixed(2) + 's · ' + key.value;
        dot.style.left = at * px + 'px';
        l.append(dot);
        dot.onpointerdown = (e) => {
          e.stopPropagation();
          const x = e.clientX;
          drag(
            e,
            (ev) => (dot.style.left = at * px + ev.clientX - x + 'px'),
            (ev) => {
              if (Math.abs(ev.clientX - x) > 2) {
                history();
                let t = key.time + (ev.clientX - x) / px;
                if (state.snapEnabled) t = Math.round(t * 30) / 30;
                key.time = +Math.max(
                  clip.motionOffset || 0,
                  Math.min((clip.motionOffset || 0) + clip.duration, t),
                ).toFixed(3);
                clip.keyframes[prop] = keys
                  .filter((k) => k === key || k.time !== key.time)
                  .sort((a, b) => a.time - b.time);
              }
              select(clip, camera);
              state.key = { id: clip.id, prop, time: key.time };
              seek(originTime + origin + key.time);
              save();
            },
          );
        };
      }
      l.onclick = (e) => {
        if (e.target === l) seek(originTime + timeAt(e, l));
      };
    }
  }
  const playhead = node('div', 'motion-cursor');
  grid.append(playhead);
  const key = target?.keyframes?.[state.key?.prop]?.find(
    (k) => k.time === state.key.time && state.key.id === target.id,
  );
  if (key) {
    for (const quickName of ['Smooth', 'Punch', 'Bounce', 'Even']) {
      const cfg = CURVE_PRESETS[quickName];
      if (!cfg) continue;
      button(toolbar, quickName, () => {
        history();
        key.interp = cfg.mode;
        key.easeDir = cfg.dir;
        key.bezier = { p1x: cfg.p1x, p1y: cfg.p1y, p2x: cfg.p2x, p2y: cfg.p2y };
        save();
      }, key.interp === cfg.mode && key.easeDir === cfg.dir ? 'active' : '');
    }
    const options = (values, current, apply) => {
      const sel = node('select', 'motion-select');
      for (const v of values) sel.add(new Option(v, v));
      sel.value = current;
      sel.onchange = () => {
        history();
        apply(sel.value);
        save();
      };
      toolbar.append(sel);
    };
    options([...INTERPOLATION_MODES, 'Custom Bézier'], key.interp || 'Linear', (v) => {
      key.interp = v;
      if(v==='Custom Bézier')key.bezier ??= {...CURVE_PRESETS.Smooth};
    });
    options(EASING_DIRECTIONS, key.easeDir || 'Ease In-Out', (v) => {
      key.easeDir = v;
    });
    if (key.interp === 'Custom Bézier')
      for (const axis of ['p1x', 'p1y', 'p2x', 'p2y']) {
        const field = node('input', 'motion-value');
        field.type = 'number';
        field.step = '.05';
        field.title = axis;
        field.value = (key.bezier || CURVE_PRESETS.Smooth)[axis];
        field.onchange = () => {
          if (!Number.isFinite(field.valueAsNumber)) return;
          history();
          key.bezier = {
            ...CURVE_PRESETS.Smooth,
            ...key.bezier,
            [axis]: axis.endsWith('x') ? Math.max(0, Math.min(1, field.valueAsNumber)) : field.valueAsNumber,
          };
          save();
        };
        const label=node('label','tiny-num',axis.toUpperCase());label.append(field);toolbar.append(label);
      }
    button(toolbar, 'Duplicate ◆', () => state.keyAction('duplicate'));
    button(toolbar, 'Delete ◆', () => state.keyAction('delete'));
  }
  scroller.scrollLeft = left;
  scroller.scrollTop = top;
  updateMotionClock(container, state.currentTime - originTime, px);
}
export function updateMotionClock(container, time, px, autoScroll = false) {
  const cursor = container.querySelector('.motion-cursor');
  if (cursor) {
    const x = Math.max(0, time) * px;
    cursor.style.left = 'calc(var(--head-width) + ' + x + 'px)';
    container.querySelector('.motion-clock').value = time.toFixed(2) + ' s';
    if (autoScroll) {
      const scroller = container.querySelector('.motion-grid-scroll');
      const headW = container.querySelector('.motion-head')?.offsetWidth || 180;
      const trackVisW = scroller ? scroller.clientWidth - headW : 0;
      if (scroller && trackVisW > 40) {
        const left = scroller.scrollLeft;
        const rightPad = Math.min(72, trackVisW * 0.2);
        if (x > left + trackVisW - rightPad) {
          scroller.scrollLeft = Math.max(0, x - Math.min(trackVisW * 0.25, 160));
        } else if (x < left + 16) {
          scroller.scrollLeft = Math.max(0, x - 32);
        }
      }
    }
  }
}
