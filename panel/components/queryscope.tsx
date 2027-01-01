import { useMemo, type ReactNode } from 'react';
import { useView } from '@/lib/data.tsx';
import { t } from '@/lib/i18n.ts';
import { useParams } from '@/lib/params.ts';
import { queryFields, VALUES_ONLY } from '@/lib/queries.ts';
import { useBloodstat } from '@/lib/session.tsx';
import { filterParams, readQuery, type Rule } from '@/lib/table.ts';
import { readSince, SINCE, sinceSpan, type Since, type Span } from '@/lib/time.ts';
import { useFilterBox } from './filters.tsx';
import { Segments } from './segments.tsx';

const VALUES = { table: 'events', only: VALUES_ONLY } as const;

/** What the pages about queries are about. Here the time stands in the address too, so that a link shows the same to somebody else. */
export function useSince(): { since: Since; span: Span; tabs: ReactNode } {
  const { one, set } = useParams();
  const { now } = useView();
  const { project } = useBloodstat();
  const since = readSince(one('since'));
  const span = useMemo(() => sinceSpan(since, now, project.timezone), [since, now, project.timezone]);
  const tabs = <Segments of={SINCE.map((s) => ({ id: s.id, label: t(s.short) }))} value={since} onPick={(s) => set({ since: s, page: undefined })} label={t('Time')} width={320} />;
  return { since, span, tabs };
}

export interface QueryScope {
  rules: Rule[]; any: boolean;
  /** Shows only what has this value, next to the filters that are on already. */
  only: (column: string, value: string) => void;
  button: ReactNode; box: ReactNode;
}

/** The filters of all three lists. They stand in the address. */
export function useQueryScope(): QueryScope {
  const { one, many, set } = useParams();
  const kept = JSON.stringify([many('f'), one('join')]);
  const { rules, any } = useMemo(() => {
    const [f, join] = JSON.parse(kept) as [string[], string];
    return readQuery((name) => (name === 'join' ? join : ''), (name) => (name === 'f' ? f : []));
  }, [kept]);
  const fields = queryFields(t);
  const change = (next: Rule[], or: boolean) => set({ ...filterParams(next, or), page: undefined });
  const { button, box } = useFilterBox({ fields, rules, any, source: VALUES, onChange: change });
  const only = (column: string, value: string) => change([...rules.filter((r) => r.column !== column), { column, op: 'in', values: [value] }], false);
  return { rules, any, only, button, box };
}
