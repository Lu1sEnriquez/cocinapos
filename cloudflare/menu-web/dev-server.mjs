// Local zero-dependency SPA static server for testing cloudflare/menu-web on LAN.
// Usage: node dev-server.mjs [port]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = path.dirname(fileURLToPath(import.meta.url));
const port = Number(process.argv[2] || process.env.PORT || 4173);

const MIME = {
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
  '.ico': 'image/x-icon',
};

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];
  let decoded = '/';
  try {
    decoded = decodeURIComponent(urlPath);
  } catch {
    res.writeHead(400);
    res.end('Bad Request');
    return;
  }

  const candidate = path.normalize(path.join(dir, decoded === '/' ? 'index.html' : decoded));
  const safePath = candidate.startsWith(dir) ? candidate : path.join(dir, 'index.html');

  const serveFile = (filePath) => {
    const ext = path.extname(filePath).toLowerCase();
    fs.readFile(filePath, (err, content) => {
      if (err) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      res.writeHead(200, {
        'Content-Type': MIME[ext] || 'application/octet-stream',
        'Cache-Control': 'no-store',
        'Access-Control-Allow-Origin': '*',
      });
      res.end(content);
    });
  };

  if (fs.existsSync(safePath) && fs.statSync(safePath).isFile()) {
    serveFile(safePath);
    return;
  }

  // SPA fallback matching Cloudflare Pages `_redirects` (`/* /index.html 200`)
  serveFile(path.join(dir, 'index.html'));
});

server.listen(port, '0.0.0.0', () => {
  console.log(`CocinaPOS Menu Web local server listening on http://0.0.0.0:${port}`);
});
