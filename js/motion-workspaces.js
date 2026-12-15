import { CURVE_PRESETS, INTERPOLATION_MODES, EASING_DIRECTIONS } from './animations-engine.js';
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
  toolbar.append(node('strong', 'motion-clip-title', root.label || 'Clip'));
  const clock = node('output', 'motion-clock');
  toolbar.append(clock);
  container.append(toolbar);
  const scroller = node('div', 'motion-grid-scroll'),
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
    const label = camera ? 'Camera' : clip.label || clip.text?.content || 'Clip';
    const toggle = button(head, expanded ? '▾' : '▸', () => {
      const id = clip.id + camera;
      if (expanded) state.expanded.delete(id);
      else state.expanded.add(id);
      select(clip, camera);
    });
    toggle.title = 'Show or hide property lanes';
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
export function updateMotionClock(container, time, px) {
  const cursor = container.querySelector('.motion-cursor');
  if (cursor) {
    cursor.style.left = 'calc(var(--head-width) + ' + Math.max(0, time) * px + 'px)';
    container.querySelector('.motion-clock').value = time.toFixed(2) + ' s';
  }
}
