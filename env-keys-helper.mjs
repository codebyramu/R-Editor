import fs from 'node:fs';
import path from 'node:path';

/**
 * Parses key=value pairs from a dotenv file without executing shell syntax.
 */
export function parseDotEnvFile(filePath) {
  const vars = {};
  if (!fs.existsSync(filePath)) return vars;
  const raw = fs.readFileSync(filePath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;
    const clean = trimmed.startsWith('export ') ? trimmed.slice(7).trim() : trimmed;
    const eqIdx = clean.indexOf('=');
    if (eqIdx <= 0) continue;
    const name = clean.slice(0, eqIdx).trim();
    let val = clean.slice(eqIdx + 1).trim();
    if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
      val = val.slice(1, -1);
    }
    if (name && val) vars[name] = val;
  }
  return vars;
}

/**
 * Collects Gemini API keys and optional default model from .env, .env.local, and process.env.
 */
export function collectGeminiEnvConfig(rootDir) {
  const merged = {
    ...parseDotEnvFile(path.join(rootDir, '.env')),
    ...parseDotEnvFile(path.join(rootDir, '.env.local')),
  };
  for (const [k, v] of Object.entries(process.env)) {
    if (v && /^GEMINI_(API_KEY(_\d+)?|API_KEYS|MODEL)$/.test(k)) {
      merged[k] = v;
    }
  }

  const keys = [];
  const seen = new Set();
  const pushKey = (key, envVar, label) => {
    const clean = String(key || '').trim();
    if (!clean || clean.startsWith('your_') || seen.has(clean)) return;
    seen.add(clean);
    keys.push({ key: clean, envVar, label });
  };

  if (merged.GEMINI_API_KEY) {
    pushKey(merged.GEMINI_API_KEY, 'GEMINI_API_KEY', 'Env Key (GEMINI_API_KEY)');
  }
  const numbered = Object.keys(merged)
    .map((name) => {
      const m = /^GEMINI_API_KEY_(\d+)$/.exec(name);
      return m ? { name, num: Number(m[1]) } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.num - b.num);
  for (const item of numbered) {
    pushKey(merged[item.name], item.name, `Env #${item.num} (${item.name})`);
  }
  if (merged.GEMINI_API_KEYS) {
    merged.GEMINI_API_KEYS.split(/[\s,;]+/).forEach((k, idx) => {
      pushKey(k, 'GEMINI_API_KEYS', `Env List #${idx + 1}`);
    });
  }

  return {
    keys,
    model: merged.GEMINI_MODEL || null,
  };
}
