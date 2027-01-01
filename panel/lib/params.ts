import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect } from 'react';
import { useView } from './data.tsx';
import { RANGES, type RangeName } from './time.ts';

const list = (x: string | string[] | undefined): string[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]).filter(Boolean);

/** What is behind the question mark of the address, so that somebody can keep a link to what they see. */
export function useParams(): { one: (name: string) => string; many: (name: string) => string[]; set: (p: Record<string, string | string[] | undefined>) => void } {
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
  const set = useCallback((p: Record<string, string | string[] | undefined>) => router.setParams(p as never), [router]);
  return { one: (name) => list(params[name])[0] ?? '', many: (name) => list(params[name]), set };
}
