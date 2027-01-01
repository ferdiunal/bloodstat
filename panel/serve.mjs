// Serves the finished panel, and passes on to Bloodstat what SDKs, programs and the panel itself ask. The pages have the
// same addresses as Bloodstat's own ones, and take their place. Because both are at one address, they share the cookie
// of the login, and no key has to be kept in the browser.
//
//   node serve.mjs                         http://localhost:8080, for the Bloodstat on port 7777
//   BLOODSTAT_URL=http://10.0.0.5:7777     another Bloodstat
//   PORT=9000                              another port
//   HOST=0.0.0.0                           accept connections from outside, not only from this computer
//
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import http from 'node:http';
import https from 'node:https';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

/** What Bloodstat answers itself: everything that isn't a page. */
const BLOODSTAT = /^\/(?:(?:api|v1|flags|decide|e|i|s|batch|capture|track|engage|array|static|_|mcp|health|logout)(?:\/|$)|icon\.svg$|replay\/file$|heatmaps\/places$)/;

/** Whether the panel answers. Everything that changes something goes to Bloodstat, also at the address of a page. */
export const isPage = (method, pathname) => (method === 'GET' || method === 'HEAD') && !BLOODSTAT.test(pathname);

// The panel was under /panel before, with names of its own for some pages.
const MOVED = { flags: 'flag', cohorts: 'cohort', experiments: 'experiment', surveys: 'survey', errors: 'error' };

/** Where a page is now that had its address below /panel. */
export function movedTo(url) {
  const [pathname, query] = url.split(/\?(.*)/s, 2);
  // Two of them, or one the other way round, would lead to another website.
  const rest = pathname.slice('/panel'.length).replace(/^[\\/]+/, '');
  const [list, id] = rest.split('/');
  if (id && Object.hasOwn(MOVED, list)) return `/${MOVED[list]}?id=${id}`;
  return `/${list === 'flags' ? 'feature-flags' : list === 'people' ? 'people' : rest}${query ? `?${query}` : ''}`;
}

// The pages show what visitors typed, and recordings of whole websites. Even if some of it got through as code, it
// couldn't run. These are the same rules as on Bloodstat's own pages.
const RULES = [
  "default-src 'none'", "script-src 'self'", "style-src 'self' 'unsafe-inline'", 'img-src * data: blob:', 'media-src * data: blob:', "font-src 'self' data: https:",
  "connect-src 'self'", "manifest-src 'self'", "frame-src 'self' about: blob:", "form-action 'self'", "base-uri 'none'", "frame-ancestors 'self'",
].join('; ');

const KINDS = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.map': 'application/json',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.svg': 'image/svg+xml',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
};

// These are about one connection, and not about the request.
const HOP = ['connection', 'keep-alive', 'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade'];

/** Hands a request on to Bloodstat, and its answer back. */
export function pass(req, res, target) {
  const headers = { ...req.headers };
  for (const name of HOP) delete headers[name];
  // A body without a length comes in chunks, and has to go on like that.
  if (req.headers['transfer-encoding']) headers['transfer-encoding'] = 'chunked';
  // Bloodstat makes links with the address that the browser knows, so `host` stays as it came.
  headers['x-forwarded-proto'] ??= req.socket.encrypted ? 'https' : 'http';
  const to = (target.protocol === 'https:' ? https : http).request(
    { protocol: target.protocol, hostname: target.hostname, port: target.port, servername: target.hostname, method: req.method, path: req.url, headers },
    (from) => {
      const back = { ...from.headers };
      for (const name of HOP) delete back[name];
      res.writeHead(from.statusCode, back);
      from.pipe(res);
      from.on('error', () => res.destroy());
    },
  );
  to.on('error', () => {
    if (res.headersSent) return res.destroy();
    res.writeHead(502, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ type: 'server_error', code: 'unreachable', detail: `Bloodstat doesn't answer at ${target.origin}.` }));
  });
  res.on('close', () => to.destroy());
  req.pipe(to);
}

/** The file for an address, or null if the address leads out of the folder. */
export function fileFor(dir, pathname) {
  let name;
  try {
    name = decodeURIComponent(pathname);
  } catch {
    return null;
  }
  if (name.includes('\0')) return null;
  const file = path.join(dir, name);
  return file === dir || file.startsWith(dir + path.sep) ? file : null;
}

async function serveFile(req, res, dir, pathname) {
  let file = fileFor(dir, pathname);
  let info = file && (await stat(file).catch(() => null));
  if (!info?.isFile()) {
    // A page of the panel, which the panel itself finds. Something like app.js that isn't there is a mistake.
    if (!file || /\.(js|css|map|png|ico|ttf|json)$/.test(pathname)) return res.writeHead(404).end();
    file = path.join(dir, 'index.html');
    info = await stat(file).catch(() => null);
    if (!info) {
      res.writeHead(503, { 'content-type': 'text/plain; charset=utf-8' });
      return res.end('The panel has not been built yet. Run: npm run build\n');
    }
  }
  // Expo puts a hash in the names of what it makes, so those never change.
  const forever = /^\/(_expo|assets)\//.test(pathname);
  res.writeHead(200, {
    'content-type': KINDS[path.extname(file)] ?? 'application/octet-stream',
    'content-length': info.size,
    'cache-control': forever ? 'public, max-age=31536000, immutable' : 'no-cache',
    'x-content-type-options': 'nosniff',
    'referrer-policy': 'no-referrer',
    'content-security-policy': RULES,
  });
  if (req.method === 'HEAD') return res.end();
  createReadStream(file).on('error', () => res.destroy()).pipe(res);
}

export function makeServer({ dir, target }) {
  return http.createServer((req, res) => {
    // Not `new URL`, which throws for addresses such as `//`.
    const pathname = req.url.split(/[?#]/, 1)[0];
    if (!isPage(req.method, pathname)) return pass(req, res, target);
    if (/^\/panel(\/|$)/.test(pathname)) return res.writeHead(301, { location: movedTo(req.url), 'cache-control': 'no-cache' }).end();
    void serveFile(req, res, dir, pathname);
  });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const target = new URL(process.env.BLOODSTAT_URL ?? 'http://localhost:7777');
  const port = Number(process.env.PORT ?? 8080);
  const host = process.env.HOST ?? '127.0.0.1';
  const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
  const server = makeServer({ dir, target }).listen(port, host, () => {
    console.log(`\n  The panel is at http://localhost:${port}\n  Bloodstat is at ${target.origin}\n`);
  });
  // In a container nobody else ends it, and Docker would wait for ten seconds. What is under way may finish.
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.once(signal, () => {
      server.close(() => process.exit(0));
      server.closeIdleConnections();
      setTimeout(() => process.exit(0), 3000).unref();
    });
  }
}
