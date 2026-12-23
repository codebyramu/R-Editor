import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 4173);
const HOST = process.env.HOST || '127.0.0.1';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webm': 'video/webm',
  '.mov': 'video/quicktime',
  '.mp4': 'video/mp4',
  '.wav': 'audio/wav',
  '.wasm': 'application/wasm',
};

function parseDotEnvFile(filePath) {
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

function collectGeminiEnvConfig() {
  const merged = {
    ...parseDotEnvFile(path.join(ROOT, '.env')),
    ...parseDotEnvFile(path.join(ROOT, '.env.local')),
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

function resolveSafePath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(urlPath.split('?')[0]);
  } catch {
    return null;
  }
  if (decoded === '/' || decoded === '') decoded = '/index.html';
  const rel = path.normalize(decoded).replace(/^[/\\]+/, '');
  if (rel.startsWith('..') || rel.startsWith('_backup') || /(^|[/\\])\.env/i.test(rel)) return null;
  const full = path.join(ROOT, rel);
  if (!full.startsWith(ROOT)) return null;
  return full;
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  const reqUrl = (req.url || '/').split('?')[0];
  if (reqUrl === '/api/env-keys') {
    const cfg = collectGeminiEnvConfig();
    const payload = JSON.stringify(cfg);
    res.writeHead(200, {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    res.end(payload);
    return;
  }

  const filePath = resolveSafePath(req.url || '/');
  if (!filePath || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not Found');
    return;
  }

  const stat = fs.statSync(filePath);
  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  const range = req.headers.range;

  if (range) {
    const match = /^bytes=(\d*)-(\d*)$/.exec(range);
    if (!match) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }
    const start = match[1] ? Number(match[1]) : 0;
    const end = match[2] ? Math.min(stat.size - 1, Number(match[2])) : stat.size - 1;
    if (start > end || start >= stat.size) {
      res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` });
      res.end();
      return;
    }
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${stat.size}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': end - start + 1,
      'Content-Type': contentType,
      'Cache-Control': 'no-cache',
    });
    if (req.method === 'HEAD') {
      res.end();
      return;
    }
    fs.createReadStream(filePath, { start, end }).pipe(res);
    return;
  }

  res.writeHead(200, {
    'Content-Type': contentType,
    'Content-Length': stat.size,
    'Accept-Ranges': 'bytes',
    'Cache-Control': 'no-cache',
  });
  if (req.method === 'HEAD') {
    res.end();
    return;
  }
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, HOST, () => {
  console.log(`Ramu Editor server running at http://${HOST}:${PORT}/`);
  console.log(`Original preserved Clipchamp shell: http://${HOST}:${PORT}/legacy/clipchamp-shell.html`);
});
