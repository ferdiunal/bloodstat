import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileFor, makeServer } from '../serve.mjs';

let bloodstat; let panel; let at; let port; const seen = [];
const listen = (s) => new Promise((done) => s.listen(0, '127.0.0.1', () => done(s.address().port)));

before(async () => {
  const root = await mkdtemp(path.join(tmpdir(), 'panel-'));
  const dir = path.join(root, 'dist');
  await mkdir(path.join(dir, '_expo'), { recursive: true });
  await writeFile(path.join(root, 'secret.txt'), 'secret');
  await writeFile(path.join(dir, 'index.html'), '<p>panel</p>');
  await writeFile(path.join(dir, '_expo', 'app-1.js'), 'x');
  bloodstat = http.createServer(async (req, res) => {
    let body = '';
    for await (const part of req) body += part;
    seen.push({ method: req.method, url: req.url, headers: req.headers, body });
    res.writeHead(req.url.startsWith('/login') ? 303 : 200, { 'set-cookie': ['a=1; HttpOnly', 'b=2'], location: '/x', 'content-type': 'application/json' });
    res.end('{"ok":true}');
  });
  const target = new URL(`http://127.0.0.1:${await listen(bloodstat)}`);
  panel = makeServer({ dir, target });
  port = await listen(panel);
  at = `http://127.0.0.1:${port}`;
});
after(() => { panel.close(); bloodstat.close(); });

/** Sends a request as it is. `fetch` would tidy up the address first. */
const raw = (line) => new Promise((done, fail) => {
  const s = net.connect(port, '127.0.0.1', () => s.write(`GET ${line} HTTP/1.1\r\nHost: x\r\nConnection: close\r\n\r\n`));
  let text = '';
  s.on('data', (d) => { text += d; }).on('end', () => done(text)).on('error', fail);
});

test('pages and files of the panel', async () => {
  for (const page of ['/panel', '/panel/', '/panel/people/7', '/panel/sql?q=a.js']) {
    const r = await fetch(at + page);
    assert.equal(await r.text(), '<p>panel</p>', page);
    assert.equal(r.headers.get('cache-control'), 'no-cache');
  }
  const file = await fetch(`${at}/panel/_expo/app-1.js`);
  assert.match(file.headers.get('content-type'), /javascript/);
  assert.match(file.headers.get('cache-control'), /immutable/);
  assert.equal((await fetch(`${at}/panel/_expo/app-2.js`)).status, 404);
  assert.equal((await fetch(`${at}/panel`, { method: 'POST' })).status, 405);
});

test('no way out of the folder', async () => {
  for (const way of ['/panel/../secret.txt', '/panel/..%2fsecret.txt', '/panel/%2e%2e/secret.txt', '/panel/_expo/..%2f..%2fsecret.txt', '/panel/%00', '/panel/%zz']) {
    assert.doesNotMatch(await raw(way), /secret$/, way);
  }
  assert.equal(fileFor('/a/dist', '/panel/..%2fdist-old/x'), null);
  assert.equal(fileFor('/a/dist', '/panel/x/y.js'), '/a/dist/x/y.js');
});

test('an address that makes no sense does no harm', async () => {
  assert.match(await raw('//'), /^HTTP\/1.1 (200|400)/);
  assert.match(await raw('http://[/panel'), /^HTTP\/1.1 (200|400)/);
  assert.equal((await fetch(`${at}/panel`)).status, 200);
});

test('everything else goes to Bloodstat and back', async () => {
  seen.length = 0;
  const r = await fetch(`${at}/login?next=/x`, { method: 'POST', body: 'key=1', redirect: 'manual', headers: { cookie: 'bloodstat=1', authorization: 'Bearer k' } });
  assert.equal(r.status, 303);
  assert.equal(r.headers.get('location'), '/x');
  assert.deepEqual(r.headers.getSetCookie(), ['a=1; HttpOnly', 'b=2']);
  const [got] = seen;
  assert.deepEqual([got.method, got.url, got.body, got.headers.cookie, got.headers.authorization], ['POST', '/login?next=/x', 'key=1', 'bloodstat=1', 'Bearer k']);
  assert.equal(got.headers.host, `127.0.0.1:${port}`);
  // Something that only begins with the same letters isn't the panel.
  assert.deepEqual(await (await fetch(`${at}/panels`)).json(), { ok: true });
});

test('it says when Bloodstat is away', async () => {
  const lonely = makeServer({ dir: '/nowhere', target: new URL('http://127.0.0.1:1') });
  const there = `http://127.0.0.1:${await listen(lonely)}`;
  const r = await fetch(`${there}/api/projects/1/`);
  assert.equal(r.status, 502);
  assert.match((await r.json()).detail, /doesn't answer/);
  assert.equal((await fetch(`${there}/panel`)).status, 503);
  lonely.close();
});
