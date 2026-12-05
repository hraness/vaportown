import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
const root = resolve('apps/web/dist/client');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.json': 'application/json' };
const server = createServer(async (request, response) => {
  try {
    const pathname = decodeURIComponent(new URL(request.url, 'http://localhost').pathname);
    if (pathname.startsWith('/api/')) {
      const body = pathname === '/api/auth/session' ? { authenticated: false, authMode: 'live', user: null, session: null, passkeys: [] } : { status: 'ok', service: 'vaportown' };
      response.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(body)); return;
    }
    let file = resolve(root, `.${pathname}`);
    if (file !== root && !file.startsWith(root + sep)) { response.writeHead(403).end(); return; }
    let body;
    try { body = await readFile(file); } catch (error) {
      file = resolve(error.code === 'EISDIR' ? file : root, 'index.html');
      body = await readFile(file);
    }
    response.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' }).end(body);
  } catch { response.writeHead(500).end(); }
});
server.listen(Number(process.env.PORT ?? 0), '127.0.0.1', () => console.log(`VAPOR_JOURNEY_URL=http://127.0.0.1:${server.address().port}`));
const stop = () => server.close(() => process.exit(0));
process.on('SIGINT', stop); process.on('SIGTERM', stop);
