// Every tenant has a Bloodstat and a folder of its own, so nothing of one can ever turn up with another. An idle
// Bloodstat takes about 1 MB of memory and starts in some 15 ms, so one that nobody uses is stopped, and the next request
// starts it again.
//
//   DIR/                      the main Bloodstat: everything that is no tenant's, just as if there were no tenants
//   DIR/tenants/FOLDER/       what Bloodstat keeps for one tenant, and tenant.json with the id and the name
//   DIR/tenants.deleted/      tenants that were deleted without erasing them
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, open, readdir, readFile, rename, rm } from 'node:fs/promises';
import net from 'node:net';
import path from 'node:path';

const START_MS = 60_000;
const DAY_MS = 86_400_000;

/** These are for the main Bloodstat only. With BLOODSTAT_KEY, every tenant would get the same key. */
const MAIN_ONLY = ['BLOODSTAT_KEY', 'BLOODSTAT_POSTGRES'];
const OURS = ['TENANTS_KEY', 'TENANTS_MAKE_KEY', 'BLOODSTAT_DATA', 'PORT', 'HOST'];

const without = (env, names) => Object.fromEntries(Object.entries(env).filter(([name]) => !names.includes(name)));
const digest = (text) => createHash('sha256').update(text).digest('base64');

/** A folder name for an id. Some disks take a and A for the same, and some ids have characters that folders can't. */
export const folderOf = (id) => id.replace(/[^a-z0-9_-]/g, (c) => `=${c.charCodeAt(0).toString(16).padStart(2, '0')}`);

const older = (a, b) => (`${a.created_at} ${a.id}` < `${b.created_at} ${b.id}` ? -1 : 1);

/** A tenant, or the main Bloodstat, which has no id. */
class Place {
  constructor(dir, about = {}) {
    Object.assign(this, { dir, id: null, name: null, created_at: null, updated_at: null, ...about });
    this.token = '';
    this.old = [];
    this.key = '';
    /** How many requests it is answering, and when the last one ended. */
    this.busy = 0;
    this.used = 0;
    this.woken = 0;
    this.child = null;
    this.port = 0;
    this.starting = null;
    this.stopping = null;
    /** It was deleted. */
    this.gone = false;
  }
}

export class Fleet {
  #tokens = new Map();
  #old = new Map();
  #keys = new Map();
  #tenants = new Map();
  /** What is being made or deleted, so that two requests about one tenant come after each other. */
  #turns = new Map();
  #timer;
  #closed = false;

  constructor({ dir, program = 'bloodstat', idleMs = 15 * 60_000, keepDays = 0, env = process.env, log = console.error }) {
    Object.assign(this, { dir: path.resolve(dir), program, idleMs, keepDays, env, log });
    this.main = new Place(this.dir);
  }

  async open() {
    await mkdir(path.join(this.dir, 'tenants'), { recursive: true, mode: 0o700 });
    await this.wake(this.main);
    await this.#learn(this.main);
    const found = [];
    for (const folder of await readdir(path.join(this.dir, 'tenants'))) {
      const dir = path.join(this.dir, 'tenants', folder);
      // Without the file, making it was broken off. Whoever asked for it will ask again, and then it is finished.
      const text = await readFile(path.join(dir, 'tenant.json'), 'utf8').catch((e) => {
        if (e.code === 'ENOENT' || e.code === 'ENOTDIR') return null;
        throw e;
      });
      if (text) found.push(new Place(dir, JSON.parse(text)));
    }
    for (const place of found.sort(older)) {
      await this.#learn(place);
      this.#tenants.set(place.id, place);
    }
    this.#timer = setInterval(() => this.#look(), Math.max(50, Math.min(this.idleMs / 4 || 30_000, 30_000)));
    this.#timer.unref();
  }

  get(id) { return this.#tenants.get(id); }
  /** The oldest first. */
  list() { return [...this.#tenants.values()].sort(older); }
  byToken(token) { return this.#tokens.get(token) ?? this.#old.get(token); }
  byKey(key) { return this.#keys.get(digest(key)); }

  /** Makes a tenant. If it is there already it stays, with its token, and only gets the name. With `fresh` not even that. */
  create(id, name, fresh = false) {
    return this.#turn(id, async () => {
      const known = this.get(id);
      if (known) {
        if (!fresh && known.name !== name) await this.#save(known, { name });
        return { tenant: known, made: false };
      }
      const now = new Date().toISOString();
      const place = new Place(path.join(this.dir, 'tenants', folderOf(id)), { id, name, created_at: now, updated_at: now });
      await mkdir(place.dir, { recursive: true, mode: 0o700 });
      // Bloodstat itself makes the token and the key when it starts for the first time.
      await this.wake(place);
      await this.#learn(place);
      await this.#save(place, {});
      this.#tenants.set(id, place);
      return { tenant: place, made: true };
    });
  }

  rename(id, name) {
    return this.#turn(id, async () => {
      const place = this.get(id);
      if (place && place.name !== name) await this.#save(place, { name });
      return place;
    });
  }

  /** From now on its token and key are unknown. Its folder is put away, or erased for good. */
  remove(id, erase) {
    return this.#turn(id, async () => {
      const place = this.get(id);
      if (!place) return false;
      this.#tenants.delete(id);
      this.#forget(place);
      place.gone = true;
      await this.#stop(place);
      if (erase) await rm(place.dir, { recursive: true, force: true });
      else {
        const away = path.join(this.dir, 'tenants.deleted');
        await mkdir(away, { recursive: true, mode: 0o700 });
        await rename(place.dir, path.join(away, `${path.basename(place.dir)}.${Date.now()}`));
      }
      return true;
    });
  }

  /** Reads again which tokens and key somebody has, after they may have changed them. */
  refresh(place) { return this.#learn(place); }

  /** Calls `work` with the port of somebody's Bloodstat, which isn't stopped until `done` is called. */
  async use(place, work) {
    place.busy += 1;
    let ended = false;
    const done = () => {
      if (ended) return;
      ended = true;
      place.busy -= 1;
      place.used = Date.now();
    };
    try {
      await work(await this.wake(place), done);
    } catch (e) {
      done();
      throw e;
    }
  }

  /** The port of somebody's Bloodstat, which is started if it has to be. */
  async wake(place) {
    for (;;) {
      if (this.#closed || place.gone) throw new Error('It is being stopped for good.');
      if (place.stopping) await place.stopping;
      else if (place.child) return place.port;
      else {
        place.starting ??= this.#start(place).finally(() => { place.starting = null; });
        await place.starting;
      }
    }
  }

  async close() {
    this.#closed = true;
    clearInterval(this.#timer);
    await Promise.all([this.main, ...this.#tenants.values()].map((place) => this.#stop(place)));
  }

  /** For when there is no time to wait, such as after a mistake in this program. */
  kill() {
    for (const place of [this.main, ...this.#tenants.values()]) place.child?.kill();
  }

  #turn(id, work) {
    const turn = (this.#turns.get(id) ?? Promise.resolve()).then(work);
    const quiet = turn.catch(() => {}).then(() => { if (this.#turns.get(id) === quiet) this.#turns.delete(id); });
    this.#turns.set(id, quiet);
    return turn;
  }

  async #save(place, changes) {
    const next = { id: place.id, name: place.name, created_at: place.created_at, updated_at: place.updated_at };
    if (Object.keys(changes).length) Object.assign(next, changes, { updated_at: new Date().toISOString() });
    // The old file stays until the new one is on the disk, whatever happens.
    const file = path.join(place.dir, 'tenant.json');
    const to = await open(`${file}.new`, 'w', 0o600);
    try {
      await to.writeFile(`${JSON.stringify(next, null, 2)}\n`);
      await to.sync();
    } finally { await to.close(); }
    await rename(`${file}.new`, file);
    Object.assign(place, next);
  }

  async #learn(place) {
    const s = JSON.parse(await readFile(path.join(place.dir, 'settings.json'), 'utf8'));
    if (place.gone) return;
    this.#forget(place);
    Object.assign(place, { token: s.token, old: s.old_tokens ?? [], key: s.key });
    this.#tokens.set(place.token, place);
    this.#keys.set(digest(place.key), place);
    // An app that used PostHog before keeps its token. It belongs to whoever had it first.
    for (const token of place.old) if (!this.#old.has(token)) this.#old.set(token, place);
  }

  #forget(place) {
    for (const [map, names] of [[this.#tokens, [place.token]], [this.#keys, [digest(place.key)]], [this.#old, place.old]]) {
      for (const name of names) if (map.get(name) === place) map.delete(name);
    }
  }

  async #start(place) {
    for (let tries = 1; ; tries += 1) {
      const port = await freePort();
      const args = ['--data', place.dir, '--port', String(port), ...(this.keepDays ? ['--keep', String(this.keepDays)] : [])];
      const env = without(this.env, place === this.main ? OURS : [...OURS, ...MAIN_ONLY]);
      const child = spawn(this.program, args, { env, stdio: ['ignore', 'pipe', 'pipe'] });
      let said = '';
      child.stderr.on('data', (more) => {
        said = (said + more).slice(-2000);
        if (place === this.main) process.stderr.write(more);
      });
      const why = await new Promise((resolve) => {
        const timer = setTimeout(() => { child.kill('SIGKILL'); resolve('It took too long to start.'); }, START_MS);
        // It says so when it takes requests. What it says has the key in it, so that is for nobody else.
        let out = '';
        child.stdout.on('data', (more) => {
          if (out === null || !(out += more).includes('Open ')) return;
          out = null;
          clearTimeout(timer);
          resolve(null);
        });
        child.once('error', (e) => { clearTimeout(timer); resolve(e.message); });
        child.once('close', () => { clearTimeout(timer); resolve(said.trim() || 'It stopped at once.'); });
      });
      if (why === null) {
        Object.assign(place, { child, port, woken: Date.now(), used: Date.now() });
        child.once('close', (code, signal) => {
          if (place.child !== child) return;
          place.child = null;
          if (!place.stopping) this.log(`${this.#called(place)} ended (${signal ?? code}). The next request starts it again. ${said.trim()}`);
        });
        // It may have ended between its word and ours.
        if (child.exitCode !== null || child.signalCode !== null) place.child = null;
        else return;
      }
      // Somebody else can have taken the port in the meantime.
      if (tries < 3 && (why === null || why.includes('using that port'))) continue;
      throw new Error(`${this.#called(place)} doesn't start: ${why ?? 'It stopped at once.'}`);
    }
  }

  /** Lets it finish and save everything. */
  async #stop(place) {
    // Nothing else waits here, because a request that comes in the meantime would lose its Bloodstat.
    if (place.starting) await place.starting.catch(() => {});
    if (!place.child) return place.stopping;
    const { child } = place;
    place.stopping ??= new Promise((resolve) => {
      child.once('close', resolve);
      child.kill('SIGTERM');
    }).finally(() => { place.stopping = null; });
    return place.stopping;
  }

  #look() {
    const now = Date.now();
    let woken = 0;
    for (const place of this.#tenants.values()) {
      if (place.child && !place.busy && this.idleMs && now - place.used > this.idleMs) void this.#stop(place);
      // Only one that runs deletes what is too old. A few at a time, because after a start it is everybody's turn.
      else if (!place.child && this.keepDays && now - place.woken > DAY_MS && (woken += 1) <= 10) void this.wake(place).catch((e) => this.log(e.message));
    }
  }

  #called(place) { return place === this.main ? 'The main Bloodstat' : `The Bloodstat of tenant ${place.id}`; }
}

const freePort = () => new Promise((resolve, reject) => {
  const server = net.createServer().on('error', reject);
  server.listen(0, '127.0.0.1', () => {
    const { port } = server.address();
    server.close(() => resolve(port));
  });
});
