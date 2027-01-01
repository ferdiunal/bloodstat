import { keepPreviousData, useQuery, useQueryClient, type UseQueryResult } from '@tanstack/react-query';
import { useIsFocused } from 'expo-router';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import type { Api, Table } from './api.ts';
import { useBloodstat } from './session.tsx';
import type { Params } from './table.ts';
import { spanOf, type RangeName, type Span } from './time.ts';

interface View {
  range: RangeName;
  setRange: (r: RangeName) => void;
  /** The filters of the page that was open last, so that the next one can begin with them. They are in its address. */
  kept: () => Params;
  keep: (p: Params) => void;
  /** The moment up to which the pages count. It moves on once a minute, so that not every question is a new one. */
  now: number;
  refresh: () => Promise<void>;
}

const Context = createContext<View | null>(null);

/** What all pages have in common: the time they are about. */
export function ViewProvider({ children }: { children: ReactNode }) {
  const [range, setRange] = useState<RangeName>('30d');
  const [now, setNow] = useState(() => Date.now());
  const queries = useQueryClient();

  useEffect(() => {
    const tick = () => { if (AppState.currentState !== 'background') setNow(Date.now()); };
    const timer = setInterval(tick, 60_000);
    const back = AppState.addEventListener('change', (s) => { if (s === 'active') setNow((n) => (Date.now() - n > 60_000 ? Date.now() : n)); });
    return () => { clearInterval(timer); back.remove(); };
  }, []);

  const last = useRef<Params>({});
  const kept = useCallback(() => last.current, []);
  const keep = useCallback((p: Params) => { last.current = p; }, []);

  const refresh = useCallback(async () => {
    setNow(Date.now());
    await queries.invalidateQueries({ refetchType: 'active' });
  }, [queries]);

  const value = useMemo(() => ({ range, setRange, kept, keep, now, refresh }), [range, kept, keep, now, refresh]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useView(): View {
  const v = useContext(Context);
  if (!v) throw new Error('useView needs a ViewProvider above it.');
  return v;
}

interface Options { enabled?: boolean; every?: number; keep?: boolean }

/** Pages that are open behind another one stay, and shouldn't ask along. */
const Shown = createContext(true);

export function PageFocus({ children }: { children: ReactNode }) {
  return <Shown.Provider value={useIsFocused()}>{children}</Shown.Provider>;
}

/** Asks Bloodstat. `key` names the question, and the answer before it stays until the new one is there. */
export function useAsk<T>(key: readonly unknown[], ask: (api: Api, signal: AbortSignal) => Promise<T>, { enabled = true, every, keep = true }: Options = {}): UseQueryResult<T> {
  const { api } = useBloodstat();
  const shown = useContext(Shown);
  return useQuery({
    queryKey: [api.base, api.tenant, ...key],
    queryFn: ({ signal }) => ask(api, signal),
    enabled,
    subscribed: shown,
    refetchInterval: every,
    placeholderData: keep ? keepPreviousData : undefined,
  });
}

export const useSql = (sql: string, options?: Options): UseQueryResult<Table> => useAsk(['sql', sql], (api, signal) => api.sql(sql, signal), options);

/** The span that somebody chose, in the time zone of the server. */
export function useSpan(): Span {
  const { range, now } = useView();
  const { project } = useBloodstat();
  const first = useSql('SELECT min(toUnixTimestamp64Milli(timestamp)) FROM events', { enabled: range === 'all' });
  const oldest = Number(first.data?.rows[0]?.[0]) || now;
  return useMemo(() => spanOf(range, now, project.timezone, oldest), [range, now, project.timezone, oldest]);
}
