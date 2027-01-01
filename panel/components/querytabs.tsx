import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Text } from 'panelui-native/primitives/text';
import { useMemo, type ReactNode } from 'react';
import { View } from 'react-native';
import { useSql } from '@/lib/data.tsx';
import { counted, millis, pointName, pretty, short, show } from '@/lib/format.ts';
import { m, t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { useOwnTable, useParams, useTable, withoutRules } from '@/lib/params.ts';
import {
  idleSql, jobCountSql, jobRows, jobRunsSql, jobsSql, queriesSql, queryTotalsSql, readJobRun, readQueryRow, readRequest, readRoute, readTotals,
  requestCountSql, requestsSql, routesSql, shortSql, sideSql, TIMES, timesWhere, type Ask, type JobRow, type QueryRow, type RouteRow, type RunRow, type Side,
} from '@/lib/queries.ts';
import { shortSource } from '@/lib/source.ts';
import { fillPoints, periods, pointsSql } from '@/lib/sql.ts';
import type { Rule } from '@/lib/table.ts';
import type { Span } from '@/lib/time.ts';
import { StatusBadge } from './answers.tsx';
import { TimeChart } from './charts.tsx';
import { useClock } from './events.tsx';
import { Figure, Row } from './lists.tsx';
import { Answer, Nothing, Section } from './page.tsx';
import { Segments } from './segments.tsx';
import { Ago, DataTable, type Col } from './table.tsx';

export interface TabProps {
  span: Span; since: string; rules: Rule[]; any: boolean;
  /** Shows only what has this value. */
  only: (column: string, value: string) => void;
}

const LOOKS = [{ id: 'time', label: m('Took') }, { id: 'calls', label: m('Calls') }] as const;

function useAskFor(side: Side, { span, rules, any }: TabProps): { time: string; filter: string } {
  const time = periods(span).time;
  return useMemo(() => ({ time, filter: sideSql(side, rules, any, time, span.zone) }), [side, rules, any, time, span.zone]);
}

/** How many ms, in words. Nothing if there was nothing to measure. */
const ms = (n: number | null): ReactNode => (n === null ? <Text size="sm" muted>–</Text> : <Text size="sm" className="tabular-nums">{millis(n)}</Text>);
const bad = (n: number | null): ReactNode => (n === null ? <Text size="sm" muted>–</Text> : <Text size="sm" className={`tabular-nums ${n > 0 ? 'text-destructive-foreground' : ''}`}>{pretty(n)}</Text>);

/** Nothing came, or nothing fits. If nothing ever came, it helps to know what the page waits for. */
function Missing({ filtered, event }: { filtered: boolean; event: string }) {
  return filtered ? <Nothing title={t('Nothing fits')} /> : <Nothing title={t('Nothing in this period')}>{t('This list shows the events called {event}. Your server has to send them.', { event })}</Nothing>;
}

/** What a query is called. What the database is told around the queries has no name, but a text. */
export const nameOfQuery = (q: { name: string | null; statement: string | null }): string => q.name ?? q.statement ?? t('(none)');

export function QueriesTab(props: TabProps) {
  const { span, since, rules, any } = props;
  const router = useRouter();
  const { one, set } = useParams();
  const table = useTable();
  const state = useMemo(() => withoutRules(table), [table]);
  const { query } = state;
  const plumbing = one('plumbing') === 'yes';
  const look = one('chart') === 'calls' ? 'calls' : 'time';
  const { time, filter } = useAskFor('queries', props);
  const ask: Ask = { time, filter, sort: query.sort, size: query.size, page: query.page, find: query.find, plumbing };
  const list = useSql(queriesSql(ask));
  const sums = useSql(queryTotalsSql(ask));
  const points = useSql(pointsSql(span, TIMES, timesWhere(ask)));
  const cut = useSql(shortSql(rules, any, time, span.zone));
  const rows = useMemo(() => list.data?.rows.map(readQueryRow), [list.data]);
  const all = useMemo(() => (sums.data ? readTotals(sums.data.rows[0]) : null), [sums.data]);
  const times = useMemo(() => Array.from({ length: span.points }, (_, i) => span.start + i * span.step), [span]);
  const curves = useMemo(() => {
    const line = (at: number) => fillPoints(span, points.data?.rows ?? [], at);
    return look === 'calls' ? [{ key: 'n', name: t('calls'), data: line(4), colour: 1 as const }]
      : [{ key: 'p50', name: t('half of them'), data: line(1), colour: 1 as const }, { key: 'p95', name: t('95% of them'), data: line(2), colour: 2 as const }, { key: 'p99', name: t('99% of them'), data: line(3), colour: 3 as const }];
  }, [span, points.data, look]);
  // Without a query there is no time that it took.
  const took = (n: number | undefined) => (all?.calls ? millis(n ?? 0) : '–');
  const quiet = look === 'time' && !!all?.calls && fillPoints(span, points.data?.rows ?? [], 4).includes(0);
  const go = (q: QueryRow) => router.push(pageOf('/query', q.id, { since }) as never);
  // What only a sample showed has no numbers.
  const of = (q: QueryRow, n: number) => (q.calls ? n : null);
  const cols: Col<QueryRow>[] = [
    {
      id: 'query', title: t('Query'), kind: 'text', main: true, plain: true,
      cell: (q) => <View className="min-w-0 shrink gap-0.5 py-1.5"><Text size="sm" weight="medium" numberOfLines={1}>{nameOfQuery(q)}</Text><Text size="sm" muted numberOfLines={1}>{[q.source ? shortSource(q.source) : t('Without a source'), q.calls ? '' : t('only in turns without work')].filter(Boolean).join(', ')}</Text></View>,
    },
    { id: 'calls', title: t('Calls'), kind: 'number', width: 80, right: true, value: (q) => q.calls },
    { id: 'total', title: t('In all'), kind: 'number', width: 100, right: true, cell: (q) => ms(of(q, q.total)) },
    { id: 'p95', title: t('95% within'), kind: 'number', width: 120, right: true, cell: (q) => ms(of(q, q.p95)) },
    { id: 'longest', title: t('Longest'), kind: 'number', width: 100, right: true, cell: (q) => ms(of(q, q.longest)) },
    { id: 'each', title: t('In one request'), kind: 'number', width: 120, right: true, cell: (q) => <Text size="sm" muted={!q.calls} weight={q.each >= 5 ? 'semibold' : 'normal'} className="tabular-nums">{q.calls ? show(Math.round(q.each * 10) / 10) : '–'}</Text> },
    { id: 'failed', title: t('Failed'), kind: 'number', width: 100, right: true, cell: (q) => bad(q.failed) },
    { id: 'last', title: t('Last seen'), kind: 'date', width: 130, off: true, cell: (q) => <Ago at={q.last} /> },
    { id: 'table', title: t('Table'), kind: 'text', width: 160, off: true, plain: true, value: (q) => q.table },
    { id: 'version', title: t('Version'), kind: 'text', width: 120, off: true, plain: true, value: (q) => q.version },
  ];
  const short95 = (q: QueryRow) => (!q.calls ? t('Only in turns without work, which count nowhere') : t('{calls}, 95% within {ms}', { calls: counted(q.calls, m('{n} call'), m('{n} calls')), ms: millis(q.p95) }));
  return (
    <View className="gap-4">
      <Section>
        <View className="flex-row flex-wrap gap-x-10 gap-y-4">
          <Figure value={short(all?.calls ?? 0)} name={t('calls')} /><Figure value={millis(all?.total ?? 0)} name={t('in all')} /><Figure value={took(all?.p50)} name={t('half of them within')} />
          <Figure value={took(all?.p95)} name={t('95% within')} /><Figure value={took(all?.p99)} name={t('99% within')} /><Figure value={all?.failed == null ? '–' : pretty(all.failed)} name={t('failed')} />
        </View>
      </Section>
      <Section title={look === 'calls' ? t('Calls') : t('How long queries take')} about={quiet ? t('Where the line is at zero, nothing was asked.') : undefined} action={<Segments of={LOOKS.map((l) => ({ id: l.id, label: t(l.label) }))} value={look} onPick={(id) => set({ chart: id === 'time' ? undefined : id })} label={t('What the chart shows')} width={200} />}>
        <Answer of={points} height={220}>
          {() => <TimeChart height={220} curves={curves} times={times} nameOf={(at) => pointName(at, span.step)} whole={look === 'calls'} format={look === 'calls' ? pretty : millis} open label={look === 'calls' ? t('Calls over time') : t('Time of the queries over time')} />}
        </Answer>
      </Section>
      <DataTable<QueryRow>
        name="queries" bare state={state} cols={cols} of={list} rows={rows} served={{ total: all?.queries }} keyOf={(q) => q.id} onOpen={go} search={t('Name, source or table')}
        empty={<Missing filtered={!!filter} event="db query" />}
        card={(q, last) => <Row title={nameOfQuery(q)} last={last} onPress={() => go(q)} about={`${short95(q)}\n${q.source ?? t('Without a source')}`} />}
      />
      {all && (all.hidden > 0 || plumbing) ? (
        <View className="flex-row flex-wrap items-center gap-3">
          <Text size="sm" muted className="shrink">
            {plumbing ? t('What has no name is shown too, such as BEGIN and COMMIT.') : t('Without a name, and hidden: {calls} such as BEGIN and COMMIT, {ms} in all.', { calls: counted(all.hidden, m('{n} call'), m('{n} calls')), ms: millis(all.hiddenMs) })}
          </Text>
          <Button size="sm" variant="ghost" onPress={() => set({ plumbing: plumbing ? undefined : 'yes', page: undefined })}>{plumbing ? t('Hide them') : t('Show them')}</Button>
        </View>
      ) : null}
      {Number(cut.data?.rows[0]?.[0] ?? 0) > 0 ? <Text size="sm" muted>{t('{turns} of background jobs came without their queries, so these numbers are a little too low.', { turns: counted(Number(cut.data!.rows[0]![0]), m('{n} turn'), m('{n} turns')) })}</Text> : null}
    </View>
  );
}

/** One request or one turn of a job after another. */
function RunsTable({ name, event, title, list, count, rows, state, filtered, since }: {
  name: string; event: string; title: string; list: ReturnType<typeof useSql>; count: number | undefined; rows: RunRow[] | undefined; state: ReturnType<typeof useTable>; filtered: boolean; since: string;
}) {
  const router = useRouter();
  const clock = useClock();
  const go = (r: RunRow) => router.push(pageOf('/request', r.trace, { since }) as never);
  const endOf = (r: RunRow): ReactNode => {
    const said = r.status !== null ? String(r.status) : r.sampled ? t('Nothing to do') : r.outcome === 'retried' && !r.failed ? t('Put off') : t(OUTCOMES[r.outcome ?? ''] ?? m('Worked'));
    return <StatusBadge tone={r.failed ? 'bad' : r.sampled || (r.outcome !== null && r.outcome !== 'succeeded') ? 'plain' : 'good'}>{r.failed && r.why ? r.why : said}</StatusBadge>;
  };
  const jobs = name === 'job-runs';
  const cols: Col<RunRow>[] = [
    { id: 'at', title: t('When'), kind: 'date', width: 120, main: true, cell: (r) => <Text size="sm" muted className="tabular-nums" numberOfLines={1}>{clock(r.at, true)}</Text> },
    { id: 'title', title, kind: 'text', plain: true, cell: (r) => <Text size="sm" weight="medium" numberOfLines={2}>{r.title}</Text> },
    { id: 'store', title: t('Store'), kind: 'text', width: 120, plain: true, value: (r) => r.store },
    { id: 'end', title: t('Outcome'), kind: 'text', width: 120, plain: true, cell: endOf },
    ...(jobs ? [{ id: 'wait', title: t('Waited'), kind: 'number' as const, width: 90, right: true, plain: true, cell: (r: RunRow) => ms(r.wait) }] : []),
    { id: 'ms', title: t('Took'), kind: 'number', width: 90, right: true, cell: (r) => ms(r.ms) },
    { id: 'queries', title: t('Queries'), kind: 'number', width: 100, right: true, value: (r) => r.queries },
    { id: 'db', title: t('In the database'), kind: 'number', width: 120, right: true, cell: (r) => ms(r.db) },
  ];
  return (
    <DataTable<RunRow>
      name={name} bare state={state} cols={cols} of={list} rows={rows} served={{ total: count }} keyOf={(r) => `${r.run} ${r.at}`} onOpen={go} empty={<Missing filtered={filtered} event={event} />}
      card={(r, last) => <Row title={r.title} last={last} onPress={() => go(r)} end={endOf(r)} about={`${clock(r.at, true)}${r.store ? `, ${r.store}` : ''}\n${millis(r.ms)}, ${counted(r.queries, m('{n} query'), m('{n} queries'))}`} />}
    />
  );
}

const OUTCOMES: Record<string, string> = { succeeded: m('Worked'), failed: m('Gave up'), retried: m('Tried again'), cancelled: m('Stopped') };

export function RequestsTab(props: TabProps) {
  const { since, only } = props;
  const groups = useOwnTable();
  const table = useTable();
  const state = useMemo(() => withoutRules(table), [table]);
  const { time, filter } = useAskFor('requests', props);
  const ask: Ask = { time, filter, sort: state.query.sort, size: state.query.size, page: state.query.page };
  const routes = useSql(routesSql(ask));
  const list = useSql(requestsSql(ask));
  const count = useSql(requestCountSql(ask));
  const routeRows = useMemo(() => routes.data?.rows.map(readRoute), [routes.data]);
  const rows = useMemo(() => list.data?.rows.map(readRequest), [list.data]);
  const pick = (r: RouteRow) => only('route', r.route);
  const cols: Col<RouteRow>[] = [
    { id: 'route', title: t('Route'), kind: 'text', main: true, value: (r) => r.id, cell: (r) => <Text size="sm" weight="medium" numberOfLines={2}>{r.id}</Text> },
    { id: 'calls', title: t('Requests'), kind: 'number', width: 110, right: true, value: (r) => r.calls },
    { id: 'total', title: t('In all'), kind: 'number', width: 110, right: true, value: (r) => r.total, cell: (r) => ms(r.total) },
    { id: 'p95', title: t('95% within'), kind: 'number', width: 120, right: true, value: (r) => r.p95, cell: (r) => ms(r.p95) },
    { id: 'queries', title: t('Queries in each'), kind: 'number', width: 150, right: true, value: (r) => r.queries, cell: (r) => <Text size="sm" className="tabular-nums">{show(Math.round(r.queries * 10) / 10)}</Text> },
    { id: 'db', title: t('In the database'), kind: 'number', width: 150, right: true, value: (r) => r.db, cell: (r) => ms(r.db) },
    { id: 'failed', title: t('Failed'), kind: 'number', width: 100, right: true, value: (r) => r.failed, cell: (r) => bad(r.failed) },
  ];
  return (
    <View className="gap-4">
      <DataTable<RouteRow>
        name="routes" bare state={groups} cols={cols} of={routes} rows={routeRows} keyOf={(r) => r.id} onOpen={pick} search={t('Route')} empty={<Missing filtered={!!filter} event="backend request" />}
        card={(r, last) => <Row title={r.id} last={last} onPress={() => pick(r)} about={`${counted(r.calls, m('{n} request'), m('{n} requests'))}, ${t('95% within {ms}', { ms: millis(r.p95) })}`} />}
      />
      <Text weight="semibold" accessibilityRole="header">{t('One after another')}</Text>
      <RunsTable name="requests" event="backend request" title={t('Route')} list={list} count={count.data ? Number(count.data.rows[0]?.[0] ?? 0) : undefined} rows={rows} state={state} filtered={!!filter} since={since} />
    </View>
  );
}

export function JobsTab(props: TabProps) {
  const { since, only, rules, any, span } = props;
  const groups = useOwnTable();
  const table = useTable();
  const state = useMemo(() => withoutRules(table), [table]);
  const { time, filter } = useAskFor('jobs', props);
  const ask: Ask = { time, filter, sort: state.query.sort, size: state.query.size, page: state.query.page };
  const jobs = useSql(jobsSql(ask));
  const quiet = idleSql(rules, any, time, span.zone);
  const idle = useSql(quiet ?? '', { enabled: quiet !== null });
  const list = useSql(jobRunsSql(ask));
  const count = useSql(jobCountSql(ask));
  const jobList = useMemo(() => (jobs.data && (quiet === null || idle.data) ? jobRows(jobs.data.rows, quiet === null ? null : idle.data!.rows) : undefined), [jobs.data, idle.data, quiet]);
  const rows = useMemo(() => list.data?.rows.map(readJobRun), [list.data]);
  const pick = (j: JobRow) => only('job', j.id);
  const cols: Col<JobRow>[] = [
    { id: 'job', title: t('Background job'), kind: 'text', main: true, value: (j) => j.id, cell: (j) => <View className="min-w-0 shrink gap-0.5 py-1.5"><Text size="sm" weight="medium" numberOfLines={1}>{j.id}</Text><Text size="sm" muted numberOfLines={1}>{j.kind === 'periodic' ? t('Runs by the clock') : t('From a queue')}</Text></View> },
    { id: 'runs', title: t('Turns'), kind: 'number', width: 110, right: true, value: (j) => j.runs },
    { id: 'idle', title: t('Without work'), kind: 'number', width: 100, right: true, value: (j) => j.idle },
    { id: 'total', title: t('In all'), kind: 'number', width: 100, right: true, value: (j) => j.total, cell: (j) => ms(j.total) },
    { id: 'p95', title: t('95% within'), kind: 'number', width: 120, right: true, value: (j) => j.p95, cell: (j) => ms(j.p95) },
    { id: 'queries', title: t('Queries in each'), kind: 'number', width: 150, right: true, value: (j) => j.queries, cell: (j) => (j.queries === null ? <Text size="sm" muted>–</Text> : <Text size="sm" className="tabular-nums">{show(Math.round(j.queries * 10) / 10)}</Text>) },
    { id: 'failed', title: t('Failed'), kind: 'number', width: 100, right: true, value: (j) => j.failed, cell: (j) => bad(j.failed) },
    { id: 'last', title: t('Last seen'), kind: 'date', width: 130, off: true, value: (j) => j.last, cell: (j) => <Ago at={j.last} /> },
  ];
  return (
    <View className="gap-4">
      <DataTable<JobRow>
        name="jobs" bare state={groups} cols={cols} of={jobs} rows={jobList} keyOf={(j) => j.id} onOpen={pick} search={t('Background job')} empty={<Missing filtered={!!filter} event="background job" />}
        card={(j, last) => <Row title={j.id} last={last} onPress={() => pick(j)} about={`${counted(j.runs, m('{n} turn'), m('{n} turns'))}${j.p95 === null ? '' : `, ${t('95% within {ms}', { ms: millis(j.p95) })}`}${j.idle ? `, ${t('{n} without work', { n: pretty(j.idle) })}` : ''}`} />}
      />
      {quiet === null ? <Text size="sm" muted>{t("Turns without work are left out here. They don't say what this filter asks for.")}</Text> : null}
      <Text weight="semibold" accessibilityRole="header">{t('One after another')}</Text>
      <RunsTable name="job-runs" event="background job" title={t('Background job')} list={list} count={count.data ? Number(count.data.rows[0]?.[0] ?? 0) : undefined} rows={rows} state={state} filtered={!!filter} since={since} />
    </View>
  );
}
