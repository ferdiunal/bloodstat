import assert from 'node:assert/strict';
import { mkdtemp, mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import http from 'node:http';
import net from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import { fileFor, isPage, makeServer, movedTo, readSource } from '../serve.mjs';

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
  panel = makeServer({ dir, target, source: 'https://example.com/{version}/{file}#L{line}' });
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
  for (const page of ['/', '/people', '/person?id=a%2Fb.js', '/survey?id=0192-x&edit=1', '/sql?q=a.js', '/heatmaps?page=x', '/replay?id=s', '/login?key=k', '/setup', '/feature-flags', '/tenants/manage?id=7', '/panels', '/events']) {
    const r = await fetch(at + page);
    assert.equal(await r.text(), '<p>panel</p>', page);
    assert.equal(r.headers.get('cache-control'), 'no-cache');
    // Nothing that a visitor sent can run.
    assert.match(r.headers.get('content-security-policy'), /script-src 'self';/);
  }
  const file = await fetch(`${at}/_expo/app-1.js`);
  assert.match(file.headers.get('content-type'), /javascript/);
  assert.match(file.headers.get('cache-control'), /immutable/);
  assert.equal((await fetch(`${at}/_expo/app-2.js`)).status, 404);
});

test('links from when the panel was below /panel', async () => {
  for (const [old, now] of [
    ['/panel', '/'], ['/panel/', '/'], ['/panel/sql?q=SELECT%201?', '/sql?q=SELECT%201?'], ['/panel/flags', '/feature-flags'], ['/panel/flags/12', '/flag?id=12'],
    ['/panel/surveys/0192-x', '/survey?id=0192-x'], ['/panel/cohorts/3', '/cohort?id=3'], ['/panel/errors/0192', '/error?id=0192'], ['/panel/events?range=7d', '/events?range=7d'],
    // These would lead to another website.
    ['/panel//evil.example', '/evil.example'], ['/panel/\\evil.example', '/evil.example'], ['/panel///\\/evil.example/x', '/evil.example/x'], ['/panel/constructor/x', '/constructor/x'],
  ]) {
    assert.equal(movedTo(old), now);
    const answer = await raw(old);
    assert.match(answer, /^HTTP\/1.1 301/);
    assert.equal(/\r\nlocation: (.*)\r\n/i.exec(answer)[1], now);
  }
});

test('no way out of the folder', async () => {
  for (const way of ['/../secret.txt', '/..%2fsecret.txt', '/%2e%2e/secret.txt', '/_expo/..%2f..%2fsecret.txt', '/%00', '/%zz']) {
    assert.doesNotMatch(await raw(way), /secret$/, way);
  }
  assert.equal(fileFor('/a/dist', '/..%2fdist-old/x'), null);
  assert.equal(fileFor('/a/dist', '/x/y.js'), '/a/dist/x/y.js');
});

test('an address that makes no sense does no harm', async () => {
  assert.match(await raw('//'), /^HTTP\/1.1 (200|400)/);
  assert.match(await raw('http://[/people'), /^HTTP\/1.1 (200|400)/);
  assert.equal((await fetch(`${at}/`)).status, 200);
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
  // At the address of a page, whatever isn't about looking at it is for Bloodstat.
  for (const method of ['POST', 'PUT', 'OPTIONS', 'DELETE']) assert.deepEqual(await (await fetch(`${at}/setup`, { method })).json(), { ok: true }, method);
});

test('every address that a library sends to goes to Bloodstat', async () => {
  const front = await readFile(new URL('../../src/front.blood', import.meta.url), 'utf8');
  const routes = /fn sdk_route\(.*?\n\}\n/s.exec(front)[0];
  const paths = [...routes.matchAll(/(?<!ends_with\()"(\/[^"]+)"/g)].map((x) => x[1]);
  assert.ok(paths.length > 25, 'the list is there');
  for (const path of [...paths, '/array/phc_x/config.js', '/static/recorder.js', '/api/projects/1/query/', '/mcp', '/_/x/shop.html', '/health', '/logout', '/icon.svg', '/replay/file', '/heatmaps/places', '/flags/definitions', '/v1/open']) {
    assert.equal(isPage('GET', path), false, path);
  }
  for (const page of await readdir(new URL('../app', import.meta.url))) if (/^[a-z-]+\.tsx$/.test(page)) assert.equal(isPage('GET', `/${page.slice(0, -4)}`), true, page);
});

test('where the code is, is only said to somebody who has signed in', async () => {
  seen.length = 0;
  const stranger = await fetch(`${at}/panel-settings.json`);
  assert.equal(stranger.status, 401);
  assert.doesNotMatch(await stranger.text(), /example/);
  assert.equal(seen.length, 0);
  const known = await fetch(`${at}/panel-settings.json`, { headers: { cookie: 'bloodstat=1' } });
  assert.deepEqual(await known.json(), { source_url: 'https://example.com/{version}/{file}#L{line}' });
  assert.equal(known.headers.get('cache-control'), 'no-store');
  assert.deepEqual([seen[0].method, seen[0].url, seen[0].headers.cookie], ['GET', '/api/projects/1/', 'bloodstat=1']);
  const refusing = http.createServer((_, res) => res.writeHead(401).end());
  const other = makeServer({ dir: '/nowhere', target: new URL(`http://127.0.0.1:${await listen(refusing)}`), source: 'https://example.com/{file}' });
  const there = `http://127.0.0.1:${await listen(other)}`;
  assert.equal((await fetch(`${there}/panel-settings.json`, { headers: { cookie: 'bloodstat=old' } })).status, 401);
  other.close(); refusing.close();
});

test('an address of the code that can not work is refused at once', () => {
  assert.equal(readSource(undefined), null);
  assert.equal(readSource(''), null);
  assert.equal(readSource('https://example.com/a/{file}'), 'https://example.com/a/{file}');
  for (const wrong of ['http://example.com/{file}', 'javascript:{file}', 'https://example.com/a', 'https://{file}/x', 'example.com/{file}']) assert.throws(() => readSource(wrong), /SOURCE_URL/, wrong);
});

test('it says when Bloodstat is away', async () => {
  const lonely = makeServer({ dir: '/nowhere', target: new URL('http://127.0.0.1:1') });
  const there = `http://127.0.0.1:${await listen(lonely)}`;
  const r = await fetch(`${there}/api/projects/1/`);
  assert.equal(r.status, 502);
  assert.match((await r.json()).detail, /doesn't answer/);
  assert.equal((await fetch(`${there}/people`)).status, 503);
  lonely.close();
});
