// Many Bloodstats behind one address. For apps, for the panel and for PostHog's tools it is like a single one: a token
// leads to the tenant it belongs to, and so do a key and the cookie of the login. What belongs to no tenant goes to the
// main Bloodstat, which works as it did without tenants.
//
// Another program makes the tenants, with the key in TENANTS_KEY. The README has the whole API:
//
//   curl -X POST http://localhost:7777/v1/tenants -H "Authorization: Bearer $TENANTS_KEY" \
//     -H 'Content-Type: application/json' -d '{"id":"42","name":"Van Helsing Supplies"}'
//
// It needs nothing but Node, and the program `bloodstat`.
import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import http from 'node:http';
import { pathToFileURL } from 'node:url';
import { promisify } from 'node:util';
import { gunzip } from 'node:zlib';
import { Fleet } from './fleet.mjs';

const unzip = promisify(gunzip);

// The same limits as in Bloodstat.
const MAX_BODY = 32 * 1024 * 1024;
const MAX_JSON = 40_000_000;

/** Where SDKs send things. These are the addresses of `sdk_route` in src/front.blood. */
const SDK = /^\/(e|i\/v0\/e|batch|capture|track|engage|i\/v0\/ai\/batch|i\/v1\/analytics\/events|i\/v1\/ai\/events|s|flags|decide|api\/surveys)\/?$/;
const SDK_CONFIG = /^\/array\/([^/]+)\/config(?:\.js)?$/;
const MAP_START = /\/error_tracking\/symbol_sets\/bulk_start_upload\/?$/;
const MAP_UPLOAD = /^\/api\/.*\/error_tracking\/symbol_sets\/upload$/;
/** Answers with the project in them: /api/projects/, /api/projects/1/ and /api/users/@me/. */
const PROJECT = /^\/api\/(?:(?:projects|environments)(?:\/[^/]+)?|users\/@me)\/?$/;

/** Bloodstat's own cookie proves who somebody is. This one only says whose Bloodstat to ask, so it is no secret. */
const COOKIE = 'bloodstat_tenant';

/** Somebody signed in with TENANTS_KEY, and may open every tenant. It proves that, and until when, without the key in it. */
const ADMIN = 'bloodstat_admin';
const ADMIN_SECONDS = 30 * 86_400;

// These are about one connection, and not about the request.
const HOP = ['connection', 'keep-alive', 'proxy-connection', 'te', 'trailer', 'transfer-encoding', 'upgrade', 'expect'];

class Refused extends Error {
  constructor(status, code, detail, attr = null) {
    super(detail);
    Object.assign(this, { status, code, attr });
  }
}

function send(res, status, value, headers = {}) {
  if (res.headersSent) return void res.destroy();
  res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
  res.end(value === undefined ? undefined : JSON.stringify(value));
}

/** The same form as the mistakes that Bloodstat and PostHog report. */
function refuse(res, e) {
  const type = e.status === 401 ? 'authentication_error' : e.status >= 500 ? 'server_error' : e.status === 400 ? 'validation_error' : 'invalid_request';
  send(res, e.status, { type, code: e.code, detail: e.message, attr: e.attr }, e.status === 503 ? { 'retry-after': '5' } : e.status === 413 ? { connection: 'close' } : {});
}

async function bodyOf(req, max = MAX_BODY) {
  const parts = [];
  let size = 0;
  // Somebody who sent too much should still hear about it, so the connection stays open.
  for await (const part of req.iterator({ destroyOnReturn: false })) {
    size += part.length;
    if (size > max) throw new Refused(413, 'too_large', 'That is too much for one request.');
    parts.push(part);
  }
  return Buffer.concat(parts, size);
}

// ---------------------------------------------------------------------------------------------------------
// Whose request it is

/** The JSON in what an SDK sent, which can be zipped, or in a form. See `body_json` in src/ingest.blood. */
export async function textOf(body) {
  if (body.length > 2 && body[0] === 0x1f && body[1] === 0x8b) return (await unzip(body, { maxOutputLength: MAX_JSON })).toString();
  if (body.subarray(0, 5).toString('latin1') === 'data=') {
    const data = new URLSearchParams(body.toString()).get('data') ?? '';
    const bytes = Buffer.from(data.replaceAll(' ', '+'), 'base64');
    return bytes[0] === 0x1f && bytes[1] === 0x8b ? textOf(bytes) : bytes.toString();
  }
  return body.toString();
}

const named = (o) => [o?.api_key, o?.token, o?.$token].find((x) => typeof x === 'string' && x);

/** The token in what an SDK sent: next to the events, in one of them, or in the properties of one. */
export function tokenIn(json) {
  const events = Array.isArray(json) ? json : [json, ...(Array.isArray(json?.batch) ? json.batch : [])];
  for (const e of events) {
    const token = named(e) ?? named(e?.properties);
    if (token) return token;
  }
  return undefined;
}

function same(a, b) {
  const [x, y] = [a, b].map((text) => createHash('sha256').update(text).digest());
  return timingSafeEqual(x, y);
}

const bearer = (req) => /^bearer +(.+)$/i.exec(req.headers.authorization ?? '')?.[1].trim() ?? '';

function cookie(req, name) {
  for (const part of (req.headers.cookie ?? '').split(';')) {
    const at = part.indexOf('=');
    if (part.slice(0, at).trim() !== name) continue;
    try { return decodeURIComponent(part.slice(at + 1).trim()); } catch { return ''; }
  }
  return '';
}

const sealOf = (secret, until) => createHmac('sha256', secret).update(`admin until ${until}`).digest('base64url');

/** For how many more seconds somebody is the admin in this browser. */
function adminFor(secret, req) {
  const [until, seal = ''] = cookie(req, ADMIN).split('.');
  const left = Number(until) - Math.floor(Date.now() / 1000);
  return left > 0 && same(seal, sealOf(secret, until)) ? left : 0;
}

async function byToken(fleet, req, path, query, body) {
  for (const token of [SDK_CONFIG.exec(path)?.[1], bearer(req), query.get('token')]) {
    const place = token && fleet.byToken(token);
    if (place) return place;
  }
  try {
    // Very small apps send events in the address.
    const text = await textOf(req.method === 'GET' && query.has('data') ? Buffer.from(`data=${encodeURIComponent(query.get('data'))}`) : body);
    return text ? fleet.byToken(tokenIn(JSON.parse(text))) : undefined;
  } catch {
    // Bloodstat says what is wrong with it.
    return undefined;
  }
}

async function whose(fleet, req, path, query, body) {
  if (SDK.test(path) || SDK_CONFIG.test(path)) return (await byToken(fleet, req, path, query, body)) ?? fleet.main;
  // The tool that uploads source maps sends no key with the file. The address is signed by the Bloodstat that made it.
  if (MAP_UPLOAD.test(path)) return fleet.get(query.get('tenant')) ?? fleet.main;
  if (path === '/login') {
    const key = (req.method === 'POST' ? new URLSearchParams(body.toString()) : query).get('key')?.trim();
    return (key && fleet.byKey(key)) || fleet.main;
  }
  // PostHog's own tools only take a key that begins with phx_, so that may stand in front.
  const key = bearer(req).replace(/^phx_/, '') || query.get('personal_api_key');
  return (key && fleet.byKey(key)) || fleet.get(cookie(req, COOKIE)) || fleet.main;
}

// ---------------------------------------------------------------------------------------------------------
// Passing it on

const agent = new http.Agent({ keepAlive: true, timeout: 120_000 });

async function pass(fleet, secret, place, req, res, path, body) {
  const tenant = place === fleet.main ? null : place;
  const setup = path === '/setup' && req.method === 'POST';
  if (setup) {
    // Else somebody could take the events of another tenant, whose token is no secret.
    const owner = fleet.byToken(new URLSearchParams(body.toString()).get('token')?.trim());
    if (owner && owner !== place) throw new Refused(409, 'token_taken', 'This token belongs to somebody else here.');
  }
  // Somebody can open another tenant in another tab. This one should never show or change that one by mistake.
  const meant = req.headers['x-bloodstat-tenant'];
  if (meant !== undefined && meant !== (tenant?.id ?? '')) {
    // With a key, or with the cookie of the one that is meant, nobody opened another one. It was deleted.
    if (bearer(req) || cookie(req, COOKIE) === meant) throw new Refused(401, 'not_authenticated', 'This tenant is gone, or its key has changed.');
    throw new Refused(409, 'other_tenant', 'Another tenant was opened in this browser.');
  }
  const change = req.method === 'GET' && PROJECT.test(path) ? withTenant(tenant, adminFor(secret, req) > 0) : tenant && MAP_START.test(path) ? withUploads(tenant) : null;
  await fleet.use(place, async (port, done) => {
    res.once('close', done);
    const headers = { ...req.headers };
    for (const name of HOP) delete headers[name];
    if (body.length || req.headers['transfer-encoding']) headers['content-length'] = String(body.length);
    if (change) delete headers['accept-encoding'];
    const ask = (again) => {
      const to = http.request({ agent, host: '127.0.0.1', port, method: req.method, path: req.url, headers }, async (from) => {
        try {
          const back = { ...from.headers };
          for (const name of HOP) delete back[name];
          const own = back['set-cookie']?.find((c) => c.startsWith('bloodstat='));
          // It lasts as long as Bloodstat's own, and goes away with it.
          if (own) back['set-cookie'] = [...back['set-cookie'], `${COOKIE}=${encodeURIComponent(tenant?.id ?? '')}${own.slice(own.indexOf(';'))}`];
          // Whoever signs in with the key of one tenant, or signs out, is no longer the admin.
          if (own && cookie(req, ADMIN)) back['set-cookie'].push(`${ADMIN}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0`);
          if (setup) await fleet.refresh(place);
          if (!change || from.statusCode >= 300) {
            res.writeHead(from.statusCode, back);
            from.on('error', () => res.destroy());
            return void from.pipe(res);
          }
          const text = Buffer.from(change((await bodyOf(from, Infinity)).toString()));
          res.writeHead(from.statusCode, { ...back, 'content-length': text.length }).end(text);
        } catch (e) {
          fleet.log(`An answer of ${tenant?.id ?? 'the main Bloodstat'} got lost: ${e.message}`);
          if (!res.headersSent) refuse(res, new Refused(502, 'unreachable', "Bloodstat doesn't answer."));
          else res.destroy();
        }
      });
      to.on('error', (e) => {
        // It closed a connection that had been quiet at the moment we wanted to use it, so it never saw this request.
        if (again && to.reusedSocket && e.code === 'ECONNRESET' && !res.headersSent && !res.destroyed) return ask(false);
        if (!res.headersSent && !res.destroyed) refuse(res, new Refused(502, 'unreachable', "Bloodstat doesn't answer."));
        else res.destroy();
      });
      res.once('close', () => to.destroy());
      to.end(body);
    };
    ask(true);
  });
}

/** Bloodstat calls every project Bloodstat. The main one keeps that name, and its `tenant_id` is null. */
const withTenant = (tenant, admin) => (text) =>
  JSON.stringify(JSON.parse(text, (_, v) => (v && typeof v === 'object' && 'api_token' in v ? { ...v, ...(tenant && { name: tenant.name }), tenant_id: tenant?.id ?? null, ...(admin && { admin }) } : v)));

const withUploads = (tenant) => (text) => text.replaceAll('/symbol_sets/upload?for=', `/symbol_sets/upload?tenant=${encodeURIComponent(tenant.id)}&for=`);

// ---------------------------------------------------------------------------------------------------------
// The admin, who signs in with TENANTS_KEY and goes from one tenant to another

/** The cookies that open somebody's Bloodstat in a browser. Bloodstat makes its own one, and checks it as always. */
async function cookiesFor(fleet, secret, place, req, seconds) {
  const https = req.headers['x-forwarded-proto'] === 'https';
  let own;
  await fleet.use(place, async (port, done) => {
    const r = await fetch(`http://127.0.0.1:${port}/login`, {
      method: 'POST', redirect: 'manual', body: new URLSearchParams({ key: place.key }), headers: { connection: 'close', ...(https && { 'x-forwarded-proto': 'https' }) },
    });
    await r.arrayBuffer();
    own = r.headers.getSetCookie().find((c) => c.startsWith('bloodstat='));
    done();
  });
  if (!own) throw new Error(`The Bloodstat of ${place.id ?? 'nobody'} doesn't know its own key.`);
  // None of them lasts longer than the admin.
  const about = own.slice(own.indexOf(';')).replace(/Max-Age=\d+/, `Max-Age=${seconds}`);
  const until = Math.floor(Date.now() / 1000) + seconds;
  return [own.slice(0, own.indexOf(';')) + about, `${COOKIE}=${encodeURIComponent(place.id ?? '')}${about}`, `${ADMIN}=${until}.${sealOf(secret, until)}${about.replace('SameSite=Lax', 'SameSite=Strict')}`];
}

/** Somebody who may make, change and open tenants: a program with TENANTS_KEY, or the admin in the panel. */
function permitted(secret, req) {
  if (same(bearer(req), secret)) return { program: true, seconds: 0 };
  const seconds = adminFor(secret, req);
  if (!seconds) throw new Refused(401, 'not_authenticated', 'Send TENANTS_KEY as a bearer token.');
  // A website of a tenant can be on the same domain, where the cookie comes along. Its scripts can't press buttons here:
  // browsers say where a request is from, and ask before they send JSON to somebody else, which is never allowed.
  const elsewhere = (req.headers['sec-fetch-site'] ?? 'same-origin') !== 'same-origin';
  const form = req.method === 'POST' && !/^application\/json\b/i.test(req.headers['content-type'] ?? '');
  if (elsewhere || form) throw new Refused(403, 'permission_denied', 'Only the panel can do that.');
  return { program: false, seconds };
}

async function adminLogin(fleet, secret, req, res, query) {
  const next = query.get('next') ?? '';
  // Only ever go on to a page of this server.
  const to = /^\/(?!\/)[^\\\r\n]*$/.test(next) ? next : '/';
  res.writeHead(303, { location: to, 'set-cookie': await cookiesFor(fleet, secret, fleet.main, req, ADMIN_SECONDS), 'cache-control': 'no-store' }).end();
}

/** Opens a tenant, or the main Bloodstat for the id null: with cookies in a browser, and with the key for the app on a phone. */
async function openTenant(fleet, secret, req, res) {
  const { program, seconds } = permitted(secret, req);
  if (req.method !== 'POST') throw new Refused(405, 'method_not_allowed', "This address doesn't take that method.");
  const { id } = await readJson(req);
  const place = id === null ? fleet.main : fleet.get(readId(id));
  if (!place) throw new Refused(404, 'not_found', 'There is no such tenant.');
  const about = { id: place.id, name: place.name };
  if (program) return send(res, 200, { ...about, key: place.key });
  return send(res, 200, about, { 'set-cookie': await cookiesFor(fleet, secret, place, req, seconds) });
}

// ---------------------------------------------------------------------------------------------------------
// The API for tenants

const shown = (t) => ({ id: t.id, name: t.name, api_token: t.token, created_at: t.created_at, updated_at: t.updated_at });

function readId(id) {
  // A number is fine too, but it comes back as text.
  const text = Number.isSafeInteger(id) ? String(id) : id;
  if (typeof text !== 'string' || !/^[A-Za-z0-9._:@-]{1,64}$/.test(text)) throw new Refused(400, 'invalid_input', 'The id has to be 1 to 64 letters, digits or . _ : @ -', 'id');
  return text;
}

function readName(name) {
  const text = typeof name === 'string' ? name.trim() : '';
  // eslint-disable-next-line no-control-regex
  if (!text || text.length > 200 || /[\u0000-\u001f\u007f]/.test(text)) throw new Refused(400, 'invalid_input', 'The name has to be a text of 1 to 200 characters.', 'name');
  return text;
}

async function readJson(req) {
  let value;
  try { value = JSON.parse((await bodyOf(req, 64 * 1024)).toString()); } catch (e) {
    if (e instanceof Refused) throw e;
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new Refused(400, 'invalid_json', 'Send a JSON object.');
  return value;
}

async function tenantsApi(fleet, secret, maker, req, res, path, query) {
  const { method } = req;
  const parts = path.split('/').slice(3).filter(Boolean);
  if (maker && same(bearer(req), maker)) {
    // What it gets back is the token, which is public anyway.
    if (parts.length || method !== 'POST') throw new Refused(403, 'permission_denied', 'This key can only make tenants.');
  } else permitted(secret, req);
  const wrongMethod = () => new Refused(405, 'method_not_allowed', "This address doesn't take that method.");
  const nobody = () => new Refused(404, 'not_found', 'There is no such tenant.');

  if (parts.length === 0) {
    if (method === 'GET') {
      const results = fleet.list().map(shown);
      return send(res, 200, { count: results.length, results });
    }
    if (method !== 'POST') throw wrongMethod();
    const body = await readJson(req);
    // With this header only a new one will do, and one that is there keeps its name.
    const fresh = req.headers['if-none-match'] === '*';
    const { tenant, made } = await fleet.create(readId(body.id), readName(body.name), fresh);
    if (!made && fresh) throw new Refused(412, 'already_exists', 'There is a tenant with this id already.', 'id');
    if (made) fleet.log(`Made tenant ${tenant.id}.`);
    return send(res, made ? 201 : 200, shown(tenant));
  }

  let id;
  try { id = readId(decodeURIComponent(parts[0])); } catch { throw nobody(); }
  const tenant = fleet.get(id);
  if (!tenant || parts.length > 2 || (parts[1] && parts[1] !== 'key')) throw nobody();
  if (parts[1]) {
    if (method !== 'GET') throw wrongMethod();
    return send(res, 200, { id, key: tenant.key });
  }
  if (method === 'GET') return send(res, 200, shown(tenant));
  if (method === 'PATCH') {
    const renamed = await fleet.rename(id, readName((await readJson(req)).name));
    if (!renamed) throw nobody();
    return send(res, 200, shown(renamed));
  }
  if (method !== 'DELETE') throw wrongMethod();
  const erase = query.get('erase') === 'true';
  if (!(await fleet.remove(id, erase))) throw nobody();
  fleet.log(`Deleted tenant ${id}${erase ? ', with everything it had' : ''}.`);
  return send(res, 204);
}

// ---------------------------------------------------------------------------------------------------------

export function makeServer({ fleet, secret, maker = '' }) {
  if (!secret || secret.length < 32) throw new Error('TENANTS_KEY is missing, or shorter than 32 characters. Make one with: openssl rand -hex 32');
  if (maker && (maker.length < 32 || maker === secret)) throw new Error('TENANTS_MAKE_KEY is shorter than 32 characters, or the same as TENANTS_KEY. Make one with: openssl rand -hex 32');
  return http.createServer(async (req, res) => {
    try {
      // Not `new URL`, which throws for addresses such as `//`.
      const [path] = req.url.split(/[?#]/, 1);
      const query = new URLSearchParams(req.url.slice(path.length + 1));
      if (path === '/v1/tenants' || path.startsWith('/v1/tenants/')) return await tenantsApi(fleet, secret, maker, req, res, path, query);
      if (path === '/v1/open') return await openTenant(fleet, secret, req, res);
      const body = await bodyOf(req);
      // Not with the key in the address, where it would stay in the history and in logs.
      if (path === '/login' && req.method === 'POST' && same(new URLSearchParams(body.toString()).get('key')?.trim() ?? '', secret)) return await adminLogin(fleet, secret, req, res, query);
      await pass(fleet, secret, await whose(fleet, req, path, query, body), req, res, path, body);
    } catch (e) {
      if (e instanceof Refused) return refuse(res, e);
      if (req.destroyed && !req.complete) return res.destroy();
      fleet.log(e.message);
      refuse(res, new Refused(503, 'not_ready', "It isn't ready. Try again."));
    }
  });
}

function number(name, otherwise) {
  const text = process.env[name] || String(otherwise);
  if (!/^\d+(\.\d+)?$/.test(text)) throw new Error(`${name} should be a number, and is ${text}.`);
  return Number(text);
}

async function start() {
  const port = number('PORT', 7777);
  const host = process.env.HOST || '127.0.0.1';
  const fleet = new Fleet({
    dir: process.env.BLOODSTAT_DATA || 'bloodstat-data',
    program: process.env.BLOODSTAT_PROGRAM || 'bloodstat',
    idleMs: number('IDLE_MINUTES', 15) * 60_000,
    keepDays: number('KEEP_DAYS', 0),
  });
  const server = makeServer({ fleet, secret: process.env.TENANTS_KEY, maker: process.env.TENANTS_MAKE_KEY });
  process.on('exit', () => fleet.kill());
  let stopping = false;
  for (const signal of ['SIGINT', 'SIGTERM']) {
    process.on(signal, async () => {
      if (stopping) return;
      stopping = true;
      // What is under way may finish, for a moment.
      await new Promise((resolve) => {
        server.close(resolve);
        server.closeIdleConnections();
        setTimeout(resolve, 2000).unref();
      });
      await fleet.close();
      process.exit(0);
    });
  }
  await fleet.open();
  await new Promise((resolve, reject) => server.once('error', reject).listen(port, host, resolve));
  console.log(`\n  Bloodstat is counting, for ${fleet.list().length} tenants.\n\n  Open    http://localhost:${port}/login?key=${fleet.main.key}\n  Token   ${fleet.main.token}\n  Tenants http://localhost:${port}/v1/tenants\n`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  start().catch((e) => {
    console.error(e.message);
    process.exit(1);
  });
}
