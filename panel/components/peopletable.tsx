import { useRouter } from 'expo-router';
import { Avatar } from 'panelui-native/components/avatar';
import { Text } from 'panelui-native/primitives/text';
import { useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSql } from '@/lib/data.tsx';
import { ago, counted, keyName, show, valueName } from '@/lib/format.ts';
import { m, t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { useTable } from '@/lib/params.ts';
import { useBloodstat } from '@/lib/session.tsx';
import type { Field } from '@/lib/table.ts';
import { findPeopleSql, PEOPLE, peopleSql, rulesSql } from '@/lib/where.ts';
import { shortId, useClock } from './events.tsx';
import { usePersonFields } from './fields.ts';
import { fieldOf } from './filters.tsx';
import { Row } from './lists.tsx';
import { initials } from './people.ts';
import { Ago, DataTable, type Col } from './table.tsx';

interface PersonLine { id: number; distinctId: string; name: string | null; email: string | null; events: number; first: number; last: number; more: unknown[] }

const text = (x: unknown): string | null => (x === null || x === undefined || x === '' ? null : String(x));
const readPerson = (r: unknown[]): PersonLine => ({ id: Number(r[0]), distinctId: String(r[1]), name: text(r[2]), email: text(r[3]), events: Number(r[4]), first: Number(r[5]), last: Number(r[6]), more: r.slice(7) });
const titleOf = (p: PersonLine): string => p.name ?? p.email ?? shortId(p.distinctId);

const THERE = ['person.name', 'person.email', 'events', 'created_at', 'last_seen', 'distinct_id'];

/** Everybody, or those who fit `only`, which is a condition in SQL. */
export function PeopleTable({ name, only = '', empty }: { name: string; only?: string; empty: ReactNode }) {
  const state = useTable();
  const { query } = state;
  const router = useRouter();
  const clock = useClock();
  const { project } = useBloodstat();
  const properties = usePersonFields();
  const [ids, setIds] = useState<string[]>(THERE);
  const more = useMemo(() => ids.filter((id) => !THERE.includes(id)), [ids]);
  const fields = useMemo<Field[]>(() => [
    { id: 'last_seen', kind: 'date', title: keyName('last_seen') }, { id: 'created_at', kind: 'date', title: keyName('created_at') }, { id: 'events', kind: 'number', title: keyName('events') },
    { id: 'person.name', kind: 'text', title: keyName('person.name'), first: 'has' }, { id: 'person.email', kind: 'text', title: keyName('person.email'), first: 'has' }, { id: 'distinct_id', kind: 'text', title: keyName('distinct_id'), first: 'has' },
    ...properties.filter((f) => !THERE.includes(f.id)),
  ], [properties]);
  const where = useMemo(
    () => [only, findPeopleSql(query.find), rulesSql(query.rules, query.any, { own: PEOPLE, zone: project.timezone, kindOf: (id) => fieldOf(fields, id).kind })].filter(Boolean).join(' AND '),
    [only, query.find, query.rules, query.any, project.timezone, fields]);
  const list = useSql(peopleSql({ where, sort: query.sort, more, size: query.size, page: query.page }));
  const count = useSql(`SELECT count() FROM persons${where ? ` WHERE ${where}` : ''}`);
  const people = useMemo(() => list.data?.rows.map(readPerson), [list.data]);
  const source = useMemo(() => ({ table: 'persons' as const, only }), [only]);

  const field = (id: string, rest: Partial<Col<PersonLine>>): Col<PersonLine> => ({ ...fieldOf(fields, id), ...rest });
  const cols: Col<PersonLine>[] = [
    field('person.name', {
      main: true,
      cell: (p) => <View className="min-w-0 flex-row items-center gap-3"><Avatar size="sm" fallback={initials(titleOf(p))} /><Text size="sm" weight="medium" numberOfLines={1} className="min-w-0 shrink">{titleOf(p)}</Text></View>,
    }),
    field('person.email', { width: 260, value: (p) => p.email }),
    field('events', { width: 120, right: true, value: (p) => p.events }),
    field('created_at', { width: 170, cell: (p) => <Text size="sm" muted numberOfLines={1}>{clock(p.first)}</Text> }),
    field('last_seen', { width: 130, cell: (p) => <Ago at={p.last} /> }),
    field('distinct_id', { width: 300, off: true, value: (p) => p.distinctId }),
  ];
  const colOf = (f: Field): Col<PersonLine> => ({
    ...f, width: 180, right: f.kind === 'number',
    cell: (p) => { const v = p.more[more.indexOf(f.id)]; return v === null || v === undefined || v === '' ? <Text size="sm" muted>–</Text> : <Text size="sm" numberOfLines={1}>{typeof v === 'string' ? valueName(f.id, v) : show(v)}</Text>; },
  });
  const open = (p: PersonLine) => router.push(pageOf('/person', p.distinctId) as never);
  return (
    <DataTable<PersonLine>
      name={name} state={state} cols={cols} more={fields} colOf={colOf} onColumns={setIds} of={list} rows={people} served={{ total: count.data ? Number(count.data.rows[0]?.[0] ?? 0) : undefined }}
      source={source} keyOf={(p) => String(p.id)} onOpen={open} search={t('Name, email or ID')} empty={empty}
      card={(p, last) => (
        <Row
          last={last} title={titleOf(p)} about={[counted(p.events, m('{n} event'), m('{n} events')), p.email !== titleOf(p) ? p.email : null].filter(Boolean).join(', ')} onPress={() => open(p)}
          start={<Avatar size="sm" fallback={initials(titleOf(p))} />} end={<Text size="sm" muted>{ago(p.last, Date.now())}</Text>}
        />
      )}
    />
  );
}
