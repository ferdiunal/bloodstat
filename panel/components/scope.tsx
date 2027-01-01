import { Text } from 'panelui-native/primitives/text';
import { useIsFocused } from 'expo-router';
import { useEffect, useMemo, type ReactNode } from 'react';
import { useView } from '@/lib/data.tsx';
import { t } from '@/lib/i18n.ts';
import { askWith, isAskable } from '@/lib/insights.ts';
import { useParams } from '@/lib/params.ts';
import { useBloodstat } from '@/lib/session.tsx';
import { filterParams, isWhole, readQuery, type Rule } from '@/lib/table.ts';
import { EVENTS, rulesSql } from '@/lib/where.ts';
import { useEventFields } from './fields.ts';
import { fieldOf, useFilterBox } from './filters.tsx';

export interface Scope {
  rules: Rule[]; any: boolean;
  /** The filters as a condition in SQL, or nothing. */
  sql: string;
  /** The filters as a part of a question, for the pages that ask Bloodstat's own ones. */
  ask: ReturnType<typeof askWith>;
  /** Filters by one value, or stops doing so. */
  toggle: (column: string, value: string | null) => void;
  isOn: (column: string, value: string | null) => boolean;
  button: ReactNode; box: ReactNode;
}

/** Keeps the filters of this page for the next one that somebody goes to. */
export function useKept(rules: Rule[], any: boolean): void {
  const { keep } = useView();
  const shown = useIsFocused();
  useEffect(() => { if (shown) keep(filterParams(rules, any)); }, [shown, keep, rules, any]);
}

/** What a page with charts is about, apart from the time. It stands in the address. `askable`: for Bloodstat's own
 *  questions, which can't be about everything. */
export function useScope(askable = false): Scope {
  const { one, many, set } = useParams();
  const { project } = useBloodstat();
  const fields = useEventFields(askable);
  const text = JSON.stringify([many('f'), one('join')]);
  const { rules, any } = useMemo(() => {
    const [f, join] = JSON.parse(text) as [string[], string];
    return readQuery((name) => (name === 'join' ? join : ''), (name) => (name === 'f' ? f : []));
  }, [text]);
  useKept(rules, any);
  const sql = useMemo(() => rulesSql(rules, any, { own: EVENTS, zone: project.timezone, kindOf: (id) => fieldOf(fields, id).kind }), [rules, any, fields, project.timezone]);
  const ask = useMemo(() => askWith(rules, any, (id) => fieldOf(fields, id).kind), [rules, any, fields]);
  const change = (next: Rule[], or: boolean) => set(filterParams(next, or));
  const left = askable ? rules.filter((r) => isWhole(r) && !isAskable(r)) : [];
  const { button, box } = useFilterBox({
    fields, rules, any, source: { table: 'events' }, onChange: change,
    note: left.length ? <Text size="sm" muted>{t("This page can't filter by {fields}. It leaves that out.", { fields: left.map((r) => fieldOf(fields, r.column).title).join(', ') })}</Text> : null,
  });
  const isOn = (column: string, value: string | null) => rules.some((r) => r.column === column && (value === null ? r.op === 'empty' : (r.op === 'is' || r.op === 'in') && r.values.includes(value)));
  const toggle = (column: string, value: string | null) => {
    if (isOn(column, value)) {
      // Of several values only this one goes.
      change(rules.flatMap((r): Rule[] => {
        if (r.column !== column || !(value === null ? r.op === 'empty' : (r.op === 'is' || r.op === 'in') && r.values.includes(value))) return [r];
        const rest = r.values.filter((v) => v !== value);
        return rest.length ? [{ ...r, values: rest }] : [];
      }), any);
      return;
    }
    // Two values of the same property never fit together, so the new one takes the place of the old one.
    const others = any ? rules : rules.filter((r) => r.column !== column || !['is', 'in', 'empty'].includes(r.op));
    change([...others, value === null ? { column, op: 'empty', values: [] } : { column, op: 'in', values: [value] }], any);
  };
  return { rules, any, sql, ask, toggle, isOn, button, box };
}
