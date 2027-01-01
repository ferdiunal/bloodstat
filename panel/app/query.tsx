import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { CodeBlock } from 'panelui-native/components/code-block';
import { Text } from 'panelui-native/primitives/text';
import { useMemo } from 'react';
import { View } from 'react-native';
import { TableView } from '@/components/answers.tsx';
import { TimeChart } from '@/components/charts.tsx';
import { useCopy } from '@/components/copy.ts';
import { useClock } from '@/components/events.tsx';
import { Bars, Figure } from '@/components/lists.tsx';
import { Actions, Answer, Columns, Gone, Nothing, Page, Section } from '@/components/page.tsx';
import { useSince } from '@/components/queryscope.tsx';
import { nameOfQuery } from '@/components/querytabs.tsx';
import { SourceCard } from '@/components/sourcecard.tsx';
import type { Table } from '@/lib/api.ts';
import { useSql } from '@/lib/data.tsx';
import { millis, pointName, pretty, short, show } from '@/lib/format.ts';
import { t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { useParams } from '@/lib/params.ts';
import { queryHeadSql, queryPlacesSql, querySourcesSql, queryStoresSql, queryTimesWhere, queryVersionsSql, slowestSql, TIMES } from '@/lib/queries.ts';
import { fillPoints, periods, pointsSql } from '@/lib/sql.ts';

/** What a query is and where it stands is known for longer than somebody looks back for its numbers. */
const LONG = 'timestamp > now() - INTERVAL 90 DAY';
const text = (x: unknown): string | null => (x === null || x === undefined || x === '' ? null : String(x));

/** Everything about one query: where it stands, how it does, who asks it and what it says. */
export default function QueryPage() {
  const id = useParams().one('id');
  const router = useRouter();
  const clock = useClock();
  const copy = useCopy();
  const { since, span, tabs } = useSince();
  const time = periods(span).time;
  const on = { enabled: !!id };
  const what = useSql(queryHeadSql(id, LONG), on);
  const places = useSql(querySourcesSql(id, LONG), on);
  const head = useSql(queryHeadSql(id, time), on);
  const points = useSql(pointsSql(span, TIMES, queryTimesWhere(id, time)), on);
  const versions = useSql(queryVersionsSql(id, LONG), on);
  const from = useSql(queryPlacesSql(id, time), on);
  const stores = useSql(queryStoresSql(id, time), on);
  const slow = useSql(slowestSql(id, time), on);
  const times = useMemo(() => Array.from({ length: span.points }, (_, i) => span.start + i * span.step), [span]);
  const curves = useMemo(() => [
    { key: 'p50', name: t('half of them'), data: fillPoints(span, points.data?.rows ?? [], 1), colour: 1 as const },
    { key: 'p95', name: t('95% of them'), data: fillPoints(span, points.data?.rows ?? [], 2), colour: 2 as const },
  ], [span, points.data]);
  const sources = useMemo(() => (places.data?.rows ?? []).map((r) => ({ source: String(r[0]), version: text(r[1]), last: Number(r[2]) })), [places.data]);
  const back = { title: t('Queries'), href: '/queries' };
  const known = what.data?.rows[0];
  if (!id || (known && Number(known[14] ?? 0) === 0)) return <Gone title={t("This query isn't here")} back={back} />;
  const name = text(known?.[0]);
  const statement = text(known?.[1]);
  const n = (i: number) => Number(head.data?.rows[0]?.[i] ?? 0);
  const placeOf = (r: unknown[], at: number): string => text(r[at]) ?? ([text(r[at + 1]), text(r[at + 2])].filter(Boolean).join(' ') || t('(none)'));
  const versionTable: Table | null = versions.data ? {
    ...versions.data, columns: [t('Version'), t('First seen'), t('Calls'), t('Half of them within'), t('95% within'), t('In one request')],
    rows: versions.data.rows.map((r) => [r[0], clock(Number(r[1])), r[2], millis(Number(r[3])), millis(Number(r[4])), Math.round(Number(r[5]) * 10) / 10]),
  } : null;
  const slowTable: Table | null = slow.data ? {
    ...slow.data, columns: [t('When'), t('Took'), t('Store'), t('Where from'), t('Version')],
    rows: slow.data.rows.map((r) => [clock(Number(r[1]), true), millis(Number(r[2])), r[3], placeOf(r, 4), r[7]]),
  } : null;
  return (
    <Page title={known ? nameOfQuery({ name, statement }) : t('Query')} back={back} about={known ? [text(known[3]), text(known[2])].filter(Boolean).join(', ') || ' ' : ' '} actions={<Actions>{tabs}</Actions>}>
      <Answer of={places} height={120}>{() => <SourceCard name={name} sources={sources} />}</Answer>
      <Answer of={head} height={320}>
        {() => (n(5) === 0 ? <Section><Nothing title={n(14) ? t('Only in turns without work') : t('Nothing in this period')}>{n(14) ? t('A job asks this when it looks for work and finds none. Such a turn is sent once in a while to show what it does, and counts nowhere.') : undefined}</Nothing></Section> : (
          <View className="gap-4">
            <Section>
              <View className="flex-row flex-wrap gap-x-10 gap-y-4">
                <Figure value={short(n(5))} name={t('calls')} /><Figure value={millis(n(6))} name={t('in all')} /><Figure value={millis(n(7))} name={t('half of them within')} /><Figure value={millis(n(8))} name={t('95% within')} />
                <Figure value={millis(n(9))} name={t('longest')} /><Figure value={show(Math.round(n(10) * 10) / 10)} name={t('in one request')} /><Figure value={n(12) > 0 ? pretty(n(11)) : '–'} name={t('failed')} />
              </View>
              {n(10) >= 5 ? <Text size="sm" muted>{t('One request or job asks it {n} times on average. It may stand inside a loop, and could ask for everything at once.', { n: show(Math.round(n(10) * 10) / 10) })}</Text> : null}
            </Section>
            <Section title={t('How long it takes')} about={fillPoints(span, points.data?.rows ?? [], 4).includes(0) ? t('Where the line is at zero, nothing was asked.') : undefined}>
              <Answer of={points} height={220}>{() => <TimeChart height={220} curves={curves} times={times} nameOf={(at) => pointName(at, span.step)} whole={false} format={millis} open label={t('Time of the query over time')} />}</Answer>
            </Section>
          </View>
        ))}
      </Answer>
      <Section title={t('In each version')} about={t('Whether a change made it faster. From the last 90 days.')}>
        <Answer of={versions} height={120} isEmpty={(x) => x.rows.length === 0}>{() => (versionTable ? <TableView table={versionTable} /> : null)}</Answer>
      </Section>
      <Columns min={340}>
        <Section title={t('Where it comes from')}>
          <Answer of={from} height={160} isEmpty={(x) => x.rows.length === 0}>
            {(x) => <Bars bars={x.rows.map((r, i) => ({ id: String(i), name: placeOf(r, 0), about: t('95% within {ms}', { ms: millis(Number(r[4])) }), value: Number(r[3]), shown: pretty(Number(r[3])) }))} />}
          </Answer>
        </Section>
        <Section title={t('Stores')}>
          <Answer of={stores} height={160} isEmpty={(x) => x.rows.length === 0}>
            {(x) => <Bars bars={x.rows.map((r, i) => ({ id: String(i), name: text(r[0]) ?? t('(none)'), about: t('95% within {ms}', { ms: millis(Number(r[2])) }), value: Number(r[1]), shown: pretty(Number(r[1])) }))} />}
          </Answer>
        </Section>
      </Columns>
      <Section title={t('The slowest calls')}>
        <Answer of={slow} height={300} isEmpty={(x) => x.rows.length === 0}>{(x) => (slowTable ? <TableView table={slowTable} onOpen={(i) => router.push(pageOf('/request', String(x.rows[i]![0]), { since }) as never)} /> : null)}</Answer>
      </Section>
      {statement ? (
        <Section title="SQL" about={known?.[13] === 'true' ? t('It was too long to be sent as a whole.') : t('The values are left out.')} action={<Button size="sm" variant="outline" onPress={() => copy(statement, t('The SQL is copied'))}>{t('Copy the SQL')}</Button>}>
          <CodeBlock language="sql" code={statement} />
        </Section>
      ) : null}
    </Page>
  );
}
