import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { useView } from './data.tsx';
import { filterParams, readQuery, writeSort, type Params, type Query, type Rule, type Sort } from './table.ts';
import { RANGES, type RangeName } from './time.ts';

const list = (x: string | string[] | undefined): string[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]).filter(Boolean);

/** What is behind the question mark of the address, so that somebody can keep a link to what they see. */
export function useParams(): { one: (name: string) => string; many: (name: string) => string[]; set: (p: Params) => void } {
  const params = useLocalSearchParams<Record<string, string | string[]>>();
  const router = useRouter();
  const { setRange } = useView();
  const range = list(params.range)[0];
  // A link can say which time it is about. From then on the tabs say it.
  useEffect(() => {
    if (!range) return;
    if (RANGES.some((r) => r.id === range)) setRange(range as RangeName);
    router.setParams({ range: undefined } as never);
  }, [range, setRange, router]);
  const set = useCallback((p: Params) => router.setParams(p as never), [router]);
  return { one: (name) => list(params[name])[0] ?? '', many: (name) => list(params[name]), set };
}

export interface TableState {
  query: Query;
  setRules: (rules: Rule[], any: boolean) => void;
  setSort: (sort: Sort[]) => void;
  setFind: (text: string) => void;
  setPage: (page: number) => void;
  setSize: (size: number) => void;
}

/** The same for the second table of a page, which has no place in the address. */
export function useOwnTable(size = 10): TableState {
  const [query, setQuery] = useState<Query>({ rules: [], any: false, sort: [], page: 1, size, find: '' });
  return useMemo(() => {
    const change = (next: Partial<Query>) => setQuery((q) => ({ ...q, page: 1, ...next }));
    return {
      query,
      setRules: (rules, any) => change({ rules, any }), setSort: (sort) => change({ sort }), setFind: (find) => change({ find }),
      setPage: (page) => change({ page }), setSize: (next) => change({ size: next }),
    };
  }, [query]);
}

/** A table on a page that has the filters itself, for everything on it. */
export function withoutRules(state: TableState): TableState {
  return { ...state, query: { ...state.query, rules: [], any: false } };
}

/** The filters, the order and the page of a table. All of it stands in the address. Whatever changes, the first page comes
 *  after it. */
export function useTable(size = 25): TableState {
  const { one, many, set } = useParams();
  // Links to Bloodstat's own lists, from before the panel. They become filters.
  const [event, person, find] = [one('event'), one('person'), one('find')];
  useEffect(() => {
    if (!event && !person && !find) return;
    const rules: Rule[] = [...(event ? [{ column: 'event', op: 'in' as const, values: [event] }] : []), ...(person ? [{ column: 'distinct_id', op: 'in' as const, values: [person] }] : [])];
    set({ ...(rules.length ? filterParams(rules, false) : {}), ...(find ? { q: find } : {}), event: undefined, person: undefined, find: undefined });
  }, [event, person, find, set]);
  const all = JSON.stringify([many('f'), one('join'), many('sort'), one('page'), one('size'), one('q')]);
  const query = useMemo(() => {
    const [f, join, sort, page, per, q] = JSON.parse(all) as [string[], string, string[], string, string, string];
    const single: Record<string, string> = { join, page, size: per, q };
    return readQuery((name) => single[name] ?? '', (name) => (name === 'f' ? f : sort), size);
  }, [all, size]);
  return useMemo(() => ({
    query,
    setRules: (rules, any) => set({ ...filterParams(rules, any), page: undefined }),
    setSort: (next) => set({ sort: next.length ? next.map(writeSort) : undefined, page: undefined }),
    setFind: (text) => set({ q: text || undefined, page: undefined }),
    setPage: (page) => set({ page: page > 1 ? String(page) : undefined }),
    setSize: (next) => set({ size: next === size ? undefined : String(next), page: undefined }),
  }), [query, set, size]);
}
