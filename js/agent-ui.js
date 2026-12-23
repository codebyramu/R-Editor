/**
 * Ramu Editor AI Video Agent UI & Review Workflow.
 * Provides the docked AI Studio sidebar, Sticky Ring-Loop API key manager modal,
 * live stage vision sampling, tool progress chips, and Accept / Reject diff review.
 */

import { GEMINI_MODELS, GeminiKeyPool } from './agent-gemini.js';
import {
  buildEditorSnapshot,
  buildAgentSystemPrompt,
  getFullCapabilityCatalog,
  searchCatalog,
} from './agent-catalog.js';
import { AGENT_TOOL_DECLARATIONS, createAgentExecutor } from './agent-tools.js';

const STARTER_PROMPTS = [
  'Make this cinematic',
  'Remove silent pauses',
  'Add title at top-mid',
  'Balance audio tracks',
  'Audit timeline & export',
];

const READ_ONLY_TOOL_RE = /^(get_|list_|inspect_|search_|read_|audit_|sample_|snapshot|check_|analyze_)/i;

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function renderRichText(text) {
  const safe = escapeHtml(text || '');
  const lines = safe.split('\n');
  const blocks = [];
  let inList = false;

  const formatInline = (line) =>
    line
      .replace(/`([^`]+)`/g, '<code>$1</code>')
      .replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (/^[-*]\s+/.test(trimmed)) {
      if (!inList) {
        blocks.push('<ul>');
        inList = true;
      }
      blocks.push(`<li>${formatInline(trimmed.replace(/^[-*]\s+/, ''))}</li>`);
    } else {
      if (inList) {
        blocks.push('</ul>');
        inList = false;
      }
      if (trimmed) {
        blocks.push(`<p>${formatInline(trimmed)}</p>`);
      }
    }
  }
  if (inList) blocks.push('</ul>');
  return blocks.join('') || '<p></p>';
}

function maskApiKey(rawKey) {
  const k = String(rawKey || '').trim();
  if (!k) return '••••';
  if (k.length <= 10) return `${k.slice(0, 2)}••••${k.slice(-2)}`;
  return `${k.slice(0, 4)}••••${k.slice(-4)}`;
}

function stripDataUrlPrefix(dataUrl) {
  const str = String(dataUrl || '');
  const idx = str.indexOf(',');
  return idx >= 0 ? str.slice(idx + 1) : str;
}

function formatToolChip(name, args) {
  const n = String(name || '');
  const lower = n.toLowerCase();
  if (lower.includes('split')) return '🎬 Splitting clip';
  if (lower.includes('color') || lower.includes('grade') || lower.includes('lut')) return '🎨 Applying grading';
  if (lower.includes('crop')) return '✂️ Cropping';
  if (lower.includes('filter')) return '🎞️ Applying filter';
  if (lower.includes('effect')) return '✨ Applying effect';
  if (lower.includes('transition')) return '🔀 Adding transition';
  if (lower.includes('text') || lower.includes('caption') || lower.includes('title')) return '🔤 Editing text';
  if (lower.includes('audio') || lower.includes('volume') || lower.includes('mute') || lower.includes('sound')) return '🔊 Adjusting audio';
  if (lower.includes('speed')) return '⏱ Changing speed';
  if (lower.includes('sample') || lower.includes('frame') || lower.includes('inspect')) return '👁 Inspecting frames';
  if (lower.includes('marker')) return '🚩 Updating markers';
  if (lower.includes('track')) return '☰ Updating tracks';
  if (lower.includes('export')) return '📦 Preparing export';
  if (lower.includes('search') || lower.includes('catalog')) return '🔎 Searching catalog';
  if (lower.includes('delete') || lower.includes('remove') || lower.includes('trim')) return '🧹 Trimming timeline';
  const label = n.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  const hint = args?.clipId ? ` (${String(args.clipId).slice(0, 10)})` : '';
  return `⚡ ${label}${hint}`;
}

async function invokeExecutor(executor, name, args) {
  if (typeof executor === 'function') return executor(name, args);
  if (typeof executor?.executeTool === 'function') return executor.executeTool(name, args);
  if (typeof executor?.execute === 'function') return executor.execute(name, args);
  if (typeof executor?.run === 'function') return executor.run(name, args);
  if (typeof executor?.callTool === 'function') return executor.callTool(name, args);
  throw new Error('Agent executor does not expose an execute method');
}

function captureProjectSnapshot(bridge, executor) {
  if (typeof executor?.snapshotProject === 'function') {
    return executor.snapshotProject();
  }
  return JSON.parse(bridge.history.snapshot(bridge.getProject()));
}

function restoreProjectSnapshot(bridge, executor, snap) {
  if (!snap) return;
  if (typeof executor?.restoreSnapshot === 'function') {
    executor.restoreSnapshot(snap);
    return;
  }
  bridge.applySnapshot(snap);
}

function computeFallbackDiff(preSnap, postSnap, mutatingToolRuns) {
  const preMeta = preSnap?.projectMeta || preSnap;
  const postMeta = postSnap?.projectMeta || postSnap;
  const items = [];
  if (!preMeta || !postMeta) return { items, changed: mutatingToolRuns.length > 0 };

  if (preMeta.aspectRatio !== postMeta.aspectRatio) {
    items.push(`Aspect ratio: ${preMeta.aspectRatio} → ${postMeta.aspectRatio}`);
  }
  if (preMeta.backgroundColor !== postMeta.backgroundColor) {
    items.push(`Background: ${preMeta.backgroundColor} → ${postMeta.backgroundColor}`);
  }
  if (preMeta.title !== postMeta.title) {
    items.push(`Project title: "${preMeta.title}" → "${postMeta.title}"`);
  }

  const preClips = new Map((preMeta.clips || []).map((c) => [c.id, c]));
  const postClips = new Map((postMeta.clips || []).map((c) => [c.id, c]));

  let added = 0;
  let removed = 0;
  let modified = 0;

  for (const [id, clip] of postClips) {
    if (!preClips.has(id)) {
      added += 1;
      items.push(`Added ${clip.mediaType || 'clip'} "${clip.label || id}" on ${clip.track} (${Number(clip.start || 0).toFixed(1)}s)`);
    } else if (JSON.stringify(preClips.get(id)) !== JSON.stringify(clip)) {
      modified += 1;
      items.push(`Updated "${clip.label || id}" on ${clip.track}`);
    }
  }
  for (const [id, clip] of preClips) {
    if (!postClips.has(id)) {
      removed += 1;
      items.push(`Removed "${clip.label || id}" from ${clip.track}`);
    }
  }

  const preMarkers = (preMeta.markers || []).length;
  const postMarkers = (postMeta.markers || []).length;
  if (preMarkers !== postMarkers) {
    items.push(`Markers: ${preMarkers} → ${postMarkers}`);
  }

  const preTracks = (preMeta.trackOrder || []).length;
  const postTracks = (postMeta.trackOrder || []).length;
  if (preTracks !== postTracks) {
    items.push(`Tracks: ${preTracks} → ${postTracks}`);
  }

  if (!items.length && mutatingToolRuns.length > 0) {
    for (const run of mutatingToolRuns) {
      items.push(`Executed ${run.name}`);
    }
  }

  const changed =
    added > 0 ||
    removed > 0 ||
    modified > 0 ||
    items.length > 0 ||
    JSON.stringify(preSnap) !== JSON.stringify(postSnap);

  return { items: items.slice(0, 14), changed };
}

function normalizeChangeSummary(executor, preSnap, postSnap, mutatingToolRuns) {
  if (typeof executor?.computeChangeSummary === 'function') {
    try {
      const raw = executor.computeChangeSummary(preSnap, postSnap, mutatingToolRuns);
      if (Array.isArray(raw)) {
        return { items: raw, changed: raw.length > 0 };
      }
      if (raw && typeof raw === 'object') {
        const items = Array.isArray(raw.items)
          ? raw.items
          : Array.isArray(raw.summaryLines)
            ? raw.summaryLines
            : Array.isArray(raw.changes)
              ? raw.changes
              : Array.isArray(raw.lines)
                ? raw.lines
                : [];
        const changed = Boolean(raw.changed ?? raw.hasChanges ?? ((raw.totalChanges || 0) > 0 || items.length > 0));
        if (items.length || !changed) return { items: items.slice(0, 14), changed };
      }
    } catch {
      // Fall back to structural diff below
    }
  }
  return computeFallbackDiff(preSnap, postSnap, mutatingToolRuns);
}

/**
 * Initialize Ramu Editor's AI Video Agent dock, key pool modal, and window.ramuAgent controller.
 */
export function initAgentMode(bridge) {
  const keyPool = new GeminiKeyPool();
  const executor = createAgentExecutor(bridge);

  const ui = {
    isOpen: false,
    reviewMode: true,
    watchFrames: false,
    isRunning: false,
    abortController: null,
    messages: [],
    historyMessages: [],
    pendingBatch: null,
    lastKeyNotice: '',
  };

  const btnAgentMode = document.getElementById('btn-agent-mode');
  const keyBadge = document.getElementById('agent-key-badge');
  const dockEl = document.getElementById('agent-dock');

  let domRefs = {};

  function getEnabledKeys() {
    return (keyPool.getKeys() || []).filter((k) => k.enabled !== false);
  }

  function updateHeaderBadge() {
    const allKeys = keyPool.getKeys() || [];
    const enabledKeys = getEnabledKeys();
    const activeEntry = keyPool.getActiveKeyEntry?.();
    const activeIdx = keyPool.getActiveIndex?.() ?? 0;
    const modelId = keyPool.getModel?.() || GEMINI_MODELS[0]?.id || 'gemini-2.5-flash';

    if (btnAgentMode) {
      btnAgentMode.classList.toggle('active', ui.isOpen);
      btnAgentMode.setAttribute('aria-expanded', String(ui.isOpen));
    }

    if (keyBadge) {
      if (!enabledKeys.length) {
        keyBadge.className = 'agent-key-badge setup';
        keyBadge.textContent = '';
        keyBadge.title = 'No active Gemini API key — click Agent Mode to configure';
      } else {
        const failed = activeEntry && (activeEntry.status === 'failed' || activeEntry.lastError);
        keyBadge.className = `agent-key-badge ${failed ? 'warn' : 'ready'}`;
        keyBadge.textContent = `#${activeIdx + 1}`;
        keyBadge.title = `Key #${activeIdx + 1}${activeEntry?.label ? ` (${activeEntry.label})` : ''} • ${modelId}`;
      }
    }

    if (domRefs.keysPillText && domRefs.keysStatusDot) {
      if (!allKeys.length) {
        domRefs.keysPillText.textContent = 'Add API Keys';
        domRefs.keysStatusDot.className = 'agent-status-dot err';
      } else if (!enabledKeys.length) {
        domRefs.keysPillText.textContent = 'Keys disabled';
        domRefs.keysStatusDot.className = 'agent-status-dot warn';
      } else {
        const label = activeEntry?.label ? `${activeEntry.label}` : `Key #${activeIdx + 1}`;
        const isWarn = activeEntry && (activeEntry.status === 'failed' || activeEntry.lastError);
        domRefs.keysPillText.textContent = `#${activeIdx + 1} ${label}`;
        domRefs.keysStatusDot.className = `agent-status-dot ${isWarn ? 'warn' : 'ok'}`;
      }
    }

    if (domRefs.modelTag) {
      const m = GEMINI_MODELS.find((item) => item.id === modelId);
      domRefs.modelTag.textContent = m ? m.label : modelId;
    }
  }

  function renderPendingBanner() {
    if (!domRefs.pendingBanner) return;
    const pending = ui.pendingBatch;
    if (!pending || pending.status !== 'pending') {
      domRefs.pendingBanner.hidden = true;
      return;
    }
    const count = pending.summary?.items?.length || pending.mutatingToolRuns?.length || 1;
    domRefs.pendingCount.textContent = `${count} change${count === 1 ? '' : 's'}`;
    domRefs.pendingBanner.hidden = false;
  }

  function renderDockScaffold() {
    if (!dockEl) return;
    dockEl.innerHTML = `
      <div class="agent-dock-header">
        <div class="agent-header-top">
          <div class="agent-title-wrap">
            <span class="agent-title-icon" aria-hidden="true">✦</span>
            <h2>AI Video Agent</h2>
          </div>
          <div class="agent-header-actions">
            <button type="button" class="icon-btn" id="agent-clear-chat" title="Clear conversation">
              <svg viewBox="0 0 18 18" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M3.5 5.5h11M7 5.5V4h4v1.5M5.8 5.5l.7 9h5l.7-9"/></svg>
            </button>
            <button type="button" class="icon-btn" id="agent-close-dock" title="Close Agent Mode" aria-label="Close Agent Mode">✕</button>
          </div>
        </div>
        <div class="agent-header-sub">
          <button type="button" class="agent-keys-pill" id="agent-open-keys" title="Manage Gemini API keys & model">
            <span class="agent-status-dot" id="agent-keys-dot"></span>
            <span class="agent-keys-pill-text" id="agent-keys-pill-text">API Keys</span>
          </button>
          <div class="agent-review-switch" role="group" aria-label="Change review mode">
            <button type="button" class="agent-review-btn active" data-review="true" title="Preview AI edits and choose Accept or Reject">Review</button>
            <button type="button" class="agent-review-btn" data-review="false" title="Apply AI edits directly to history">Auto-Apply</button>
          </div>
        </div>
      </div>

      <div class="agent-pending-banner" id="agent-pending-banner" hidden>
        <div class="agent-pending-title">
          <span>Pending AI Changes</span>
          <span class="agent-pending-count" id="agent-pending-count">0 changes</span>
        </div>
        <div class="agent-pending-actions">
          <button type="button" class="agent-btn-accept" id="agent-banner-accept">✓ Accept Changes</button>
          <button type="button" class="agent-btn-reject" id="agent-banner-reject">✕ Reject &amp; Revert</button>
        </div>
      </div>

      <div class="agent-chat-scroll" id="agent-chat-scroll"></div>

      <div class="agent-composer">
        <div class="agent-composer-top">
          <button type="button" class="agent-vision-toggle" id="agent-vision-toggle" aria-pressed="false" title="Capture key frames from your timeline for Gemini Vision">
            <span>👁 Watch Video Frames</span>
          </button>
          <span class="agent-model-tag" id="agent-model-tag"></span>
        </div>
        <div class="agent-input-wrap">
          <textarea class="agent-textarea" id="agent-input" rows="2" placeholder="Ask Ramu Agent to edit, grade, add titles, trim pauses…"></textarea>
          <div class="agent-composer-bottom">
            <span class="agent-composer-hint">Enter to send · Shift+Enter newline</span>
            <button type="button" class="agent-send-btn" id="agent-send-btn">Send</button>
            <button type="button" class="agent-stop-btn" id="agent-stop-btn" hidden>Stop</button>
          </div>
        </div>
      </div>
    `;

    domRefs = {
      keysPill: dockEl.querySelector('#agent-open-keys'),
      keysStatusDot: dockEl.querySelector('#agent-keys-dot'),
      keysPillText: dockEl.querySelector('#agent-keys-pill-text'),
      modelTag: dockEl.querySelector('#agent-model-tag'),
      reviewBtns: Array.from(dockEl.querySelectorAll('.agent-review-btn')),
      pendingBanner: dockEl.querySelector('#agent-pending-banner'),
      pendingCount: dockEl.querySelector('#agent-pending-count'),
      bannerAccept: dockEl.querySelector('#agent-banner-accept'),
      bannerReject: dockEl.querySelector('#agent-banner-reject'),
      chatScroll: dockEl.querySelector('#agent-chat-scroll'),
      visionToggle: dockEl.querySelector('#agent-vision-toggle'),
      input: dockEl.querySelector('#agent-input'),
      sendBtn: dockEl.querySelector('#agent-send-btn'),
      stopBtn: dockEl.querySelector('#agent-stop-btn'),
      clearBtn: dockEl.querySelector('#agent-clear-chat'),
      closeBtn: dockEl.querySelector('#agent-close-dock'),
    };

    domRefs.closeBtn.addEventListener('click', close);
    domRefs.keysPill.addEventListener('click', openKeysModal);
    domRefs.bannerAccept.addEventListener('click', () => acceptPending());
    domRefs.bannerReject.addEventListener('click', () => rejectPending());

    domRefs.clearBtn.addEventListener('click', () => {
      if (ui.isRunning) return;
      if (ui.pendingBatch?.status === 'pending') {
        acceptPending({ silent: true });
      }
      ui.messages = [];
      ui.historyMessages = [];
      renderChat();
    });

    domRefs.reviewBtns.forEach((btn) => {
      btn.addEventListener('click', () => {
        ui.reviewMode = btn.dataset.review === 'true';
        domRefs.reviewBtns.forEach((b) => b.classList.toggle('active', b === btn));
      });
    });

    domRefs.visionToggle.addEventListener('click', () => {
      ui.watchFrames = !ui.watchFrames;
      domRefs.visionToggle.classList.toggle('active', ui.watchFrames);
      domRefs.visionToggle.setAttribute('aria-pressed', String(ui.watchFrames));
    });

    domRefs.sendBtn.addEventListener('click', () => {
      const text = domRefs.input.value.trim();
      if (!text || ui.isRunning) return;
      domRefs.input.value = '';
      ask(text);
    });

    domRefs.stopBtn.addEventListener('click', () => {
      ui.abortController?.abort();
    });

    domRefs.input.addEventListener('keydown', (ev) => {
      if (ev.key === 'Enter' && !ev.shiftKey) {
        ev.preventDefault();
        const text = domRefs.input.value.trim();
        if (text && !ui.isRunning) {
          domRefs.input.value = '';
          ask(text);
        }
      }
    });

    updateHeaderBadge();
    renderPendingBanner();
    renderChat();
  }

  function renderChat() {
    const scroll = domRefs.chatScroll;
    if (!scroll) return;
    scroll.innerHTML = '';

    if (!ui.messages.length) {
      const empty = document.createElement('div');
      empty.className = 'agent-empty-state';
      const hasKeys = getEnabledKeys().length > 0;
      empty.innerHTML = `
        <div class="agent-empty-head">
          <strong>Direct Timeline &amp; Stage Editing</strong>
          <p>Describe edits in plain English. Ramu Agent inspects your clips, applies changes live on stage, and lets you Accept or Reject every batch.</p>
        </div>
        ${hasKeys ? '' : `
          <div class="agent-setup-callout">
            <span>Add one or more Gemini API keys (Sticky Ring-Loop auto-rotates if any key hits quota).</span>
            <button type="button" class="primary-btn" id="agent-empty-add-key">Configure API Keys</button>
          </div>
        `}
        <div class="agent-starter-chips"></div>
      `;
      const chipsWrap = empty.querySelector('.agent-starter-chips');
      for (const prompt of STARTER_PROMPTS) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'agent-starter-chip';
        chip.textContent = prompt;
        chip.disabled = ui.isRunning;
        chip.addEventListener('click', () => ask(prompt));
        chipsWrap.appendChild(chip);
      }
      empty.querySelector('#agent-empty-add-key')?.addEventListener('click', openKeysModal);
      scroll.appendChild(empty);
      return;
    }

    for (const msg of ui.messages) {
      const card = document.createElement('div');
      card.className = `agent-msg ${msg.role}${msg.isError ? ' error' : ''}`;

      const meta = document.createElement('div');
      meta.className = 'agent-msg-meta';
      const roleSpan = document.createElement('span');
      roleSpan.className = 'agent-msg-role';
      roleSpan.textContent = msg.role === 'user' ? 'You' : 'Ramu Agent';
      const detailSpan = document.createElement('span');
      detailSpan.textContent = msg.metaLabel || '';
      meta.append(roleSpan, detailSpan);
      card.appendChild(meta);

      if (msg.images?.length) {
        const imgs = document.createElement('div');
        imgs.className = 'agent-msg-images';
        for (const img of msg.images) {
          if (!img.dataUrl) continue;
          const el = document.createElement('img');
          el.className = 'agent-msg-thumb';
          el.src = img.dataUrl;
          el.alt = img.label || 'Frame';
          el.title = img.label || '';
          imgs.appendChild(el);
        }
        if (imgs.childElementCount) card.appendChild(imgs);
      }

      if (msg.notices?.length) {
        for (const notice of msg.notices) {
          const nEl = document.createElement('div');
          nEl.className = 'agent-key-notice';
          nEl.textContent = notice;
          card.appendChild(nEl);
        }
      }

      if (msg.tools?.length) {
        const chips = document.createElement('div');
        chips.className = 'agent-tool-chips';
        for (const t of msg.tools) {
          const chip = document.createElement('span');
          chip.className = `agent-tool-chip ${t.status || 'done'}`;
          chip.textContent = t.label || formatToolChip(t.name, t.args);
          if (t.detail) chip.title = t.detail;
          chips.appendChild(chip);
        }
        card.appendChild(chips);
      }

      if (msg.text || msg.streaming) {
        const body = document.createElement('div');
        body.className = 'agent-msg-body';
        body.innerHTML = msg.text
          ? renderRichText(msg.text)
          : '<p style="color:var(--text-muted)">Thinking…</p>';
        card.appendChild(body);
      }

      if (msg.batch && msg.batch.summary?.changed) {
        const batch = msg.batch;
        const changeCard = document.createElement('div');
        changeCard.className = `agent-change-card ${batch.status}`;

        const head = document.createElement('div');
        head.className = 'agent-change-head';
        const title = document.createElement('span');
        title.textContent = 'Timeline & Stage Changes';
        const badge = document.createElement('span');
        badge.className = `agent-change-badge ${batch.status}`;
        badge.textContent =
          batch.status === 'pending'
            ? 'Pending Review'
            : batch.status === 'accepted'
              ? '✓ Accepted'
              : '✕ Reverted';
        head.append(title, badge);
        changeCard.appendChild(head);

        if (batch.summary.items?.length) {
          const ul = document.createElement('ul');
          ul.className = 'agent-diff-list';
          for (const line of batch.summary.items) {
            const li = document.createElement('li');
            li.textContent = String(line);
            ul.appendChild(li);
          }
          changeCard.appendChild(ul);
        }

        if (batch.status === 'pending') {
          const actions = document.createElement('div');
          actions.className = 'agent-change-actions';
          const acceptBtn = document.createElement('button');
          acceptBtn.type = 'button';
          acceptBtn.className = 'agent-btn-accept';
          acceptBtn.textContent = '✓ Accept Changes';
          acceptBtn.addEventListener('click', () => acceptPending());

          const rejectBtn = document.createElement('button');
          rejectBtn.type = 'button';
          rejectBtn.className = 'agent-btn-reject';
          rejectBtn.textContent = '✕ Reject & Revert';
          rejectBtn.addEventListener('click', () => rejectPending());

          actions.append(acceptBtn, rejectBtn);
          changeCard.appendChild(actions);
        }

        card.appendChild(changeCard);
      }

      scroll.appendChild(card);
    }

    scroll.scrollTop = scroll.scrollHeight;
  }

  function setRunningState(running) {
    ui.isRunning = running;
    if (domRefs.sendBtn) domRefs.sendBtn.hidden = running;
    if (domRefs.stopBtn) domRefs.stopBtn.hidden = !running;
    if (domRefs.input) domRefs.input.disabled = running;
  }

  async function sampleFramesForVision() {
    const duration = Math.max(0, Number(bridge.getContentDuration?.() || 0));
    const canvas = bridge.dom?.stageCanvas || document.getElementById('stage-canvas');

    // First try the dedicated tool if available in agent-tools.js
    try {
      const toolRes = await invokeExecutor(executor, 'sample_video_frames', {
        count: 5,
        includeCurrent: true,
      });
      const rawFrames = toolRes?.inlineImages || toolRes?.frames || toolRes?.images;
      if (Array.isArray(rawFrames) && rawFrames.length) {
        return rawFrames
          .map((f) => {
            const dataUrl = f.dataUrl || (f.data ? `data:${f.mimeType || 'image/jpeg'};base64,${f.data}` : '');
            const data = f.data || f.base64 || stripDataUrlPrefix(dataUrl);
            if (!data) return null;
            const timeVal = f.timestamp ?? f.time;
            return {
              mimeType: f.mimeType || 'image/jpeg',
              data,
              dataUrl,
              time: timeVal,
              label: f.label || (Number.isFinite(timeVal) ? `${Number(timeVal).toFixed(1)}s` : 'Frame'),
            };
          })
          .filter(Boolean)
          .slice(0, 6);
      }
    } catch {
      // Fallback to direct stageRenderer frame sampling
    }

    if (!canvas || !bridge.stageRenderer) return [];

    const prevTime = bridge.state.currentTime;
    const times = new Set([prevTime]);
    if (duration > 0.2) {
      const sampleCount = 4;
      for (let i = 0; i < sampleCount; i += 1) {
        const t = +(Math.min(Math.max(0, duration - 0.05), (duration * i) / (sampleCount - 1))).toFixed(2);
        times.add(t);
      }
    }
    const sortedTimes = [...times].sort((a, b) => a - b).slice(0, 6);
    const frames = [];

    for (const t of sortedTimes) {
      bridge.stageRenderer.render(t, false, true);
      const dataUrl = canvas.toDataURL('image/jpeg', 0.7);
      frames.push({
        mimeType: 'image/jpeg',
        data: stripDataUrlPrefix(dataUrl),
        dataUrl,
        time: t,
        label: `${t.toFixed(1)}s`,
      });
    }

    bridge.stageRenderer.render(prevTime, false, bridge.state.previewMuted);
    return frames;
  }

  function consolidateUndoBoundary(preHistorySnap, undoLenBefore) {
    const hist = bridge.history;
    if (!hist) return;
    const currentSnap = hist.snapshot(bridge.getProject());
    if (Array.isArray(hist.undoStack)) {
      hist.undoStack.length = Math.min(hist.undoStack.length, undoLenBefore);
      if (preHistorySnap && currentSnap !== preHistorySnap) {
        hist.undoStack.push(preHistorySnap);
        if (hist.undoStack.length > (hist.limit || 40)) hist.undoStack.shift();
        hist.redoStack = [];
      }
    }
    bridge.updateHistoryButtons?.();
  }

  function acceptPending({ silent = false } = {}) {
    const batch = ui.pendingBatch;
    if (!batch || batch.status !== 'pending') return false;
    consolidateUndoBoundary(batch.preHistorySnap, batch.undoStackLenBefore);
    batch.status = 'accepted';
    ui.pendingBatch = null;
    bridge.saveProject?.();
    renderPendingBanner();
    renderChat();
    if (!silent) bridge.showToast?.('Accepted AI changes', 'success');
    return true;
  }

  function rejectPending({ silent = false } = {}) {
    const batch = ui.pendingBatch;
    if (!batch || batch.status !== 'pending') return false;
    restoreProjectSnapshot(bridge, executor, batch.preSnap);
    if (Array.isArray(bridge.history?.undoStack)) {
      bridge.history.undoStack.length = Math.min(
        bridge.history.undoStack.length,
        batch.undoStackLenBefore,
      );
      bridge.history.redoStack = [];
      bridge.updateHistoryButtons?.();
    }
    batch.status = 'reverted';
    ui.pendingBatch = null;
    bridge.saveProject?.();
    renderPendingBanner();
    renderChat();
    if (!silent) bridge.showToast?.('Reverted AI changes', 'info');
    return true;
  }

  async function ask(userText, options = {}) {
    const prompt = String(userText || '').trim();
    if (!prompt) return null;
    if (ui.isRunning) {
      bridge.showToast?.('Agent is currently running a turn', 'info');
      return null;
    }

    if (!ui.isOpen) open();

    if (!getEnabledKeys().length) {
      bridge.showToast?.('Please add a Gemini API key first', 'info');
      openKeysModal();
      return null;
    }

    if (ui.pendingBatch?.status === 'pending') {
      acceptPending({ silent: true });
    }

    bridge.setPlaying?.(false);

    let capturedImages = Array.isArray(options.images) ? options.images : [];
    if ((ui.watchFrames || options.watchFrames) && !capturedImages.length) {
      capturedImages = await sampleFramesForVision();
    }

    const userMsg = {
      id: `u_${Date.now()}`,
      role: 'user',
      text: prompt,
      images: capturedImages,
      metaLabel: capturedImages.length ? `👁 ${capturedImages.length} frames` : '',
    };
    const assistantMsg = {
      id: `a_${Date.now()}`,
      role: 'assistant',
      text: '',
      tools: [],
      notices: [],
      streaming: true,
      metaLabel: '',
      batch: null,
    };
    ui.messages.push(userMsg, assistantMsg);
    renderChat();

    const preSnap = captureProjectSnapshot(bridge, executor);
    const preHistorySnap = bridge.history.snapshot(bridge.getProject());
    const undoStackLenBefore = bridge.history.undoStack?.length || 0;
    const mutatingToolRuns = [];

    ui.abortController = new AbortController();
    setRunningState(true);

    const trackedExecuteTool = async (name, args) => {
      const chip = {
        id: `${name}_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        name,
        args,
        label: formatToolChip(name, args),
        status: 'running',
      };
      assistantMsg.tools.push(chip);
      renderChat();

      try {
        const result = await invokeExecutor(executor, name, args);
        chip.status = result?.ok === false || result?.error ? 'error' : 'done';
        if (!READ_ONLY_TOOL_RE.test(name)) {
          mutatingToolRuns.push({ name, args, result });
        }
        renderChat();
        return result;
      } catch (err) {
        chip.status = 'error';
        chip.detail = err.message;
        renderChat();
        throw err;
      }
    };

    try {
      const editorSnap = buildEditorSnapshot(bridge);
      const systemInstruction = buildAgentSystemPrompt(editorSnap);
      const activeBefore = keyPool.getActiveIndex?.() ?? 0;

      const result = await keyPool.runAgentTurn({
        userText: prompt,
        historyMessages: ui.historyMessages,
        images: capturedImages.map(({ mimeType, data }) => ({ mimeType, data })),
        toolDeclarations: AGENT_TOOL_DECLARATIONS,
        executeTool: trackedExecuteTool,
        systemInstruction,
        signal: ui.abortController.signal,
        maxSteps: options.maxSteps ?? 12,
        onEvent: (ev) => {
          if (!ev || typeof ev !== 'object') return;
          if (ev.type === 'key_switch' || ev.type === 'key_switched') {
            const fromNum = (ev.fromIndex ?? activeBefore) + 1;
            const toNum = (ev.toIndex ?? (keyPool.getActiveIndex?.() ?? 0)) + 1;
            const fromLbl = ev.fromLabel ? ` (${ev.fromLabel})` : '';
            const toLbl = ev.toLabel ? ` (${ev.toLabel})` : '';
            const reason = ev.reason || ev.error || 'rate limit / error';
            const msg = `Key #${fromNum}${fromLbl} hit ${reason} → switched to Key #${toNum}${toLbl}`;
            if (!assistantMsg.notices.includes(msg)) assistantMsg.notices.push(msg);
            updateHeaderBadge();
            renderChat();
          } else if (ev.type === 'text' || ev.type === 'delta') {
            assistantMsg.text = ev.fullText ?? (assistantMsg.text + (ev.text || ''));
            renderChat();
          } else if (ev.type === 'status' && ev.message) {
            assistantMsg.metaLabel = ev.message;
            renderChat();
          }
        },
      });

      assistantMsg.streaming = false;
      const finalText =
        typeof result === 'string'
          ? result
          : (result?.text || result?.reply || result?.assistantText || result?.message || '');
      if (finalText) assistantMsg.text = finalText;
      if (!assistantMsg.text && mutatingToolRuns.length) {
        assistantMsg.text = `Completed ${mutatingToolRuns.length} timeline action${mutatingToolRuns.length === 1 ? '' : 's'}.`;
      }

      if (Array.isArray(result?.historyMessages)) {
        ui.historyMessages = result.historyMessages;
      } else {
        ui.historyMessages.push(
          { role: 'user', parts: [{ text: prompt }] },
          { role: 'model', parts: [{ text: assistantMsg.text || 'Done.' }] },
        );
      }

      const activeAfter = keyPool.getActiveIndex?.() ?? 0;
      const activeEntry = keyPool.getActiveKeyEntry?.();
      assistantMsg.metaLabel = `Key #${activeAfter + 1}${activeEntry?.label ? ` (${activeEntry.label})` : ''}`;

      const afterSnap = captureProjectSnapshot(bridge, executor);
      const summary = normalizeChangeSummary(executor, preSnap, afterSnap, mutatingToolRuns);

      if (summary.changed) {
        if (ui.reviewMode && !options.autoApply) {
          const batch = {
            id: `batch_${Date.now()}`,
            preSnap,
            preHistorySnap,
            afterSnap,
            summary,
            mutatingToolRuns,
            undoStackLenBefore,
            status: 'pending',
          };
          ui.pendingBatch = batch;
          assistantMsg.batch = batch;
        } else {
          consolidateUndoBoundary(preHistorySnap, undoStackLenBefore);
          assistantMsg.batch = {
            id: `batch_${Date.now()}`,
            summary,
            status: 'accepted',
          };
          bridge.saveProject?.();
        }
      }

      updateHeaderBadge();
      renderPendingBanner();
      renderChat();
      return result;
    } catch (err) {
      assistantMsg.streaming = false;
      if (err.name === 'AbortError') {
        assistantMsg.text = assistantMsg.text || 'Stopped by user.';
        assistantMsg.metaLabel = 'Aborted';
      } else {
        assistantMsg.isError = true;
        assistantMsg.text = `Error: ${err.message || String(err)}`;
        assistantMsg.metaLabel = 'Failed';
      }
      updateHeaderBadge();
      renderChat();
      return null;
    } finally {
      ui.abortController = null;
      setRunningState(false);
    }
  }

  function openKeysModal() {
    const wrap = document.createElement('div');
    wrap.className = 'agent-keys-modal';

    wrap.innerHTML = `
      <div class="agent-keys-explain">
        <strong>Sticky Ring-Loop Key Rotation:</strong> Ramu Agent stays on your active key until it fails
        (429 rate limit, quota exhausted, or auth error), then automatically tries Key #2 → #3 → … wrapping
        around to #1 and stays on the first succeeding key. Keys are stored locally in your browser.
      </div>

      <div class="agent-keys-toolbar">
        <div class="agent-field-group">
          <label class="prop-label" for="agent-model-select">Gemini Model</label>
          <select class="select-field" id="agent-model-select"></select>
        </div>
        <button type="button" class="ghost-btn" id="agent-sync-env">Sync .env Keys</button>
        <button type="button" class="ghost-btn" id="agent-test-loop">Test Loop</button>
        <button type="button" class="ghost-btn" id="agent-reset-health">Reset Failed Health</button>
      </div>

      <div class="agent-field-group">
        <span class="prop-label">Add Single Key</span>
        <div class="agent-add-single">
          <input type="text" class="input-field" id="agent-new-label" placeholder="Label (e.g. My Acc 1)" maxlength="32">
          <input type="password" class="input-field" id="agent-new-key" placeholder="AIzaSy..." autocomplete="off" spellcheck="false">
          <button type="button" class="primary-btn" id="agent-add-single-btn">+ Add Key</button>
        </div>
      </div>

      <div class="agent-bulk-box">
        <div class="prop-row">
          <span class="prop-label">Bulk Import Keys (paste 6+ keys, one per line or comma-separated)</span>
        </div>
        <textarea class="textarea-field agent-bulk-textarea" id="agent-bulk-input" placeholder="AIzaSy...\nAIzaSy...\nAIzaSy..."></textarea>
        <div style="display:flex;justify-content:flex-end;">
          <button type="button" class="ghost-btn" id="agent-bulk-btn">Import Bulk Keys</button>
        </div>
      </div>

      <div class="prop-row">
        <span class="prop-label" id="agent-key-list-count">Configured Keys</span>
        <span class="prop-val" id="agent-loop-test-status"></span>
      </div>
      <div class="agent-key-list" id="agent-key-list"></div>
    `;

    const modelSelect = wrap.querySelector('#agent-model-select');
    const currentModel = keyPool.getModel?.() || GEMINI_MODELS[0]?.id;
    for (const m of GEMINI_MODELS) {
      const opt = document.createElement('option');
      opt.value = m.id;
      opt.textContent = m.label || m.id;
      if (m.id === currentModel) opt.selected = true;
      modelSelect.appendChild(opt);
    }
    modelSelect.addEventListener('change', () => {
      keyPool.setModel(modelSelect.value);
      updateHeaderBadge();
    });

    const listEl = wrap.querySelector('#agent-key-list');
    const countEl = wrap.querySelector('#agent-key-list-count');
    const loopStatusEl = wrap.querySelector('#agent-loop-test-status');

    function renderKeyList() {
      const keys = keyPool.getKeys() || [];
      const activeIdx = keyPool.getActiveIndex?.() ?? 0;
      countEl.textContent = `Configured Keys (${keys.length})`;
      listEl.innerHTML = '';

      if (!keys.length) {
        const empty = document.createElement('div');
        empty.className = 'visual-tile-label';
        empty.style.padding = '12px';
        empty.style.textAlign = 'center';
        empty.textContent = 'No API keys added yet. Add a single key or bulk-import multiple keys above.';
        listEl.appendChild(empty);
        updateHeaderBadge();
        renderChat();
        return;
      }

      keys.forEach((entry, idx) => {
        const isActive = idx === activeIdx && entry.enabled !== false;
        const isFailed = entry.status === 'failed' || Boolean(entry.lastError);
        const row = document.createElement('div');
        row.className = `agent-key-row${isActive ? ' active-key' : ''}${entry.enabled === false ? ' disabled-key' : ''}`;

        const statusClass = isFailed ? 'failed' : isActive ? 'active' : 'standby';
        const statusText = isFailed
          ? `Failed: ${entry.lastError || entry.error || 'Error'}`
          : isActive
            ? 'Active ★'
            : entry.enabled === false
              ? 'Disabled'
              : 'Standby';

        row.innerHTML = `
          <div class="agent-key-row-top">
            <span class="agent-key-idx">#${idx + 1}</span>
            <input type="text" class="input-field agent-key-label-input" value="${escapeHtml(entry.label || '')}" placeholder="Key label" aria-label="Key label">
            <span class="agent-key-masked">${escapeHtml(entry.maskedKey || maskApiKey(entry.key))}</span>
            <span class="agent-key-status ${statusClass}" title="${escapeHtml(statusText)}">${escapeHtml(statusText)}</span>
          </div>
          <div class="agent-key-row-actions">
            <label class="agent-key-enable-lbl">
              <input type="checkbox" class="agent-key-enable" ${entry.enabled !== false ? 'checked' : ''}>
              <span>Enabled</span>
            </label>
            <div class="agent-key-btn-group">
              <button type="button" class="agent-mini-btn agent-key-use" ${isActive || entry.enabled === false ? 'disabled' : ''}>Set Active</button>
              <button type="button" class="agent-mini-btn agent-key-up" ${idx === 0 ? 'disabled' : ''} title="Move up">↑</button>
              <button type="button" class="agent-mini-btn agent-key-down" ${idx === keys.length - 1 ? 'disabled' : ''} title="Move down">↓</button>
              <button type="button" class="agent-mini-btn agent-key-test">Test</button>
              <button type="button" class="agent-mini-btn danger agent-key-del">Delete</button>
            </div>
          </div>
        `;

        const labelInput = row.querySelector('.agent-key-label-input');
        labelInput.addEventListener('change', () => {
          keyPool.updateKeyLabel(entry.id, labelInput.value.trim());
          updateHeaderBadge();
        });

        row.querySelector('.agent-key-enable').addEventListener('change', (ev) => {
          keyPool.toggleKey(entry.id, ev.target.checked);
          renderKeyList();
        });

        row.querySelector('.agent-key-use').addEventListener('click', () => {
          keyPool.setActiveIndex(idx);
          renderKeyList();
        });

        row.querySelector('.agent-key-up').addEventListener('click', () => {
          keyPool.moveKey(entry.id, -1);
          renderKeyList();
        });

        row.querySelector('.agent-key-down').addEventListener('click', () => {
          keyPool.moveKey(entry.id, 1);
          renderKeyList();
        });

        const testBtn = row.querySelector('.agent-key-test');
        testBtn.addEventListener('click', async () => {
          testBtn.disabled = true;
          testBtn.textContent = 'Testing…';
          try {
            const res = await keyPool.testKeyConnection(entry.id);
            if (res?.ok) {
              bridge.showToast?.(`Key #${idx + 1} connected (${res.latencyMs ? `${res.latencyMs}ms` : 'OK'})`, 'success');
            } else {
              bridge.showToast?.(`Key #${idx + 1} failed: ${res?.error || 'Connection error'}`, 'error');
            }
          } catch (err) {
            bridge.showToast?.(`Key #${idx + 1} error: ${err.message}`, 'error');
          } finally {
            renderKeyList();
          }
        });

        row.querySelector('.agent-key-del').addEventListener('click', () => {
          keyPool.removeKey(entry.id);
          renderKeyList();
        });

        listEl.appendChild(row);
      });

      updateHeaderBadge();
      renderChat();
    }

    wrap.querySelector('#agent-add-single-btn').addEventListener('click', () => {
      const label = wrap.querySelector('#agent-new-label').value.trim();
      const rawKey = wrap.querySelector('#agent-new-key').value.trim();
      if (!rawKey) {
        bridge.showToast?.('Enter a Gemini API key', 'info');
        return;
      }
      const added = keyPool.addKey(rawKey, label || undefined);
      wrap.querySelector('#agent-new-label').value = '';
      wrap.querySelector('#agent-new-key').value = '';
      renderKeyList();
      if (added) {
        bridge.showToast?.('Added API key to ring-loop pool', 'success');
      } else {
        bridge.showToast?.('Key skipped (duplicate or invalid format)', 'info');
      }
    });

    wrap.querySelector('#agent-bulk-btn').addEventListener('click', () => {
      const rawText = wrap.querySelector('#agent-bulk-input').value.trim();
      if (!rawText) return;
      const res = keyPool.addBulkKeys(rawText);
      wrap.querySelector('#agent-bulk-input').value = '';
      renderKeyList();
      const count = typeof res === 'number' ? res : (res?.addedCount ?? (Array.isArray(res?.added) ? res.added.length : 0));
      const skipped = res?.skippedCount || 0;
      bridge.showToast?.(
        count
          ? `Imported ${count} key(s)${skipped ? ` (${skipped} skipped)` : ''}`
          : 'No new valid keys found to import',
        count ? 'success' : 'info',
      );
    });

    wrap.querySelector('#agent-sync-env')?.addEventListener('click', async () => {
      const res = await keyPool.syncEnvKeys?.({ adoptModel: true });
      if (res?.model) modelSelect.value = keyPool.getModel?.() || res.model;
      renderKeyList();
      if (res?.addedCount > 0) {
        bridge.showToast?.(`Loaded ${res.addedCount} key(s) from .env`, 'success');
      } else if (res?.totalEnvKeys > 0) {
        bridge.showToast?.(`.env keys already synced (${res.totalEnvKeys})`, 'info');
      } else {
        bridge.showToast?.('No keys found in local .env (or static host)', 'info');
      }
    });

    wrap.querySelector('#agent-reset-health').addEventListener('click', () => {
      keyPool.resetHealth();
      loopStatusEl.textContent = 'Health reset';
      renderKeyList();
    });

    const testLoopBtn = wrap.querySelector('#agent-test-loop');
    testLoopBtn.addEventListener('click', async () => {
      const keys = getEnabledKeys();
      if (!keys.length) {
        bridge.showToast?.('Add an enabled key first', 'info');
        return;
      }
      testLoopBtn.disabled = true;
      const all = keyPool.getKeys() || [];
      const startIdx = Math.max(0, keyPool.getActiveIndex?.() ?? 0);
      let passed = null;

      for (let offset = 0; offset < all.length; offset += 1) {
        const idx = (startIdx + offset) % all.length;
        const entry = all[idx];
        if (!entry || entry.enabled === false) continue;
        loopStatusEl.textContent = `Testing #${idx + 1}…`;
        try {
          const res = await keyPool.testKeyConnection(entry.id);
          if (res?.ok) {
            keyPool.setActiveIndex(idx);
            passed = idx + 1;
            loopStatusEl.textContent = `Sticky on Key #${passed}`;
            break;
          }
        } catch {
          // continue loop
        }
      }

      if (!passed) {
        loopStatusEl.textContent = 'All enabled keys failed';
        bridge.showToast?.('All enabled keys failed test loop', 'error');
      } else {
        bridge.showToast?.(`Ring-loop ready — active on Key #${passed}`, 'success');
      }
      testLoopBtn.disabled = false;
      renderKeyList();
    });

    renderKeyList();
    bridge.openModal('Gemini API Keys & Ring-Loop Pool', wrap);
  }

  function open() {
    if (!dockEl) return;
    if (!dockEl.childElementCount) renderDockScaffold();
    ui.isOpen = true;
    dockEl.hidden = false;
    updateHeaderBadge();
    bridge.syncViewportAspectRatio?.();
    requestAnimationFrame(() => {
      bridge.syncViewportAspectRatio?.();
      domRefs.input?.focus();
    });
  }

  function close() {
    if (!dockEl) return;
    ui.isOpen = false;
    dockEl.hidden = true;
    updateHeaderBadge();
    bridge.syncViewportAspectRatio?.();
    requestAnimationFrame(() => bridge.syncViewportAspectRatio?.());
  }

  function toggle() {
    if (ui.isOpen) close();
    else open();
  }

  async function execTool(name, args = {}) {
    return invokeExecutor(executor, name, args);
  }

  function snapshot() {
    return buildEditorSnapshot(bridge);
  }

  btnAgentMode?.addEventListener('click', toggle);
  updateHeaderBadge();
  keyPool.syncEnvKeys?.().then((res) => {
    if (res?.addedCount > 0) {
      updateHeaderBadge();
      if (domRefs.chatScroll) renderChat();
    }
  }).catch(() => {});

  const controller = {
    open,
    close,
    toggle,
    openKeysModal,
    ask,
    acceptPending,
    rejectPending,
    execTool,
    snapshot,
    keyPool,
    getCatalog: getFullCapabilityCatalog,
    searchCatalog,
  };

  window.ramuAgent = controller;
  return controller;
}
