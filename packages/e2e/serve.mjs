// Servidor estático para os testes: arquivo, .html, /index.html ou o index da raiz (SPA).
import { createServer } from 'node:http';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';

const [dir, port] = process.argv.slice(2);
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.wav': 'audio/wav',
  '.webmanifest': 'application/manifest+json',
};
const file = (p) => existsSync(p) && statSync(p).isFile();

createServer((req, res) => {
  const path = normalize(decodeURIComponent((req.url ?? '/').split('?')[0])).replace(
    /^(\.\.[/\\])+/,
    '',
  );
  const base = join(dir, path);
  const hit =
    [base, `${base}.html`, join(base, 'index.html'), `${base.replace(/\/$/, '')}.html`].find(
      file,
    ) ?? join(dir, 'index.html');
  res.setHeader('content-type', TYPES[extname(hit)] ?? 'application/octet-stream');
  res.end(readFileSync(hit));
}).listen(Number(port));
