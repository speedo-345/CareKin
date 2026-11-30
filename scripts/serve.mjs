/**
 * Local & container HTTP server with MongoDB Atlas & Auth API
 *
 * Serves static assets + PWA shell AND exposes /api/* endpoints for
 * authentication, patient medical history/medications sync, caregiver-authorized
 * doctor invitations, and clinical notes.
 */

import { familySpeech } from './family-speech.mjs';
import { connectDatabase, loadLocalEnv } from '../server/db.mjs';
import { handleApiRequest } from '../server/auth.mjs';
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dir = resolve(fileURLToPath(import.meta.url), '..', '..');
loadLocalEnv(__dir);
const args = process.argv.slice(2);
const portIdx = args.indexOf('--port');
const hostIdx = args.indexOf('--host');
const PORT = portIdx !== -1 ? Number(args[portIdx + 1]) : Number(process.env.PORT || 8000);
const HOST = hostIdx !== -1 ? args[hostIdx + 1] : (process.env.HOST || '127.0.0.1');

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.wav': 'audio/wav',
  '.webmanifest': 'application/manifest+json; charset=utf-8'
};

const NO_CACHE_PATHS = new Set([
  '/index.html',
  '/doctor.html',
  '/sw.mjs',
  '/src/offline/shell.mjs',
  '/manifest.webmanifest',
  '/src/ui/styles.css'
]);

const store = await connectDatabase({ cwd: __dir });

const server = createServer(async (req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url || '/', 'http://localhost').pathname);
  } catch {
    res.writeHead(400, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (pathname === '/api/family-speech') return familySpeech(req, res);

  if (pathname.startsWith('/api/')) {
    return handleApiRequest(req, res, { store });
  }

  if (!['GET', 'HEAD'].includes(req.method || 'GET')) {
    res.writeHead(405, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  if (pathname === '/healthz' || pathname === '/health') {
    const body = JSON.stringify({
      ok: true,
      database: {
        mode: store.mode,
        configured: Boolean(store.configured),
        connected: Boolean(store.connected),
        dbName: store.dbName || null
      }
    });
    res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(req.method === 'HEAD' ? undefined : body);
    return;
  }

  if (pathname === '/') pathname = '/index.html';

  if (pathname.split('/').some((seg) => seg.startsWith('.'))) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  const filepath = resolve(__dir, '.' + pathname);
  if (filepath !== __dir && !filepath.startsWith(__dir + sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  try {
    const info = await stat(filepath);
    const target = info.isDirectory() ? join(filepath, 'index.html') : filepath;
    const data = await readFile(target);
    const ext = extname(target).toLowerCase();
    const headers = {
      'Content-Type': MIME[ext] ?? 'application/octet-stream',
      'Service-Worker-Allowed': '/',
      'X-Content-Type-Options': 'nosniff'
    };
    if (NO_CACHE_PATHS.has(pathname) || pathname.endsWith('/sw.mjs')) {
      headers['Cache-Control'] = 'no-cache';
    }
    res.writeHead(200, headers);
    res.end(req.method === 'HEAD' ? undefined : data);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end(`Not found: ${pathname}`);
  }
});

const shutdown = async () => {
  await store.close?.().catch(() => {});
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 2000).unref();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.listen(PORT, HOST, () => {
  const displayHost = HOST === '0.0.0.0' ? 'localhost' : HOST;
  console.log(`Familiar Play is running at http://${displayHost}:${PORT} (bound to ${HOST})`);
  console.log(`Database mode: ${store.mode} (connected=${Boolean(store.connected)})`);
  console.log('Press Ctrl+C to stop.');
});
