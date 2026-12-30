import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(fileURLToPath(new URL('../dist', import.meta.url)));
const host = process.env.HOST || '0.0.0.0';
const port = Number(process.env.PORT || 8080);

const types = {
  '.css': 'text/css; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.webmanifest': 'application/manifest+json',
  '.webp': 'image/webp',
  '.xml': 'application/xml; charset=utf-8'
};

function safePath(urlPath) {
  let decoded;
  try {
    decoded = decodeURIComponent(String(urlPath || '/').split('?')[0].split('#')[0]);
  } catch {
    return null;
  }
  if (!decoded || decoded.includes('\0')) return null;
  const cleaned = normalize(decoded).replace(/^(\.\.(\/|\\|$))+/, '');
  const absolute = resolve(root, '.' + (cleaned.startsWith('/') ? cleaned : '/' + cleaned));
  if (absolute !== root && !absolute.startsWith(root + sep)) return null;
  return absolute;
}

function send(res, status, filePath) {
  const type = types[extname(filePath)] || 'application/octet-stream';
  res.writeHead(status, {
    'Content-Type': type,
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Studio-Preview': 'tinandtopo'
  });
  createReadStream(filePath).pipe(res);
}

function sendText(res, status, body) {
  res.writeHead(status, {
    'Content-Type': 'text/plain; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
    'X-Studio-Preview': 'tinandtopo'
  });
  res.end(body);
}

const server = createServer((req, res) => {
  try {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' });
      res.end('Method not allowed');
      return;
    }

    const target = safePath(req.url || '/');
    if (!target) {
      sendText(res, 400, 'Bad request');
      return;
    }

    let filePath = target;
    if (existsSync(filePath) && statSync(filePath).isDirectory()) {
      filePath = join(filePath, 'index.html');
    }

    if (!existsSync(filePath) || !statSync(filePath).isFile()) {
      const notFound = join(root, '404.html');
      if (existsSync(notFound)) {
        send(res, 404, notFound);
        return;
      }
      sendText(res, 404, 'Not found');
      return;
    }

    if (req.method === 'HEAD') {
      const type = types[extname(filePath)] || 'application/octet-stream';
      res.writeHead(200, {
        'Content-Type': type,
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff',
        'X-Studio-Preview': 'tinandtopo'
      });
      res.end();
      return;
    }

    send(res, 200, filePath);
  } catch {
    if (!res.headersSent) sendText(res, 400, 'Bad request');
    else res.end();
  }
});

let listenAttempts = 0;

function listen() {
  listenAttempts += 1;
  server.listen({ port, host, reuseAddr: true }, () => {
    console.log(`Studio preview: http://127.0.0.1:${port}/`);
  });
}

server.on('error', (error) => {
  if (error.code === 'EADDRINUSE' && listenAttempts < 40) {
    setTimeout(listen, 500);
    return;
  }
  console.error(error.message);
  process.exit(1);
});

listen();
