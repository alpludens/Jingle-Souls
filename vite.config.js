import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const TOOLBOX_SOURCE_PATH = path.resolve(__dirname, 'src/ui/developerToolbox.js');

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function toolboxPersistencePlugin() {
  return {
    name: 'dev-toolbox-source-persistence',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__toolbox/save', async (req, res, next) => {
        if (req.method !== 'POST') return next();
        try {
          const payload = await readJsonBody(req);
          const nextDefaults = payload?.defaults;
          if (!nextDefaults || typeof nextDefaults !== 'object') {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false, error: 'Missing defaults object' }));
            return;
          }

          const src = fs.readFileSync(TOOLBOX_SOURCE_PATH, 'utf8');
          const startTag = '/* @TOOLBOX_DEFAULT_MATH_START */';
          const endTag = '/* @TOOLBOX_DEFAULT_MATH_END */';
          const startIdx = src.indexOf(startTag);
          const endIdx = src.indexOf(endTag);
          if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
            res.statusCode = 500;
            res.end(JSON.stringify({ ok: false, error: 'Markers not found in developerToolbox.js' }));
            return;
          }

          const formatted = JSON.stringify(nextDefaults, null, 2);
          const updated =
            src.slice(0, startIdx + startTag.length) +
            '\nconst DEFAULT_MATH = ' +
            formatted +
            ';\n' +
            src.slice(endIdx);

          const tmpPath = `${TOOLBOX_SOURCE_PATH}.tmp`;
          fs.writeFileSync(tmpPath, updated, 'utf8');
          fs.renameSync(tmpPath, TOOLBOX_SOURCE_PATH);

          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: true }));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: String(err?.message || err) }));
        }
      });

      server.middlewares.use('/__toolbox/delete-module', async (req, res, next) => {
        if (req.method !== 'POST') return next();
        try {
          const payload = await readJsonBody(req);
          const moduleId = String(payload?.moduleId || '').trim();
          if (!/^[a-z0-9_-]+$/i.test(moduleId)) {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false, error: 'Invalid moduleId' }));
            return;
          }

          const src = fs.readFileSync(TOOLBOX_SOURCE_PATH, 'utf8');
          const startTag = `/* @TOOLBOX_MODULE_START:${moduleId} */`;
          const endTag = `/* @TOOLBOX_MODULE_END:${moduleId} */`;
          const startIdx = src.indexOf(startTag);
          const endIdx = src.indexOf(endTag);
          if (startIdx === -1 || endIdx === -1 || endIdx < startIdx) {
            res.statusCode = 404;
            res.end(JSON.stringify({ ok: false, error: `Module marker not found: ${moduleId}` }));
            return;
          }

          const updated =
            src.slice(0, startIdx).replace(/[ \t]*$/, '') +
            src.slice(endIdx + endTag.length).replace(/^\r?\n/, '');

          const tmpPath = `${TOOLBOX_SOURCE_PATH}.tmp`;
          fs.writeFileSync(tmpPath, updated, 'utf8');
          fs.renameSync(tmpPath, TOOLBOX_SOURCE_PATH);

          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: true }));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: String(err?.message || err) }));
        }
      });
    }
  };
}

export default defineConfig({
  plugins: [toolboxPersistencePlugin()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: false
  }
});
