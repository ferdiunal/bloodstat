import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { Api, ApiError, readAddress, type Project } from './api.ts';
import { t } from './i18n.ts';
import { load, save } from './storage.ts';
import { readNext } from './pages.ts';

const WEB = Platform.OS === 'web';

/** Where somebody begins: after the login with the list of tenants, unless a link led to another page. */
type Start = 'login' | 'list' | 'overview' | null;

/** `admin` asks about all tenants, and is there for somebody who signed in with TENANTS_KEY. */
interface In { state: 'in'; api: Api; project: Project; admin: Api | null; start: Start; round: number; /** Where the link to the login wanted to go. */ next: string | null }
type State = { state: 'looking' } | { state: 'out'; why: string | null; address: string } | In;

interface Session {
  now: State;
  /** Returns what is wrong, or null. In a browser the address is always that of the page. */
  signIn: (address: string, key: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  /** Goes to another tenant, or for null to the main Bloodstat. */
  open: (id: string | null, start?: Start) => Promise<void>;
  /** The tenant that is open has another name now. */
  renamed: (name: string) => void;
  /** Another tab of this browser has opened another tenant, so this one can't ask any more. */
  moved: boolean;
  /** Goes back to the tenant of this tab, or on to the other one. */
  settle: (back: boolean) => Promise<void>;
}

const Context = createContext<Session | null>(null);

/** What is in a link such as `/login?key=key_…&next=/sql`, which Bloodstat prints when it starts. The key leaves the address
 *  at once, where somebody could read it, and where the browser would remember it. */
function takeLink(): { key: string | null; next: string | null } {
  if (!WEB || window.location.pathname !== '/login') return { key: null, next: null };
  const q = new URLSearchParams(window.location.search);
  const next = readNext(q.get('next'));
  if (q.has('key')) window.history.replaceState(window.history.state, '', `/login${next ? `?next=${encodeURIComponent(next)}` : ''}`);
  return { key: q.get('key'), next };
}

const why = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export function SessionProvider({ children }: { children: ReactNode }) {
  const [now, setNow] = useState<State>({ state: 'looking' });
  const [moved, setMoved] = useState(false);
  const round = useRef(0);
  const going = useRef(false);
  const next = useRef<string | null>(null);
  const queries = useQueryClient();

  const refused = useCallback((what: 'key' | 'tenant') => {
    // While this tab itself goes to another one, its last questions are refused too.
    if (what === 'tenant') return going.current ? undefined : setMoved(true);
    // The key was changed on the server, or the cookie is too old.
    setNow((s) => (s.state === 'in' ? { state: 'out', why: t('Your key has changed. Sign in again.'), address: s.api.base } : s));
  }, []);

  // `secret` is TENANTS_KEY, which only a phone keeps. In a browser a cookie says who is the admin.
  const { enter, openWith, toList } = useMemo(() => {
    const enter = async (base: string, key: string | null, secret: string | null = null, start: Start = null): Promise<void> => {
      const project = await new Api(base, key).get<Project>('');
      if (typeof project?.api_token !== 'string') throw new ApiError(t("This isn't Bloodstat."), 404);
      const n = round.current += 1;
      const admin = !!(secret || project.admin);
      // An answer to somebody who was open before says nothing about this one.
      const mine = (what: 'key' | 'tenant') => {
        if (n !== round.current) return;
        if (what === 'key' && admin) void toList(base, secret).catch(() => refused('key'));
        else refused(what);
      };
      queries.clear();
      setMoved(false);
      setNow({ state: 'in', api: new Api(base, key, mine, project.tenant_id), project, admin: admin ? new Api(base, secret, () => { if (n === round.current) refused('key'); }) : null, start, round: n, next: next.current });
      next.current = null;
      if (WEB) await save('admin', admin ? 'yes' : null);
    };
    /** With TENANTS_KEY a phone gets the key of the tenant, and a browser gets cookies. */
    const openWith = async (admin: Api, secret: string | null, id: string | null, start: Start): Promise<void> => {
      if (going.current) return;
      going.current = true;
      try {
        const { key = null } = await admin.send<{ key?: string }>('POST', '/v1/open', { id });
        await enter(admin.base, key, secret, start);
        if (!WEB) await Promise.all([save('address', admin.base), save('key', key), save('admin', secret)]);
      } finally {
        going.current = false;
      }
    };
    /** The tenant that was open is gone, and the admin still is one. */
    const toList = (base: string, secret: string | null) => openWith(new Api(base, secret), secret, null, 'list');
    return { enter, openWith, toList };
  }, [queries, refused]);

  const signIn = useCallback(async (address: string, given: string): Promise<string | null> => {
    const key = given.trim();
    try {
      if (WEB) {
        // Bloodstat answers with a cookie that scripts can't read, and goes on to the address in `next`.
        const r = await fetch('/login?next=/api/projects/1/', {
          method: 'POST', credentials: 'same-origin', body: `key=${encodeURIComponent(key)}`,
          headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        });
        if (r.ok && !(r.headers.get('content-type') ?? '').includes('json')) {
          return new URL(r.url).pathname === '/login' ? t("That isn't the key.") : t('Bloodstat is not at this address.');
        }
        await enter('', null, null, 'login');
        return null;
      }
      const at = readAddress(address);
      if (!at) return t("I can't read that address. Write it as https://stats.yourcompany.com.");
      const real = key || at.key;
      if (!real) return t('The key is missing. It starts with key_.');
      try {
        await enter(at.base, real);
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 401)) throw e;
        // It opens no Bloodstat, but it can be the key for all tenants.
        return await openWith(new Api(at.base, real), real, null, 'login').then(() => null, () => t("That isn't the key."));
      }
      await Promise.all([save('address', at.base), save('key', real), save('admin', null)]);
      return null;
    } catch (e) {
      return e instanceof ApiError && e.status === 401 ? t("That isn't the key.") : why(e);
    }
  }, [enter, openWith]);

  useEffect(() => {
    void (async () => {
      const link = takeLink();
      next.current = link.next;
      if (link.key) {
        const wrong = await signIn('', link.key);
        if (wrong) setNow({ state: 'out', why: wrong, address: '' });
        return;
      }
      const [address, key, admin] = await Promise.all([WEB ? '' : load('address'), WEB ? null : load('key'), load('admin')]);
      const secret = WEB ? null : admin;
      if (!WEB && !(address && key)) return setNow({ state: 'out', why: null, address: address ?? '' });
      try {
        await enter(address ?? '', key, secret).catch((e: unknown) => {
          if (admin && e instanceof ApiError && e.status === 401) return toList(address ?? '', secret).catch(() => { throw e; });
          throw e;
        });
      } catch (e) {
        // Nobody has signed in yet, which is no mistake.
        const quiet = WEB && e instanceof ApiError && e.status === 401;
        setNow({ state: 'out', why: quiet ? null : why(e), address: address ?? '' });
      }
    })();
  }, [enter, toList, signIn]);

  const signOut = useCallback(async () => {
    const address = now.state === 'in' ? now.api.base : '';
    if (WEB) await fetch('/logout', { credentials: 'same-origin' }).catch(() => {});
    else await save('key', null);
    await save('admin', null);
    queries.clear();
    setMoved(false);
    setNow({ state: 'out', why: null, address });
  }, [now, queries]);

  const open = useCallback(async (id: string | null, start: Start = 'overview') => {
    if (now.state !== 'in' || !now.admin) return;
    await openWith(now.admin, WEB ? null : await load('admin'), id, start);
  }, [now, openWith]);

  const renamed = useCallback((name: string) => setNow((s) => (s.state === 'in' ? { ...s, project: { ...s.project, name } } : s)), []);

  const settle = useCallback(async (back: boolean) => {
    if (now.state !== 'in') return;
    if (!back || !now.admin) return enter('', null, null, 'overview');
    // Everything that was open here stays, also what somebody was writing.
    await now.admin.send('POST', '/v1/open', { id: now.project.tenant_id ?? null });
    setMoved(false);
    await queries.invalidateQueries();
  }, [now, enter, queries]);

  const value = useMemo(() => ({ now, signIn, signOut, open, renamed, moved, settle }), [now, signIn, signOut, open, renamed, moved, settle]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSession(): Session {
  const s = useContext(Context);
  if (!s) throw new Error('useSession needs a SessionProvider above it.');
  return s;
}

/** For everything behind the login. */
export function useBloodstat(): In {
  const { now } = useSession();
  if (now.state !== 'in') throw new Error('Nobody is signed in.');
  return now;
}
