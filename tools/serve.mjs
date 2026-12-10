// Τοπικός server για δοκιμή από το κινητό στο ίδιο Wi-Fi. Χωρίς εξαρτήσεις.
// Σερβίρει ΜΟΝΟ τον κώδικα της εφαρμογής (index.html, css/, js/, manifest, icons/, catalogs/).
// Ο φάκελος source/ και ό,τι άλλο δεν σερβίρεται ποτέ.
// Χρήση: npm run serve   (προαιρετικά PORT=8081 npm run serve)

import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 8080;
const ALLOWED = [/^\/index\.html$/, /^\/manifest\.json$/, /^\/catalogs\/[\w.-]+\.json$/,/^\/css\/[\w.-]+\.css$/, /^\/js\/[\w.-]+\.js$/, /^\/icons\/[\w.-]+\.(png|svg)$/];
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const server = http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    res.writeHead(400).end();
    return;
  }
  if (pathname === '/') pathname = '/index.html';
  if (req.method !== 'GET' || !ALLOWED.some((re) => re.test(pathname))) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404');
    return;
  }
  const file = path.join(ROOT, pathname);
  if (!file.startsWith(ROOT + path.sep)) {
    res.writeHead(404).end();
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('404');
      return;
    }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    res.end(data);
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Songbook: http://localhost:${PORT}`);
  for (const addrs of Object.values(os.networkInterfaces())) {
    for (const a of addrs || []) {
      if (a.family === 'IPv4' && !a.internal) console.log(`  από το κινητό (ίδιο Wi-Fi): http://${a.address}:${PORT}`);
    }
  }
});
