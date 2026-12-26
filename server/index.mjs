import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApiApp } from './app.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.join(ROOT_DIR, 'dist');

// Load .env from project root without overriding existing process.env vars
function loadDotEnv() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    const content = fs.readFileSync(envPath, 'utf8');
    for (const rawLine of content.split(/\r?\n/)) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eq = line.indexOf('=');
      if (eq <= 0) continue;
      const key = line.slice(0, eq).trim();
      let val = line.slice(eq + 1).trim();
      if ((val.startsWith('"') && val.endsWith('"')) || (val.startsWith("'") && val.endsWith("'"))) {
        val = val.slice(1, -1);
      }
      if (!(key in process.env)) process.env[key] = val;
    }
  } catch {
    // ignore unreadable .env
  }
}

loadDotEnv();

const PORT = Number(process.env.PORT || 3001);
const DISABLE_BOT_POLLER = process.env.DISABLE_BOT_POLLER === 'true';

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
};

const apiApp = createApiApp({ env: process.env });

function serveStatic(res, pathname) {
  if (!fs.existsSync(DIST_DIR)) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Frontend build not found. Run "npm run build" first.');
    return;
  }

  const safePath = pathname === '/' ? '/index.html' : pathname;
  const resolved = path.normalize(path.join(DIST_DIR, safePath));
  if (resolved !== DIST_DIR && !resolved.startsWith(DIST_DIR + path.sep)) {
    res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Forbidden');
    return;
  }

  let filePath = resolved;
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    if (path.extname(safePath)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Not found');
      return;
    }
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath).toLowerCase();
  const contentType = MIME_TYPES[ext] || 'application/octet-stream';
  res.writeHead(200, {
    'Content-Type': contentType,
    'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
  });
  fs.createReadStream(filePath).pipe(res);
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;
  const method = (req.method || 'GET').toUpperCase();

  try {
    if (pathname.startsWith('/api/')) {
      await apiApp.handleApi(req, res, pathname, method);
      return;
    }
    serveStatic(res, pathname);
  } catch (err) {
    console.error(`[${method} ${pathname}]`, err);
    if (!res.headersSent) {
      const msg = err instanceof Error ? err.message : 'Internal server error';
      const status =
        err?.statusCode ||
        (msg === 'Invalid JSON body' ? 400 : msg === 'Payload too large' ? 413 : 500);
      res.writeHead(status, {
        'Content-Type': 'application/json; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(JSON.stringify({ error: msg }));
    }
  }
});

server.listen(PORT, async () => {
  console.log(`Plan Tracker server running on http://localhost:${PORT}`);
  console.log(`  Storage backend:       ${apiApp.store.mode.toUpperCase()}`);
  console.log(
    `  Telegram verification: ${apiApp.config.botTokenConfigured ? 'ENABLED' : 'NOT SET (configure BOT_TOKEN)'}`
  );
  console.log(
    `  Telegram Login Widget: ${
      apiApp.config.botTokenConfigured && apiApp.config.botUsername
        ? `@${apiApp.config.botUsername}`
        : 'NOT SET (configure BOT_USERNAME)'
    }`
  );
  console.log(
    `  Local dev login mode:  ${apiApp.config.allowDevLogin ? 'ENABLED (no BOT_TOKEN)' : 'DISABLED'}`
  );
  if (apiApp.config.botTokenConfigured && !DISABLE_BOT_POLLER) {
    void apiApp.botService.startPolling();
  }
});
