/**
 * Sticky Ring-Loop Multi-Key Gemini REST Client for Ramu Editor.
 * Persists API key pool & health telemetry in localStorage and executes
 * multi-step tool-calling agent turns against Gemini v1beta generateContent.
 */

export const GEMINI_MODELS = [
  { id: 'gemini-flash-lite-latest', label: 'Gemini Flash-Lite Latest (Free Default)' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Recommended Free)' },
  { id: 'gemini-flash-latest', label: 'Gemini Flash Latest (Free)' },
  { id: 'gemini-3.5-flash', label: 'Gemini 3.5 Flash' },
  { id: 'gemini-2.5-flash-lite', label: 'Gemini 2.5 Flash-Lite' },
  { id: 'gemini-2.5-pro', label: 'Gemini 2.5 Pro (Deep Reasoning)' },
];

const MODEL_FALLBACK_ORDER = [
  'gemini-flash-lite-latest',
  'gemini-3.5-flash-lite',
  'gemini-flash-latest',
  'gemini-2.5-flash-lite',
];
const DEPRECATED_MODELS = new Set(['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash', 'gemini-1.5-pro']);

const STORAGE_KEY = 'ramu_gemini_keys_v1';
const DEFAULT_MODEL = 'gemini-flash-lite-latest';
const API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';
const REQUEST_TIMEOUT_MS = 60000;

function makeId() {
  return `gkey_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

function readStorage() {
  if (typeof localStorage === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function writeStorage(data) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

function stripDataUrlPrefix(b64OrDataUrl) {
  if (typeof b64OrDataUrl !== 'string') return '';
  const idx = b64OrDataUrl.indexOf(';base64,');
  return idx >= 0 ? b64OrDataUrl.slice(idx + 8) : b64OrDataUrl;
}

function inferMimeType(img, fallback = 'image/jpeg') {
  if (typeof img === 'object' && img?.mimeType) return img.mimeType;
  if (typeof img === 'string' && img.startsWith('data:')) {
    const m = /^data:([^;]+);base64,/i.exec(img);
    if (m?.[1]) return m[1];
  }
  return fallback;
}

function toInlineDataPart(img) {
  if (!img) return null;
  const raw = typeof img === 'string' ? img : (img.data || img.base64 || img.dataUrl || '');
  const clean = stripDataUrlPrefix(raw).trim();
  if (!clean) return null;
  return {
    inlineData: {
      mimeType: inferMimeType(img, 'image/jpeg'),
      data: clean,
    },
  };
}

function sanitizeToolResultForJson(res) {
  if (res === null || res === undefined) return { ok: true };
  if (typeof res !== 'object') return { value: res };
  if (Array.isArray(res)) return { items: res };
  if (!Array.isArray(res.inlineImages) || !res.inlineImages.length) return res;

  const clone = { ...res };
  clone.inlineImages = res.inlineImages.map((img, i) => ({
    index: i,
    timestamp: img?.timestamp ?? null,
    mimeType: inferMimeType(img, 'image/jpeg'),
    attachedInFollowUpImagePart: true,
  }));
  return clone;
}

function buildAbortError(msg = 'Request aborted') {
  const err = new Error(msg);
  err.name = 'AbortError';
  return err;
}

function createCombinedSignal(externalSignal, timeoutMs) {
  const controller = new AbortController();
  let timedOut = false;
  const timer = setTimeout(() => {
    timedOut = true;
    controller.abort();
  }, timeoutMs);

  const onExternalAbort = () => controller.abort();
  if (externalSignal) {
    if (externalSignal.aborted) {
      clearTimeout(timer);
      controller.abort();
    } else {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
  }

  return {
    signal: controller.signal,
    wasTimedOut: () => timedOut,
    cleanup: () => {
      clearTimeout(timer);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
    },
  };
}

function normalizeHistoryMessages(historyMessages) {
  if (!Array.isArray(historyMessages)) return [];
  const out = [];
  for (const msg of historyMessages) {
    if (!msg) continue;
    const role = msg.role === 'model' || msg.role === 'assistant' ? 'model' : 'user';
    if (Array.isArray(msg.parts) && msg.parts.length) {
      out.push({ role, parts: msg.parts });
      continue;
    }
    const parts = [];
    if (Array.isArray(msg.images)) {
      for (const img of msg.images) {
        const part = toInlineDataPart(img);
        if (part) parts.push(part);
      }
    }
    const text = typeof msg.text === 'string'
      ? msg.text
      : (typeof msg.content === 'string' ? msg.content : '');
    if (text) parts.push({ text });
    if (parts.length) out.push({ role, parts });
  }
  return out;
}

function extractGeminiError(status, bodyText) {
  let detail = '';
  try {
    const parsed = JSON.parse(bodyText);
    detail = parsed?.error?.message || parsed?.message || '';
  } catch {
    detail = (bodyText || '').trim().slice(0, 220);
  }
  if (status === 429) return `HTTP 429 Quota/Rate Limit${detail ? `: ${detail}` : ''}`;
  if (status === 401 || status === 403) return `HTTP ${status} Auth/Permission${detail ? `: ${detail}` : ''}`;
  return `HTTP ${status}${detail ? `: ${detail}` : ''}`;
}

function isModelUnavailableError(errOrMsg) {
  const msg = String(errOrMsg?.message || errOrMsg || '');
  return /\bHTTP\s*404\b/i.test(msg)
    || /no longer available to new users|models\/[^\s]+ is not found|not supported for generateContent/i.test(msg);
}

export class GeminiKeyPool {
  constructor() {
    this._state = this._load();
  }

  _load() {
    const saved = readStorage();
    const validModelIds = new Set(GEMINI_MODELS.map((m) => m.id));
    const keys = Array.isArray(saved?.keys)
      ? saved.keys
        .filter((k) => k && typeof k.key === 'string' && k.key.trim())
        .map((k, idx) => ({
          id: k.id || makeId(),
          label: typeof k.label === 'string' && k.label.trim() ? k.label.trim() : `Key ${idx + 1}`,
          key: k.key.trim(),
          source: k.source || 'manual',
          enabled: k.enabled !== false,
          status: k.status || 'idle',
          lastError: typeof k.lastError === 'string' ? k.lastError : '',
          lastUsedAt: k.lastUsedAt || null,
          failCount: Number(k.failCount) || 0,
          successCount: Number(k.successCount) || 0,
        }))
      : [];
    const activeIndex = keys.length
      ? Math.max(0, Math.min(keys.length - 1, Number(saved?.activeIndex) || 0))
      : 0;
    const model = validModelIds.has(saved?.model) && !DEPRECATED_MODELS.has(saved?.model)
      ? saved.model
      : DEFAULT_MODEL;
    if (saved?.model && DEPRECATED_MODELS.has(saved.model)) {
      writeStorage({ keys, activeIndex, model });
    }
    return { keys, activeIndex, model };
  }

  _save() {
    writeStorage(this._state);
  }

  getKeys() {
    return this._state.keys.map((k) => ({ ...k }));
  }

  getActiveIndex() {
    if (!this._state.keys.length) return 0;
    return Math.max(0, Math.min(this._state.keys.length - 1, this._state.activeIndex));
  }

  getActiveKeyEntry() {
    if (!this._state.keys.length) return null;
    const idx = this.getActiveIndex();
    return { ...this._state.keys[idx] };
  }

  setActiveIndex(idx) {
    if (!this._state.keys.length) {
      this._state.activeIndex = 0;
      this._save();
      return 0;
    }
    const len = this._state.keys.length;
    const wrapped = ((Number(idx) || 0) % len + len) % len;
    this._state.activeIndex = wrapped;
    this._save();
    return wrapped;
  }

  getModel() {
    return this._state.model || DEFAULT_MODEL;
  }

  setModel(id) {
    const clean = typeof id === 'string' ? id.trim() : '';
    if (!clean) return this.getModel();
    this._state.model = clean;
    this._save();
    return this._state.model;
  }

  async syncEnvKeys({ endpoint = '/api/env-keys', adoptModel = true } = {}) {
    if (typeof fetch !== 'function') return { addedCount: 0, totalEnvKeys: 0, model: null };
    try {
      const resp = await fetch(endpoint, { cache: 'no-store' });
      if (!resp.ok) return { addedCount: 0, totalEnvKeys: 0, model: null };
      const data = await resp.json();
      const envKeys = Array.isArray(data?.keys) ? data.keys : [];
      let addedCount = 0;
      const savedModel = readStorage()?.model;
      const hadCustomSavedModel = Boolean(savedModel && !DEPRECATED_MODELS.has(savedModel));

      for (const item of envKeys) {
        const keyStr = typeof item?.key === 'string' ? item.key.trim() : '';
        if (!keyStr) continue;
        const added = this.addKey(keyStr, item.label || item.envVar || 'Env Key', { source: 'env' });
        if (added) addedCount += 1;
      }

      if (adoptModel && data?.model && (!hadCustomSavedModel || this._state.model !== data.model && DEPRECATED_MODELS.has(this._state.model))) {
        const cleanModel = String(data.model).trim();
        if (cleanModel) {
          this._state.model = cleanModel;
          this._save();
        }
      }
      return { addedCount, totalEnvKeys: envKeys.length, model: data?.model || null };
    } catch {
      return { addedCount: 0, totalEnvKeys: 0, model: null };
    }
  }

  addKey(key, label = '', opts = {}) {
    const cleanKey = typeof key === 'string' ? key.trim().replace(/^["']|["']$/g, '') : '';
    if (!cleanKey) return null;
    const dup = this._state.keys.find((k) => k.key === cleanKey);
    if (dup) {
      let dirty = false;
      if (label && label.trim() && !dup.label) {
        dup.label = label.trim();
        dirty = true;
      }
      if (opts?.source && !dup.source) {
        dup.source = opts.source;
        dirty = true;
      }
      if (dirty) this._save();
      return null;
    }
    const entry = {
      id: makeId(),
      label: typeof label === 'string' && label.trim() ? label.trim() : `Key ${this._state.keys.length + 1}`,
      key: cleanKey,
      source: opts?.source || 'manual',
      enabled: true,
      status: 'idle',
      lastError: '',
      lastUsedAt: null,
      failCount: 0,
      successCount: 0,
    };
    this._state.keys.push(entry);
    if (this._state.keys.length === 1) this._state.activeIndex = 0;
    this._save();
    return { ...entry };
  }

  addBulkKeys(rawText) {
    if (typeof rawText !== 'string' || !rawText.trim()) {
      return { addedCount: 0, skippedCount: 0, added: [] };
    }
    const tokens = rawText
      .split(/[\s,;]+/)
      .map((t) => t.trim().replace(/^["']|["']$/g, ''))
      .filter(Boolean);

    const existing = new Set(this._state.keys.map((k) => k.key));
    const seenBatch = new Set();
    const added = [];
    let skippedCount = 0;

    for (const token of tokens) {
      if (token.length < 8 || existing.has(token) || seenBatch.has(token)) {
        skippedCount += 1;
        continue;
      }
      seenBatch.add(token);
      const entry = {
        id: makeId(),
        label: `Key ${this._state.keys.length + 1}`,
        key: token,
        enabled: true,
        status: 'idle',
        lastError: '',
        lastUsedAt: null,
        failCount: 0,
        successCount: 0,
      };
      this._state.keys.push(entry);
      added.push({ ...entry });
    }

    if (added.length && this._state.keys.length === added.length) {
      this._state.activeIndex = 0;
    }
    if (added.length) this._save();
    return { addedCount: added.length, skippedCount, added };
  }

  removeKey(id) {
    const idx = this._state.keys.findIndex((k) => k.id === id);
    if (idx < 0) return false;
    this._state.keys.splice(idx, 1);
    if (!this._state.keys.length) {
      this._state.activeIndex = 0;
    } else if (this._state.activeIndex >= this._state.keys.length) {
      this._state.activeIndex = 0;
    } else if (idx < this._state.activeIndex) {
      this._state.activeIndex = Math.max(0, this._state.activeIndex - 1);
    }
    this._save();
    return true;
  }

  toggleKey(id, enabled) {
    const entry = this._state.keys.find((k) => k.id === id);
    if (!entry) return null;
    entry.enabled = enabled === undefined ? !entry.enabled : Boolean(enabled);
    if (entry.enabled && entry.status === 'failed') {
      entry.status = 'idle';
      entry.lastError = '';
    }
    this._save();
    return { ...entry };
  }

  updateKeyLabel(id, label) {
    const entry = this._state.keys.find((k) => k.id === id);
    if (!entry) return null;
    entry.label = typeof label === 'string' && label.trim() ? label.trim() : entry.label;
    this._save();
    return { ...entry };
  }

  moveKey(id, dir) {
    const idx = this._state.keys.findIndex((k) => k.id === id);
    if (idx < 0) return false;
    const step = dir === 'up' || Number(dir) < 0 ? -1 : 1;
    const target = idx + step;
    if (target < 0 || target >= this._state.keys.length) return false;
    const activeId = this._state.keys[this.getActiveIndex()]?.id;
    const [moved] = this._state.keys.splice(idx, 1);
    this._state.keys.splice(target, 0, moved);
    if (activeId) {
      const nextActive = this._state.keys.findIndex((k) => k.id === activeId);
      if (nextActive >= 0) this._state.activeIndex = nextActive;
    }
    this._save();
    return true;
  }

  resetHealth() {
    for (const k of this._state.keys) {
      k.status = 'idle';
      k.lastError = '';
      k.failCount = 0;
      k.successCount = 0;
    }
    this._save();
  }

  async _callEndpoint(entry, model, payload, signal) {
    const url = `${API_BASE}/${encodeURIComponent(model)}:generateContent?key=${encodeURIComponent(entry.key)}`;
    const timer = createCombinedSignal(signal, REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: timer.signal,
      });
      const text = await res.text();
      if (!res.ok) {
        throw new Error(extractGeminiError(res.status, text));
      }
      let json;
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error('Invalid JSON response from Gemini API');
      }
      if (json?.promptFeedback?.blockReason) {
        throw new Error(`Prompt blocked (${json.promptFeedback.blockReason})`);
      }
      const candidate = json?.candidates?.[0];
      const parts = candidate?.content?.parts;
      if (!candidate || !Array.isArray(parts) || parts.length === 0) {
        const reason = candidate?.finishReason || 'EMPTY_CANDIDATE';
        throw new Error(`Empty/blocked Gemini candidate (${reason})`);
      }
      return json;
    } catch (err) {
      if (signal?.aborted) {
        throw buildAbortError('Aborted by user');
      }
      if (timer.wasTimedOut()) {
        throw new Error(`Request timeout after ${Math.round(REQUEST_TIMEOUT_MS / 1000)}s`);
      }
      throw err instanceof Error ? err : new Error(String(err));
    } finally {
      timer.cleanup();
    }
  }

  _findNextEnabledIndex(startIdx, triedSet) {
    const len = this._state.keys.length;
    for (let offset = 1; offset <= len; offset += 1) {
      const candidate = (startIdx + offset) % len;
      if (!triedSet.has(candidate) && this._state.keys[candidate]?.enabled) {
        return candidate;
      }
    }
    return -1;
  }

  async _generateWithStickyLoop(payload, { model = this.getModel(), onEvent, signal } = {}) {
    const keys = this._state.keys;
    if (!keys.length) {
      throw new Error('No Gemini API keys configured. Add at least one key in the AI Key Pool.');
    }
    const enabledCount = keys.filter((k) => k.enabled).length;
    if (!enabledCount) {
      throw new Error('All Gemini API keys are disabled. Enable at least one key to continue.');
    }

    let currentIdx = this.getActiveIndex();
    if (!keys[currentIdx]?.enabled) {
      currentIdx = this._findNextEnabledIndex(currentIdx, new Set());
      this._state.activeIndex = currentIdx;
      this._save();
    }

    let activeModel = model;
    const triedModels = new Set([activeModel]);
    const tried = new Set();
    const failures = [];

    for (let attempt = 0; attempt < keys.length + MODEL_FALLBACK_ORDER.length && currentIdx >= 0; attempt += 1) {
      if (signal?.aborted) throw buildAbortError('Aborted by user');
      const entry = keys[currentIdx];
      tried.add(currentIdx);

      try {
        const responseJson = await this._callEndpoint(entry, activeModel, payload, signal);
        this._state.activeIndex = currentIdx;
        if (this._state.model !== activeModel) this._state.model = activeModel;
        entry.successCount = (entry.successCount || 0) + 1;
        entry.status = 'active';
        entry.lastError = '';
        entry.lastUsedAt = Date.now();
        this._save();
        return {
          responseJson,
          keyUsed: { ...entry, index: currentIdx },
          model: activeModel,
        };
      } catch (err) {
        if (err?.name === 'AbortError' || signal?.aborted) {
          throw err;
        }
        const reason = err?.message || String(err);

        // Model 404/deprecation is not an API key failure — switch model on the SAME key first
        if (isModelUnavailableError(reason)) {
          const nextModel = MODEL_FALLBACK_ORDER.find((m) => !triedModels.has(m));
          if (nextModel) {
            triedModels.add(nextModel);
            const prevModel = activeModel;
            activeModel = nextModel;
            this._state.model = nextModel;
            this._save();
            onEvent?.({
              type: 'status',
              message: `Model ${prevModel} unavailable → switched to ${nextModel}`,
            });
            continue;
          }
        }

        entry.failCount = (entry.failCount || 0) + 1;
        entry.status = 'failed';
        entry.lastError = reason;
        entry.lastUsedAt = Date.now();
        this._save();

        failures.push(`${entry.label || `Key ${currentIdx + 1}`}: ${reason}`);

        const nextIdx = this._findNextEnabledIndex(currentIdx, tried);
        if (nextIdx >= 0) {
          const nextEntry = keys[nextIdx];
          this._state.activeIndex = nextIdx;
          this._save();
          onEvent?.({
            type: 'key_switch',
            fromIndex: currentIdx,
            fromLabel: entry.label || `Key ${currentIdx + 1}`,
            toIndex: nextIdx,
            toLabel: nextEntry.label || `Key ${nextIdx + 1}`,
            reason,
          });
          currentIdx = nextIdx;
        } else {
          break;
        }
      }
    }

    throw new Error(`All enabled Gemini API keys (${failures.length}) failed:\n- ${failures.join('\n- ')}`);
  }

  async testKeyConnection(keyId = null) {
    let model = this.getModel();
    let idx = keyId ? this._state.keys.findIndex((k) => k.id === keyId) : this.getActiveIndex();
    if (idx < 0 || !this._state.keys[idx]) {
      return { ok: false, latencyMs: 0, error: 'No matching API key found.', model };
    }
    if (!keyId && !this._state.keys[idx].enabled) {
      const next = this._findNextEnabledIndex(idx, new Set());
      if (next >= 0) idx = next;
    }
    const entry = this._state.keys[idx];
    const startedAt = performance.now();
    const triedModels = new Set([model]);
    while (true) {
      try {
        await this._callEndpoint(
          entry,
          model,
          {
            contents: [{ role: 'user', parts: [{ text: 'Reply OK' }] }],
            generationConfig: { maxOutputTokens: 16, temperature: 0 },
          },
          null,
        );
        const latencyMs = Math.round(performance.now() - startedAt);
        entry.successCount = (entry.successCount || 0) + 1;
        entry.status = 'active';
        entry.lastError = '';
        entry.lastUsedAt = Date.now();
        this._state.activeIndex = idx;
        if (this._state.model !== model) this._state.model = model;
        this._save();
        return { ok: true, latencyMs, error: '', model };
      } catch (err) {
        const error = err?.message || String(err);
        if (isModelUnavailableError(error)) {
          const nextModel = MODEL_FALLBACK_ORDER.find((m) => !triedModels.has(m));
          if (nextModel) {
            triedModels.add(nextModel);
            model = nextModel;
            this._state.model = nextModel;
            this._save();
            continue;
          }
        }
        const latencyMs = Math.round(performance.now() - startedAt);
        entry.failCount = (entry.failCount || 0) + 1;
        entry.status = 'failed';
        entry.lastError = error;
        entry.lastUsedAt = Date.now();
        this._save();
        return { ok: false, latencyMs, error, model };
      }
    }
  }

  async runAgentTurn({
    userText,
    historyMessages = [],
    images = [],
    toolDeclarations = [],
    executeTool,
    systemInstruction = '',
    onEvent,
    signal,
    maxSteps = 12,
  }) {
    let model = this.getModel();
    const contents = normalizeHistoryMessages(historyMessages);

    const userParts = [];
    if (Array.isArray(images)) {
      for (const img of images) {
        const part = toInlineDataPart(img);
        if (part) userParts.push(part);
      }
    }
    const promptText = typeof userText === 'string' && userText.trim()
      ? userText.trim()
      : (userParts.length ? 'Analyze these visual frames and timeline state.' : 'Inspect the current timeline and help.');
    userParts.push({ text: promptText });
    contents.push({ role: 'user', parts: userParts });

    const toolRuns = [];
    let lastKeyUsed = this.getActiveKeyEntry();

    for (let step = 0; step < maxSteps; step += 1) {
      if (signal?.aborted) throw buildAbortError('Aborted by user');

      const allowTools = Array.isArray(toolDeclarations) && toolDeclarations.length > 0 && step < maxSteps - 1;
      const payload = {
        contents,
        generationConfig: { temperature: 0.35 },
      };
      if (typeof systemInstruction === 'string' && systemInstruction.trim()) {
        payload.systemInstruction = { parts: [{ text: systemInstruction }] };
      }
      if (allowTools) {
        payload.tools = [{ functionDeclarations: toolDeclarations }];
        payload.toolConfig = { functionCallingConfig: { mode: 'AUTO' } };
      }

      const { responseJson, keyUsed, model: usedModel } = await this._generateWithStickyLoop(payload, { model, onEvent, signal });
      if (usedModel) model = usedModel;
      lastKeyUsed = keyUsed;

      const candidate = responseJson?.candidates?.[0];
      const modelParts = candidate?.content?.parts || [];
      contents.push({ role: 'model', parts: modelParts });

      const functionCalls = modelParts.filter((p) => p && p.functionCall);
      if (!functionCalls.length) {
        const text = modelParts
          .filter((p) => typeof p?.text === 'string' && !p.thought)
          .map((p) => p.text)
          .join('\n')
          .trim();
        return { text, keyUsed: lastKeyUsed, toolRuns, model };
      }

      const responseParts = [];
      const followUpImageParts = [];

      for (const part of functionCalls) {
        if (signal?.aborted) throw buildAbortError('Aborted by user');
        const name = part.functionCall.name;
        const args = part.functionCall.args && typeof part.functionCall.args === 'object'
          ? part.functionCall.args
          : {};

        onEvent?.({ type: 'tool_start', name, args });

        let res;
        try {
          res = typeof executeTool === 'function'
            ? await executeTool(name, args)
            : { ok: false, error: 'No executeTool handler provided' };
        } catch (err) {
          res = { ok: false, error: err?.message || String(err) };
        }

        onEvent?.({ type: 'tool_done', name, args, result: res });
        toolRuns.push({ name, args, result: res });

        if (res && Array.isArray(res.inlineImages) && res.inlineImages.length) {
          for (const img of res.inlineImages) {
            const imgPart = toInlineDataPart(img);
            if (!imgPart) continue;
            if (img?.timestamp !== undefined && img?.timestamp !== null) {
              followUpImageParts.push({ text: `[Sampled Stage Frame @ ${Number(img.timestamp).toFixed(2)}s]` });
            }
            followUpImageParts.push(imgPart);
          }
        }

        responseParts.push({
          functionResponse: {
            name,
            response: {
              result: sanitizeToolResultForJson(res),
            },
          },
        });
      }

      contents.push({
        role: 'user',
        parts: [...responseParts, ...followUpImageParts],
      });
    }

    return {
      text: `Completed ${toolRuns.length} tool action(s).`,
      keyUsed: lastKeyUsed,
      toolRuns,
      model,
    };
  }
}
