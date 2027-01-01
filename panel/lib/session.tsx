import { useQueryClient } from '@tanstack/react-query';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import { Api, ApiError, readAddress, type Project } from './api.ts';
import { t } from './i18n.ts';
import { load, save } from './storage.ts';

const WEB = Platform.OS === 'web';

interface In { state: 'in'; api: Api; project: Project }
type State = { state: 'looking' } | { state: 'out'; why: string | null; address: string } | In;

interface Session {
  now: State;
  /** Returns what is wrong, or null. In a browser the address is always that of the page. */
  signIn: (address: string, key: string) => Promise<string | null>;
  signOut: () => Promise<void>;
}

const Context = createContext<Session | null>(null);

const why = (e: unknown): string => (e instanceof Error ? e.message : String(e));

export function SessionProvider({ children }: { children: ReactNode }) {
  const [now, setNow] = useState<State>({ state: 'looking' });
  const queries = useQueryClient();

  // The key was changed on the server, or the cookie is too old.
  const refused = useCallback(() => {
    setNow((s) => (s.state === 'in' ? { state: 'out', why: t('Your key has changed. Sign in again.'), address: s.api.base } : s));
  }, []);

  const enter = useCallback(async (base: string, key: string | null) => {
    const api = new Api(base, key, refused);
    const project = await api.get<Project>('');
    if (typeof project?.api_token !== 'string') throw new ApiError(t("This isn't Bloodstat."), 404);
    queries.clear();
    setNow({ state: 'in', api, project });
  }, [queries, refused]);

  useEffect(() => {
    void (async () => {
      const [address, key] = WEB ? ['', null] : await Promise.all([load('address'), load('key')]);
      if (!WEB && !(address && key)) return setNow({ state: 'out', why: null, address: address ?? '' });
      try {
        await enter(address ?? '', key);
      } catch (e) {
        // Nobody has signed in yet, which is no mistake.
        const quiet = WEB && e instanceof ApiError && e.status === 401;
        setNow({ state: 'out', why: quiet ? null : why(e), address: address ?? '' });
      }
    })();
  }, [enter]);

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
        await enter('', null);
        return null;
      }
      const at = readAddress(address);
      if (!at) return t("I can't read that address. Write it as https://stats.yourcompany.com.");
      const real = key || at.key;
      if (!real) return t('The key is missing. It starts with key_.');
      await enter(at.base, real);
      await Promise.all([save('address', at.base), save('key', real)]);
      return null;
    } catch (e) {
      return e instanceof ApiError && e.status === 401 ? t("That isn't the key.") : why(e);
    }
  }, [enter]);

  const signOut = useCallback(async () => {
    const address = now.state === 'in' ? now.api.base : '';
    if (WEB) await fetch('/logout', { credentials: 'same-origin' }).catch(() => {});
    else await save('key', null);
    queries.clear();
    setNow({ state: 'out', why: null, address });
  }, [now, queries]);

  const value = useMemo(() => ({ now, signIn, signOut }), [now, signIn, signOut]);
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
