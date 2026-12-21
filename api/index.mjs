import { createApiApp } from '../server/app.mjs';

const apiApp = createApiApp({ env: process.env });

export default async function handler(req, res) {
  const urlObj = new URL(req.url || '/', `https://${req.headers.host || 'localhost'}`);
  let pathname = urlObj.pathname;

  if (urlObj.searchParams.has('__path')) {
    const rawSub = urlObj.searchParams.get('__path') || '';
    pathname = `/api/${rawSub.replace(/^\/+/, '')}`;
  } else if (!pathname.startsWith('/api')) {
    pathname = `/api${pathname.startsWith('/') ? pathname : `/${pathname}`}`;
  }

  const method = (req.method || 'GET').toUpperCase();

  try {
    await apiApp.handleApi(req, res, pathname, method);
  } catch (err) {
    console.error(`[VERCEL ${method} ${pathname}]`, err);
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
}
