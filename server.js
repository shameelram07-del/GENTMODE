import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { timingSafeEqual, createHash } from 'node:crypto';
import { scanWardrobe, ScanError } from './scan.js';

const PUBLIC = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2', '.txt': 'text/plain',
};
const MAX_BODY = 30 * 1024 * 1024;
const MAX_IMAGES = 20;
const HEADERS = {
  'Content-Security-Policy': "default-src 'self'; img-src 'self' data: blob:; media-src 'self' blob:; style-src 'self' 'unsafe-inline'; connect-src 'self' https://api.open-meteo.com https://geocoding-api.open-meteo.com; object-src 'none'; base-uri 'none'; frame-ancestors 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};

const digest = (s) => createHash('sha256').update(String(s)).digest();
const json = (res, status, body) => {
  res.writeHead(status, { ...HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(body));
};

// Percent-encoded by the app, because header values can't carry every character.
const passcodeFrom = (req) => decodeURIComponent(req.headers['x-passcode'] ?? '');

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const c of req) {
    size += c.length;
    if (size > MAX_BODY) throw Object.assign(new Error('Too large'), { status: 413 });
    chunks.push(c);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8'));
}

const validImage = (i) => typeof i?.data === 'string' && /^[A-Za-z0-9+/]+=*$/.test(i.data)
  && Number.isInteger(i.width) && Number.isInteger(i.height);

export function createServer({ scan = scanWardrobe, passcode = process.env.GENTMODE_PASSCODE } = {}) {
  let scanning = false;
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname === '/api/scan') {
        if (req.method !== 'POST') return json(res, 405, { error: 'Use POST.' });
        // A JSON content type can't be sent cross-site without a preflight, which this server never grants.
        if (!req.headers['content-type']?.startsWith('application/json')) return json(res, 415, { error: 'Send JSON.' });
        if (passcode && !timingSafeEqual(digest(passcodeFrom(req)), digest(passcode)))
          return json(res, 401, { error: 'That passcode isn’t right.', needsPasscode: true });
        if (scanning) return json(res, 429, { error: 'A scan is already running. Wait for it to finish.' });
        scanning = true;
        try {
          const { images } = await readBody(req);
          if (!Array.isArray(images) || !images.length || images.length > MAX_IMAGES || !images.every(validImage))
            return json(res, 400, { error: `Send between 1 and ${MAX_IMAGES} JPEG images.` });
          // Scans take a while. Leading spaces are valid JSON and stop proxies from timing out.
          res.writeHead(200, { ...HEADERS, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
          res.write(' ');
          const beat = setInterval(() => res.write(' '), 10000);
          try {
            res.end(JSON.stringify({ items: await scan(images) }));
          } catch (e) {
            if (!(e instanceof ScanError)) console.error(e);
            res.end(JSON.stringify({ error: e instanceof ScanError ? e.message : 'The scan failed on the server. Try again.' }));
          } finally { clearInterval(beat); }
        } finally { scanning = false; }
        return;
      }
      if (req.method !== 'GET' && req.method !== 'HEAD') return json(res, 405, { error: 'Not allowed.' });
      const file = path.join(PUBLIC, path.normalize(decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname)));
      if (!file.startsWith(PUBLIC + path.sep)) return json(res, 404, { error: 'Not found.' });
      const data = await readFile(file);
      res.writeHead(200, { ...HEADERS, 'Content-Type': MIME[path.extname(file)] ?? 'application/octet-stream', 'Cache-Control': 'no-cache' });
      res.end(req.method === 'HEAD' ? undefined : data);
    } catch (e) {
      if (res.headersSent) return res.end();
      if (e.status) return json(res, e.status, { error: 'That upload is too large.' });
      if (e instanceof SyntaxError || e instanceof URIError) return json(res, 400, { error: 'Bad request.' });
      if (['ENOENT', 'EISDIR', 'ENOTDIR'].includes(e.code)) return json(res, 404, { error: 'Not found.' });
      console.error(e);
      json(res, 500, { error: 'Server error.' });
    }
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const host = process.env.HOST || '127.0.0.1', port = Number(process.env.PORT) || 3000;
  if (!['127.0.0.1', 'localhost', '::1'].includes(host) && !process.env.GENTMODE_PASSCODE) {
    console.error('Set GENTMODE_PASSCODE before listening on a public address. Without it, anyone could run scans on your API account.');
    process.exit(1);
  }
  createServer().listen(port, host, () => console.log(`GENTMODE is running at http://${host}:${port}`));
}
