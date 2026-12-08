/**
 * @fileoverview Dev-only Vite middleware plugin allowing /admin no-code edits
 * to persist directly into src/data/*.json on disk.
 * Never included in production or Play Store builds (apply: 'serve').
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.resolve(__dirname, '../src/data');

const ALLOWED_CATALOGS = new Map([
  ['config', 'config.json'],
  ['orgTiers', 'orgTiers.json'],
  ['archetypes', 'archetypes.json'],
  ['cards', 'cards.json'],
  ['monsters', 'monsters.json'],
  ['items', 'items.json'],
  ['chapterTemplates', 'chapterTemplates.json'],
  ['locales/pt-BR', 'locales/pt-BR.json'],
  ['locales/en-US', 'locales/en-US.json']
]);

/**
 * Reads the expected salted SHA-256 admin PIN hash from src/data/config.json.
 * @returns {Promise<string>}
 */
async function getExpectedAdminHash() {
  const raw = await fs.readFile(path.join(DATA_DIR, 'config.json'), 'utf8');
  const parsed = JSON.parse(raw);
  return parsed?.security?.adminPinHash ?? '';
}

/**
 * Collects UTF-8 request body up to 2 MB.
 * @param {import('node:http').IncomingMessage} req
 * @returns {Promise<string>}
 */
function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > 2 * 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

/**
 * Creates the Vite dev-only plugin for persisting /admin catalog edits to disk.
 * @returns {import('vite').Plugin}
 */
export function adminSyncPlugin() {
  return {
    name: 'veilbreakers-admin-sync',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/__admin/save-catalog', async (req, res) => {
        if (req.method !== 'POST') {
          res.statusCode = 405;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: 'Method not allowed' }));
          return;
        }

        try {
          const pinHash = String(req.headers['x-admin-pin-hash'] || '').trim();
          const expectedHash = await getExpectedAdminHash();
          if (!expectedHash || pinHash !== expectedHash) {
            res.statusCode = 403;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: 'Unauthorized admin PIN hash' }));
            return;
          }

          const rawBody = await readBody(req);
          const payload = JSON.parse(rawBody);
          const relFile = ALLOWED_CATALOGS.get(payload?.catalogName);
          if (!relFile) {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: 'Invalid catalogName' }));
            return;
          }

          if (payload.data === undefined || payload.data === null || typeof payload.data !== 'object') {
            res.statusCode = 400;
            res.setHeader('Content-Type', 'application/json');
            res.end(JSON.stringify({ ok: false, error: 'Invalid catalog data' }));
            return;
          }

          const targetPath = path.resolve(DATA_DIR, relFile);
          if (!targetPath.startsWith(DATA_DIR)) {
            res.statusCode = 400;
            res.end(JSON.stringify({ ok: false, error: 'Path traversal blocked' }));
            return;
          }

          await fs.mkdir(path.dirname(targetPath), { recursive: true });
          await fs.writeFile(targetPath, JSON.stringify(payload.data, null, 2) + '\n', 'utf8');

          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: true, file: relFile }));
        } catch (err) {
          res.statusCode = 500;
          res.setHeader('Content-Type', 'application/json');
          res.end(JSON.stringify({ ok: false, error: err.message }));
        }
      });
    }
  };
}
