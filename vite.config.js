import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { collectGeminiEnvConfig } from './env-keys-helper.mjs';

const ROOT = path.dirname(fileURLToPath(import.meta.url));

function ramuEnvKeysPlugin() {
  return {
    name: 'ramu-env-keys',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const reqUrl = (req.url || '/').split('?')[0];
        if (/(^|[/\\])\.env/i.test(reqUrl)) {
          res.statusCode = 403;
          res.end('Forbidden');
          return;
        }
        if (reqUrl === '/api/env-keys' && (req.method === 'GET' || req.method === 'HEAD')) {
          const payload = JSON.stringify(collectGeminiEnvConfig(ROOT));
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          if (req.method === 'HEAD') {
            res.end();
            return;
          }
          res.end(payload);
          return;
        }
        next();
      });
    },
  };
}

export default {
  plugins: [ramuEnvKeysPlugin()],
};
