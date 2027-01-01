// Runs the whole thing with the real Bloodstat, because what counts is that nobody sees the data of somebody else:
//
//   BLOODSTAT_PROGRAM=/path/to/bloodstat node --test tenants/test/*.test.mjs
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync, renameSync } from 'node:fs';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { after, before, describe, test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { Fleet, folderOf } from '../fleet.mjs';
import { makeServer, textOf, tokenIn } from '../server.mjs';

const PROGRAM = process.env.BLOODSTAT_PROGRAM ?? 'bloodstat';
const MISSING = spawnSync(PROGRAM, ['--version']).status === 0 ? false : 'Bloodstat is not here. Say where it is in BLOODSTAT_PROGRAM.';
const SECRET = 'a-secret-that-is-only-for-this-test';
const MAKER = 'a-secret-that-can-only-make-tenants';
const MAIN_KEY = 'key_of_the_main_one';
const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });

test('folder names', () => {
  assert.equal(folderOf('42'), '42');
  assert.equal(folderOf('9b2f-a_c'), '9b2f-a_c');
  assert.notEqual(folderOf('Ab').toLowerCase(), folderOf('ab').toLowerCase());
  assert.equal(folderOf('..'), '=2e=2e');
  assert.equal(folderOf('=2e'), '=3d2e');
});

test('the token in what SDKs send', async () => {
  assert.equal(tokenIn({ api_key: 'phc_a', batch: [{ properties: { token: 'phc_b' } }] }), 'phc_a');
  assert.equal(tokenIn([{ event: 'x', properties: { token: 'phc_a' } }]), 'phc_a');
  assert.equal(tokenIn({ batch: [{ event: 'x' }, { properties: { $token: 'phc_a' } }] }), 'phc_a');
  // Deeper down, it is something that an app wanted to know.
  assert.equal(tokenIn({ event: 'x', properties: { basket: { token: 'phc_a' } } }), undefined);
  assert.equal(tokenIn({ token: 5 }), undefined);
  for (const nothing of [null, 5, 'phc_a', []]) assert.equal(tokenIn(nothing), undefined);
  const json = '{"token":"phc_a+?"}';
  assert.equal(await textOf(Buffer.from(json)), json);
  assert.equal(await textOf(gzipSync(json)), json);
  assert.equal(await textOf(Buffer.from(`data=${encodeURIComponent(Buffer.from(json).toString('base64'))}`)), json);
  assert.equal(await textOf(Buffer.from(`data=${gzipSync(json).toString('base64')}&x=1`)), json);
});

test('a server needs a good secret', () => {
  assert.throws(() => makeServer({ fleet: {}, secret: '' }), /TENANTS_KEY/);
  assert.throws(() => makeServer({ fleet: {}, secret: 'short' }), /TENANTS_KEY/);
  assert.throws(() => makeServer({ fleet: {}, secret: SECRET, maker: 'short' }), /TENANTS_MAKE_KEY/);
  assert.throws(() => makeServer({ fleet: {}, secret: SECRET, maker: SECRET }), /TENANTS_MAKE_KEY/);
});

describe('with the real Bloodstat', { skip: MISSING }, () => {
  let dir, fleet, server, home;
  const log = [];

  const open = async (more = {}, only = false) => {
    fleet = new Fleet({ dir, program: PROGRAM, env: { ...process.env, BLOODSTAT_KEY: MAIN_KEY, TZ: 'UTC' }, log: (line) => log.push(line), ...more });
    await fleet.open();
    server = makeServer({ fleet, secret: SECRET, maker: MAKER, ...(only && { maker: undefined }) });
    await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
    home = `http://127.0.0.1:${server.address().port}`;
  };
  const close = async () => {
    server.closeAllConnections();
    await new Promise((resolve) => { server.close(resolve); });
    await fleet.close();
  };
  before(async () => {
    dir = await mkdtemp(path.join(tmpdir(), 'tenants-'));
    await open();
  });
  after(async () => {
    await close();
    await rm(dir, { recursive: true, force: true });
  });

  const call = async (method, where, { key, json, body, headers = {} } = {}) => {
    const r = await fetch(home + where, {
      method, redirect: 'manual', body: json === undefined ? body : JSON.stringify(json),
      headers: { ...(key ? { authorization: `Bearer ${key}` } : {}), ...(json === undefined ? {} : { 'content-type': 'application/json' }), ...headers },
    });
    const text = await r.text();
    let value = null;
    try { value = JSON.parse(text); } catch { /* A page. */ }
    return { status: r.status, text, json: value, headers: r.headers };
  };
  const admin = (method, where = '', json = undefined) => call(method, `/v1/tenants${where}`, { key: SECRET, json });
  const make = async (id, name) => {
    const { json } = await admin('POST', '', { id, name });
    return { ...json, key: (await admin('GET', `/${encodeURIComponent(id)}/key`)).json.key };
  };
  const capture = (token, event, more = {}) => call('POST', '/i/v0/e/', { json: { api_key: token, event, distinct_id: 'ada', properties: {} }, ...more });
  const events = async (key) => {
    const r = await call('POST', '/api/projects/1/query/', { key, json: { query: { kind: 'HogQLQuery', query: 'SELECT event FROM events ORDER BY event' } } });
    assert.equal(r.status, 200, r.text);
    return r.json.results.map(([name]) => name);
  };

  test('making a tenant gives its token, and asking again gives the same', async () => {
    const first = await admin('POST', '', { id: '42', name: 'Ayşe’nin Butiği' });
    assert.equal(first.status, 201);
    assert.deepEqual(Object.keys(first.json), ['id', 'name', 'api_token', 'created_at', 'updated_at']);
    assert.equal(first.json.id, '42');
    assert.equal(first.json.name, 'Ayşe’nin Butiği');
    assert.match(first.json.api_token, /^phc_[a-z0-9]{40}$/);
    const again = await admin('POST', '', { id: 42, name: 'Ayşe’nin Butiği' });
    assert.equal(again.status, 200);
    assert.deepEqual(again.json, first.json);
    assert.deepEqual((await admin('GET', '/42')).json, first.json);
    // Another name is the newer one.
    const renamed = await admin('POST', '', { id: '42', name: 'Ayşe' });
    assert.equal(renamed.json.name, 'Ayşe');
    assert.equal(renamed.json.api_token, first.json.api_token);
    assert.ok(renamed.json.updated_at > first.json.updated_at);
    assert.equal((await admin('PATCH', '/42', { name: 'Ayşe Butik' })).json.name, 'Ayşe Butik');
  });

  test('many at once, and the same one many times at once', async () => {
    const same = await Promise.all(Array.from({ length: 12 }, () => admin('POST', '', { id: 'same', name: 'Same' })));
    assert.equal(same.filter((r) => r.status === 201).length, 1);
    assert.equal(new Set(same.map((r) => r.json.api_token)).size, 1);
    const others = await Promise.all(Array.from({ length: 12 }, (_, i) => admin('POST', '', { id: `many:${i}`, name: `Shop ${i}` })));
    assert.equal(new Set(others.map((r) => r.json.api_token)).size, 12);
    assert.ok(others.every((r) => r.status === 201));
    const list = (await admin('GET')).json;
    assert.equal(list.count, list.results.length);
    assert.ok(others.every((r) => list.results.some((t) => t.id === r.json.id && t.api_token === r.json.api_token)));
  });

  test('only with the secret', async () => {
    const tenant = await make('guard', 'Guard');
    for (const key of [undefined, 'wrong', tenant.key, tenant.api_token, MAIN_KEY]) {
      for (const [method, where, json] of [['GET', ''], ['POST', '', { id: 'x', name: 'X' }], ['GET', '/guard/key'], ['DELETE', '/guard']]) {
        assert.equal((await call(method, `/v1/tenants${where}`, { key, json })).status, 401);
      }
    }
    assert.equal(fleet.get('x'), undefined);
    // And the secret opens nobody's data.
    assert.equal((await call('GET', '/api/projects/1/', { key: SECRET })).status, 401);
  });

  test('a key that can only make tenants', async () => {
    const maker = (method, where = '', json = undefined, headers = {}) => call(method, `/v1/tenants${where}`, { key: MAKER, json, headers });
    const made = await maker('POST', '', { id: 'by:maker', name: 'Made' });
    assert.equal(made.status, 201);
    assert.deepEqual(Object.keys(made.json), ['id', 'name', 'api_token', 'created_at', 'updated_at']);
    assert.deepEqual((await admin('GET', '/by:maker')).json, made.json);
    const again = await maker('POST', '', { id: 'by:maker', name: 'Made again' });
    assert.equal(again.status, 200);
    assert.equal(again.json.api_token, made.json.api_token);
    assert.equal(again.json.name, 'Made again');
    assert.equal((await maker('POST', '', { id: 'by:maker', name: 'No' }, { 'if-none-match': '*' })).status, 412);
    assert.equal((await maker('POST', '', { id: '', name: 'No' })).status, 400);
    for (const [method, where, json] of [['GET', ''], ['GET', '/by:maker'], ['GET', '/by:maker/key'], ['GET', '/nobody'], ['PATCH', '/by:maker', { name: 'No' }],
      ['DELETE', '/by:maker'], ['DELETE', '/by:maker?erase=true'], ['POST', '/by:maker', { id: 'x', name: 'x' }], ['PUT', '', { id: 'x', name: 'x' }]]) {
      const r = await maker(method, where, json);
      assert.equal(r.status, 403, `${method} ${where}`);
      assert.equal(r.json.code, 'permission_denied');
    }
    // It opens nobody's Bloodstat: not as the admin, not as a key, and not at the login.
    assert.equal((await call('POST', '/v1/open', { key: MAKER, json: { id: 'by:maker' } })).status, 401);
    assert.equal((await call('GET', '/api/projects/1/', { key: MAKER })).status, 401);
    const login = await call('POST', '/login?next=/panel', { body: new URLSearchParams({ key: MAKER }) });
    assert.equal(login.headers.getSetCookie().length, 0);
    assert.equal((await admin('GET', '/by:maker')).json.name, 'Made again');
    // Without one, nobody has it.
    await close();
    await open({}, true);
    assert.equal((await maker('POST', '', { id: 'x', name: 'x' })).status, 401);
    assert.equal((await call('POST', '/v1/tenants', { json: { id: 'x', name: 'x' } })).status, 401);
    await close();
    await open();
  });

  test('what is wrong with a request', async () => {
    for (const id of ['', ' ', 'a b', 'a/b', '../x', 'ğ', 'x'.repeat(65), 1.5, null, {}, undefined]) {
      const r = await admin('POST', '', { id, name: 'X' });
      assert.equal(r.status, 400, String(id));
      assert.equal(r.json.attr, 'id');
    }
    for (const name of ['', '  ', 'a\nb', 'x'.repeat(201), 5, null, undefined]) assert.equal((await admin('POST', '', { id: 'wrong', name })).json.attr, 'name');
    for (const body of ['', '[]', 'nope', '5']) assert.equal((await call('POST', '/v1/tenants', { key: SECRET, body })).json.code, 'invalid_json');
    assert.equal((await admin('GET', '/nobody')).status, 404);
    assert.equal((await admin('GET', '/%E0%A4%A')).status, 404);
    assert.equal((await admin('PATCH', '/nobody', { name: 'X' })).status, 404);
    assert.equal((await admin('DELETE', '/nobody')).status, 404);
    assert.equal((await admin('PUT', '/42', {})).status, 405);
    assert.equal((await admin('POST', '', { id: '..', name: 'Dots' })).status, 201);
    assert.ok(existsSync(path.join(dir, 'tenants', '=2e=2e', 'tenant.json')));
  });

  test('events reach their own tenant, however an SDK sends them', async () => {
    const [a, b] = [await make('send-a', 'A'), await make('send-b', 'B')];
    const event = (name, token) => ({ event: name, distinct_id: 'ada', properties: { token } });
    const base64 = (value) => encodeURIComponent(Buffer.from(JSON.stringify(value)).toString('base64'));
    const ways = [
      capture(a.api_token, 'plain'),
      call('POST', '/batch/', { json: { api_key: a.api_token, batch: [{ event: 'batch', distinct_id: 'ada' }] } }),
      call('POST', '/e/?compression=gzip-js', { body: gzipSync(JSON.stringify([event('zipped', a.api_token)])) }),
      call('POST', '/e/', { body: `data=${base64(event('form', a.api_token))}`, headers: { 'content-type': 'application/x-www-form-urlencoded' } }),
      call('GET', `/e/?data=${base64(event('address', a.api_token))}`),
      call('POST', '/i/v1/analytics/events', { key: a.api_token, json: { batch: [{ event: 'v1', uuid: '01a2c93b-9888-731f-8b27-3bb52b454142', distinct_id: 'ada', timestamp: new Date().toISOString(), properties: {} }] } }),
      capture(b.api_token, 'of b'),
    ];
    for (const r of await Promise.all(ways)) assert.equal(r.status, 200, r.text);
    assert.deepEqual(await events(a.key), ['address', 'batch', 'form', 'plain', 'v1', 'zipped']);
    assert.deepEqual(await events(b.key), ['of b']);
    assert.equal((await capture('phc_nobody', 'x')).status, 401);
    // Two tokens in one request are nobody's.
    assert.equal((await call('POST', '/batch/', { json: { batch: [event('x', a.api_token), event('y', b.api_token)] } })).status, 401);
    assert.deepEqual(await events(MAIN_KEY), []);
  });

  test('flags, surveys and settings of the SDK are those of the tenant', async () => {
    const [a, b] = [await make('flag-a', 'A'), await make('flag-b', 'B')];
    const flag = { key: 'new-shop', name: '', active: true, filters: { groups: [{ properties: [], rollout_percentage: 100 }] } };
    assert.equal((await call('POST', '/api/projects/1/feature_flags/', { key: a.key, json: flag })).status, 201);
    const ask = async (t) => (await call('POST', '/flags/?v=2', { json: { token: t.api_token, distinct_id: 'ada' } })).json.flags;
    assert.equal((await ask(a))['new-shop'].enabled, true);
    assert.deepEqual(await ask(b), {});
    assert.match((await call('GET', `/array/${b.api_token}/config.js`)).text, new RegExp(b.api_token));
    assert.equal((await call('GET', '/array/phc_nobody/config.js')).status, 404);
    assert.equal((await call('GET', `/api/surveys/?token=${b.api_token}`)).status, 200);
    assert.equal((await call('GET', '/static/recorder.js')).status, 200);
  });

  test('a key opens one tenant, also as a cookie', async () => {
    const [a, b] = [await make('key-a', 'Ayşe'), await make('key:B', 'B')];
    await Promise.all([capture(a.api_token, 'a'), capture(b.api_token, 'b')]);
    for (const [where, pick] of [['/api/projects/1/', (x) => x], ['/api/projects/', (x) => x.results[0]], ['/api/users/@me/', (x) => x.team]]) {
      const project = pick((await call('GET', where, { key: a.key })).json);
      assert.equal(project.name, 'Ayşe');
      assert.equal(project.tenant_id, 'key-a');
      assert.equal(project.api_token, a.api_token);
    }
    assert.equal((await call('GET', '/api/projects/1/', { key: `phx_${b.key}` })).json.tenant_id, 'key:B');
    assert.equal((await call('GET', `/api/projects/1/?personal_api_key=${b.key}`)).json.tenant_id, 'key:B');
    const login = async (key) => {
      const r = await call('POST', '/login?next=/api/projects/1/', { body: `key=${key}`, headers: { 'content-type': 'application/x-www-form-urlencoded', 'x-forwarded-proto': 'https' } });
      return { status: r.status, set: r.headers.getSetCookie(), cookie: r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ') };
    };
    const [inA, inB, inMain] = [await login(a.key), await login(b.key), await login(MAIN_KEY)];
    assert.equal(inB.status, 303);
    assert.equal(inB.set.length, 2);
    for (const c of inB.set) assert.match(c, /; Path=\/; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure$/);
    const seen = async (c) => (await call('GET', '/api/projects/1/', { headers: { cookie: c } })).json;
    assert.equal((await seen(inA.cookie)).tenant_id, 'key-a');
    assert.equal((await seen(inB.cookie)).tenant_id, 'key:B');
    assert.equal((await seen(inMain.cookie)).name, 'Bloodstat');
    assert.equal((await call('GET', '/events', { headers: { cookie: inB.cookie } })).status, 200);
    // Changing the cookie that says whose Bloodstat to ask opens nothing.
    const forged = `${inA.cookie.split('; ')[0]}; bloodstat_tenant=key%3AB`;
    assert.equal((await seen(forged)).code, 'not_authenticated');
    assert.equal((await seen(`${inA.cookie.split('; ')[0]}; bloodstat_tenant=`)).code, 'not_authenticated');
    assert.equal((await login('key_wrong')).status, 200);
    const out = await call('GET', '/logout', { headers: { cookie: inA.cookie } });
    assert.ok(out.headers.getSetCookie().every((c) => c.includes('Max-Age=0')) && out.headers.getSetCookie().length === 2);
  });

  /** A browser with its cookies. */
  const browser = () => {
    const jar = new Map();
    const go = async (method, where, more = {}) => {
      const r = await call(method, where, { ...more, headers: { cookie: [...jar].map(([k, v]) => `${k}=${v}`).join('; '), ...more.headers } });
      for (const c of r.headers.getSetCookie()) {
        const [, name, value] = /^([^=]+)=([^;]*)/.exec(c);
        if (c.includes('Max-Age=0')) jar.delete(name);
        else jar.set(name, value);
      }
      return r;
    };
    const login = (key, headers = {}) => go('POST', '/login?next=/people', { body: `key=${key}`, headers: { 'content-type': 'application/x-www-form-urlencoded', ...headers } });
    return { jar, go, login, project: async (headers) => (await go('GET', '/api/projects/1/', { headers })).json };
  };

  test('the admin signs in once, and goes from one tenant to another', async () => {
    const [a, b] = [await make('admin-a', 'Ayşe'), await make('admin:B', 'B')];
    const me = browser();
    const r = await me.login(SECRET, { 'x-forwarded-proto': 'https' });
    assert.equal(r.status, 303);
    assert.equal(r.headers.get('location'), '/people');
    assert.equal(r.headers.getSetCookie().length, 3);
    for (const c of r.headers.getSetCookie()) assert.match(c, /; Path=\/; HttpOnly; SameSite=(Lax|Strict); Max-Age=2592000; Secure$/);
    // The key itself is in none of them.
    assert.ok(!r.headers.getSetCookie().some((c) => c.includes(SECRET)));
    let p = await me.project();
    assert.deepEqual([p.name, p.tenant_id, p.admin], ['Bloodstat', null, true]);
    assert.ok((await me.go('GET', '/v1/tenants')).json.results.some((t) => t.id === 'admin:B'));
    for (const t of [a, b]) {
      assert.deepEqual((await me.go('POST', '/v1/open', { json: { id: t.id } })).json, { id: t.id, name: t.name });
      p = await me.project();
      assert.deepEqual([p.name, p.tenant_id, p.api_token, p.admin], [t.name, t.id, t.api_token, true]);
      assert.equal((await me.go('GET', '/setup')).status, 200);
    }
    // A tab that still shows the first tenant gets nothing of the second, and changes nothing there.
    const flag = { key: 'by-mistake', name: '', active: true, filters: { groups: [] } };
    for (const meant of ['admin-a', '']) {
      assert.equal((await me.project({ 'x-bloodstat-tenant': meant })).code, 'other_tenant');
      assert.equal((await me.go('POST', '/api/projects/1/feature_flags/', { json: flag, headers: { 'x-bloodstat-tenant': meant } })).status, 409);
    }
    assert.equal((await me.project({ 'x-bloodstat-tenant': 'admin:B' })).tenant_id, 'admin:B');
    assert.equal((await call('GET', '/api/projects/1/feature_flags/', { key: b.key })).json.count, 0);
    // One that is gone is something else, and the admin can go on from there.
    await call('DELETE', '/v1/tenants/admin:B?erase=true', { key: SECRET });
    assert.equal((await me.go('GET', '/api/projects/1/', { headers: { 'x-bloodstat-tenant': 'admin:B' } })).status, 401);
    assert.equal((await call('GET', '/api/projects/1/', { key: b.key, headers: { 'x-bloodstat-tenant': 'admin:B' } })).status, 401);
    assert.equal((await me.go('POST', '/v1/open', { json: { id: null } })).status, 200);
    assert.equal((await me.project()).tenant_id, null);
    assert.equal((await me.go('POST', '/v1/open', { json: { id: 'nobody' } })).status, 404);
    await me.go('GET', '/logout');
    assert.equal(me.jar.size, 0);
  });

  test('nobody else is the admin', async () => {
    const t = await make('no-admin', 'T');
    const me = browser();
    await me.login(t.key);
    assert.equal((await me.project()).admin, undefined);
    const until = Math.floor(Date.now() / 1000) + 1000;
    for (const fake of ['', 'x', '1', `${until}`, `${until}.`, `${until}.${'A'.repeat(43)}`, `NaN.x`]) {
      me.jar.set('bloodstat_admin', fake);
      assert.equal((await me.go('GET', '/v1/tenants')).status, 401);
      assert.equal((await me.go('POST', '/v1/open', { json: { id: '42' } })).status, 401);
      assert.equal((await me.project()).admin, undefined);
    }
    const admin = browser();
    await admin.login(SECRET);
    const real = admin.jar.get('bloodstat_admin');
    // A later end needs another seal.
    me.jar.set('bloodstat_admin', `${Number(real.split('.')[0]) + 1}.${real.split('.')[1]}`);
    assert.equal((await me.go('GET', '/v1/tenants')).status, 401);
    // Not for another website, not even one on the same domain. An old browser doesn't say where it is, but sends a form.
    const all = [['POST', '/v1/open', { id: 'no-admin' }], ['POST', '/v1/tenants', { id: 'x', name: 'X' }], ['DELETE', '/v1/tenants/no-admin'], ['PATCH', '/v1/tenants/no-admin', { name: 'X' }], ['GET', '/v1/tenants/no-admin/key'], ['GET', '/v1/tenants/no-admin'], ['GET', '/v1/tenants']];
    for (const [method, where, json] of all) {
      for (const site of ['cross-site', 'same-site', 'none']) assert.equal((await admin.go(method, where, { json, headers: { 'sec-fetch-site': site } })).status, 403, `${method} ${where} ${site}`);
      if (method === 'POST') assert.equal((await admin.go(method, where, { body: JSON.stringify(json), headers: { 'content-type': 'text/plain' } })).status, 403);
      assert.equal((await me.go(method, where, { json })).status, 401);
      const r = await admin.go('OPTIONS', where, { headers: { origin: 'https://evil.example', 'access-control-request-method': method } });
      assert.ok(r.status >= 400 && !r.headers.has('access-control-allow-origin'));
    }
    assert.deepEqual({ ...(await admin.go('GET', '/v1/tenants/no-admin')).json, key: t.key }, t);
    // The key of a tenant makes the admin that tenant, and no more.
    await admin.login(t.key);
    assert.equal(admin.jar.has('bloodstat_admin'), false);
    assert.equal((await admin.go('GET', '/v1/tenants')).status, 401);
    // In the address the secret is no key at all.
    assert.equal((await browser().go('GET', `/login?key=${SECRET}`)).status, 200);
    for (const next of ['//evil.example', 'https://evil.example', '/\\evil.example']) {
      const r = await call('POST', `/login?next=${encodeURIComponent(next)}`, { body: `key=${SECRET}`, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
      assert.equal(r.headers.get('location'), '/');
    }
  });

  test('the admin makes and changes tenants in the panel', async () => {
    const me = browser();
    await me.login(SECRET);
    const fresh = { 'if-none-match': '*' };
    const made = await me.go('POST', '/v1/tenants', { json: { id: 'by-hand', name: 'By hand' }, headers: fresh });
    assert.equal(made.status, 201);
    assert.equal((await capture(made.json.api_token, 'hello')).status, 200);
    // One that is there stays as it is, other than for an app that asks twice.
    const again = await me.go('POST', '/v1/tenants', { json: { id: 'by-hand', name: 'Another' }, headers: fresh });
    assert.deepEqual([again.status, again.json.code, again.json.attr], [412, 'already_exists', 'id']);
    assert.equal((await me.go('GET', '/v1/tenants/by-hand')).json.name, 'By hand');
    assert.equal((await me.go('PATCH', '/v1/tenants/by-hand', { json: { name: 'Renamed' } })).json.name, 'Renamed');
    const { key } = (await me.go('GET', '/v1/tenants/by-hand/key')).json;
    assert.deepEqual(await events(key), ['hello']);
    // An app that comes later with the same id gets the same tenant.
    const app = await call('POST', '/v1/tenants', { key: SECRET, json: { id: 'by-hand', name: 'From the app' } });
    assert.deepEqual([app.status, app.json.api_token, app.json.name], [200, made.json.api_token, 'From the app']);
    assert.equal((await me.go('DELETE', '/v1/tenants/by-hand?erase=true')).status, 204);
    assert.equal((await me.go('GET', '/v1/tenants/by-hand')).status, 404);
  });

  test('the app on a phone opens tenants with keys', async () => {
    const t = await make('phone', 'Phone');
    assert.deepEqual((await call('POST', '/v1/open', { key: SECRET, json: { id: 'phone' } })).json, { id: 'phone', name: 'Phone', key: t.key });
    const main = await call('POST', '/v1/open', { key: SECRET, json: { id: null } });
    assert.deepEqual(main.json, { id: null, name: null, key: MAIN_KEY });
    assert.equal(main.headers.getSetCookie().length, 0);
    assert.equal((await call('POST', '/v1/open', { key: t.key, json: { id: null } })).status, 401);
  });

  test('nobody can take the token of somebody else', async () => {
    const [a, b] = [await make('take-a', 'A'), await make('take-b', 'B')];
    const setup = (t, body) => call('POST', '/setup', { body, headers: { cookie: t.cookie, 'content-type': 'application/x-www-form-urlencoded' } });
    for (const t of [a, b]) {
      const r = await call('POST', '/login', { body: `key=${t.key}`, headers: { 'content-type': 'application/x-www-form-urlencoded' } });
      t.cookie = r.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    }
    // An app that used PostHog before keeps its token.
    assert.equal((await setup(a, 'token=phc_from_before')).status, 303);
    assert.equal((await capture('phc_from_before', 'old app')).status, 200);
    assert.deepEqual(await events(a.key), ['old app']);
    for (const token of ['phc_from_before', a.api_token, fleet.main.token]) assert.equal((await setup(b, `token=${token}`)).status, 409);
    assert.equal((await setup(a, 'forget=phc_from_before')).status, 303);
    assert.equal((await capture('phc_from_before', 'late')).status, 401);
    assert.equal((await setup(b, 'token=phc_from_before')).status, 303);
    assert.equal((await capture('phc_from_before', 'moved')).status, 200);
    assert.deepEqual(await events(b.key), ['moved']);
  });

  test('source maps find the tenant without a key', async () => {
    const a = await make('maps', 'A');
    const api = '/api/projects/1/error_tracking/symbol_sets';
    const started = await call('POST', `${api}/bulk_start_upload`, { key: a.key, json: { symbol_sets: [{ chunk_id: '01a2c93b-9888-731f-8b27-3bb52b454142', content_hash: 'ab' }] } });
    assert.equal(started.status, 201, started.text);
    const url = new URL(Object.values(started.json.id_map)[0].presigned_url.url);
    assert.equal(url.searchParams.get('tenant'), 'maps');
    const sent = await call('PUT', url.pathname + url.search, { body: 'nonsense' });
    // Whose it is was clear, so the signature was right and only the file is wrong.
    assert.equal(sent.json.code, 'invalid_input', sent.text);
    url.searchParams.delete('tenant');
    assert.equal((await call('PUT', url.pathname + url.search, { body: 'nonsense' })).status, 403);
  });

  test('a deleted tenant is gone, and its folder is put away or erased', async () => {
    const a = await make('gone', 'A');
    await capture(a.api_token, 'a');
    assert.equal((await admin('DELETE', '/gone')).status, 204);
    assert.equal((await capture(a.api_token, 'late')).status, 401);
    assert.equal((await call('GET', '/api/projects/1/', { key: a.key })).status, 401);
    assert.equal((await admin('GET', '/gone')).status, 404);
    const away = readdirSync(path.join(dir, 'tenants.deleted'));
    assert.equal(away.length, 1);
    assert.equal(JSON.parse(readFileSync(path.join(dir, 'tenants.deleted', away[0], 'tenant.json'), 'utf8')).id, 'gone');
    const next = await make('gone', 'A');
    assert.notEqual(next.api_token, a.api_token);
    assert.deepEqual(await events(next.key), []);
    assert.equal((await admin('DELETE', '/gone?erase=true')).status, 204);
    assert.ok(!existsSync(path.join(dir, 'tenants', 'gone')) && readdirSync(path.join(dir, 'tenants.deleted')).length === 1);
  });

  test('a folder that was put away can be brought back by hand', async () => {
    const a = await make('back', 'Back');
    await capture(a.api_token, 'before');
    await admin('DELETE', '/back');
    await close();
    const away = readdirSync(path.join(dir, 'tenants.deleted')).find((name) => name.startsWith('back.'));
    renameSync(path.join(dir, 'tenants.deleted', away), path.join(dir, 'tenants', 'back'));
    await open();
    assert.deepEqual({ ...(await admin('GET', '/back')).json, key: a.key }, a);
    assert.deepEqual(await events(a.key), ['before']);
  });

  test('everything is still there after a restart, and each has a key of its own', async () => {
    const a = await make('stay', 'Stays');
    await capture(a.api_token, 'before');
    const was = (await admin('GET')).json;
    await close();
    await open();
    assert.deepEqual((await admin('GET')).json, was);
    assert.deepEqual(await events(a.key), ['before']);
    const keys = fleet.list().map((t) => t.key);
    assert.equal(new Set(keys).size, keys.length);
    assert.ok(!keys.includes(MAIN_KEY) && fleet.main.key === MAIN_KEY);
  });

  test('a quiet tenant sleeps, and nothing gets lost while it falls asleep or after it crashed', async () => {
    await close();
    await open({ idleMs: 200 });
    const a = await make('sleepy', 'Sleepy');
    const place = fleet.get('sleepy');
    let sent = 0;
    const until = Date.now() + 6000;
    // With pauses around the moment when it falls asleep.
    while (Date.now() < until) {
      const r = await capture(a.api_token, 'e');
      assert.equal(r.status, 200, r.text);
      sent += 1;
      await sleep(150 + Math.random() * 250);
    }
    await sleep(1800);
    assert.equal(place.child, null);
    assert.ok(fleet.main.child);
    assert.equal((await events(a.key)).length, sent);
    place.child.kill('SIGKILL');
    await sleep(50);
    assert.equal((await capture(a.api_token, 'e')).status, 200);
    assert.equal((await events(a.key)).length, sent + 1);
    assert.match(log.at(-1), /tenant sleepy ended \(SIGKILL\)/);
  });

  test('old events are deleted, also of somebody who sleeps', async () => {
    // Bloodstat deletes whole files, so here each has one of its own.
    const [a, b] = [await make('old', 'Old'), await make('new', 'New')];
    const at = (days) => new Date(Date.now() - days * 86_400_000).toISOString();
    for (const [t, event, days] of [[a, 'long ago', 40], [b, 'lately', 2]]) await capture(t.api_token, event, { json: { api_key: t.api_token, event, distinct_id: 'ada', timestamp: at(days) } });
    assert.deepEqual([await events(a.key), await events(b.key)], [['long ago'], ['lately']]);
    await close();
    await open({ idleMs: 2500, keepDays: 30 });
    const [place, other] = [fleet.get('old'), fleet.get('new')];
    assert.equal(place.child, null);
    // Nobody asks for it, and still it wakes up once, and sleeps again.
    for (let i = 0; i < 100 && ![place, other].every((t) => t.woken && !t.child); i += 1) await sleep(100);
    assert.ok([place, other].every((t) => t.woken && !t.child));
    await close();
    // Without the limit, so that it isn't this start that deletes them.
    await open();
    assert.deepEqual([await events(a.key), await events(b.key)], [[], ['lately']]);
  });
});
