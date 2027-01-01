import { useRouter } from 'expo-router';
import { Text } from 'panelui-native/primitives/text';
import { useMemo } from 'react';
import { View } from 'react-native';
import { StatusBadge } from '@/components/answers.tsx';
import { Spark } from '@/components/charts.tsx';
import { Row } from '@/components/lists.tsx';
import { Nothing, Page } from '@/components/page.tsx';
import { Segments } from '@/components/segments.tsx';
import { Ago, DataTable, type Col } from '@/components/table.tsx';
import type { Issue, Page as Answers } from '@/lib/api.ts';
import { useAsk, useSql, useView } from '@/lib/data.tsx';
import { ISSUE_STATES, titleOf } from '@/lib/errors.ts';
import { ago, counted } from '@/lib/format.ts';
import { m, t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { useParams, useTable } from '@/lib/params.ts';
import { useBloodstat } from '@/lib/session.tsx';
import { DAY, readWall, stepOf, toWall } from '@/lib/time.ts';

const DAYS = 14;
const PER_DAY = `SELECT properties.$issue AS issue, toDate(timestamp) AS day, count() FROM events WHERE event = '$exception' AND timestamp > now() - INTERVAL ${DAYS} DAY GROUP BY issue, day LIMIT 10000`;
const SHOW: { id: string; label: string }[] = [...ISSUE_STATES, { id: 'all', label: m('All') }];

const whereOf = (x: Issue): string => (x.name && x.source ? t('{error} in {file}', { error: x.name, file: x.source }) : x.name ?? x.source ?? '');

export default function Errors() {
  const state = useTable();
  const router = useRouter();
  const { now } = useView();
  const { project } = useBloodstat();
  const { one, set } = useParams();
  const status = (SHOW.find((s) => s.id === one('show')) ?? SHOW[0]!).id;
  const issues = useAsk(['issues', status], (api, signal) => api.get<Answers<Issue>>('error_tracking/issues/', { status, limit: 1000 }, signal), { every: 60_000 });
  const perDay = useSql(PER_DAY);
  const lines = useMemo(() => {
    const first = stepOf(toWall(now, project.timezone), DAY) - (DAYS - 1) * DAY;
    const out = new Map<string, number[]>();
    for (const [issue, day, n] of perDay.data?.rows ?? []) {
      const i = Math.round((readWall(String(day)) - first) / DAY);
      if (i < 0 || i >= DAYS) continue;
      if (!out.has(String(issue))) out.set(String(issue), new Array<number>(DAYS).fill(0));
      out.get(String(issue))![i] = Number(n);
    }
    return out;
  }, [perDay.data, now, project.timezone]);
  const go = (x: Issue) => router.push(pageOf('/error', x.id) as never);
  const cols = useMemo<Col<Issue>[]>(() => [
    {
      id: 'error', title: t('Error'), kind: 'text', first: 'has', main: true, value: (x) => `${titleOf(x)} ${x.name ?? ''}`.trim(),
      cell: (x) => <View className="min-w-0 shrink gap-0.5 py-1.5"><Text size="sm" weight="medium" numberOfLines={1}>{titleOf(x)}</Text><Text size="sm" muted numberOfLines={1}>{whereOf(x)}</Text></View>,
    },
    { id: 'days', title: t('The last {n} days', { n: DAYS }), kind: 'number', plain: true, width: 150, cell: (x) => (lines.has(x.fingerprint) ? <Spark data={lines.get(x.fingerprint)!} /> : null) },
    { id: 'times', title: t('Times'), kind: 'number', width: 100, right: true, value: (x) => x.occurrences },
    { id: 'people', title: t('People'), kind: 'number', width: 100, right: true, value: (x) => x.users },
    { id: 'last', title: t('Last seen'), kind: 'date', width: 130, value: (x) => x.last_seen, cell: (x) => <Ago at={x.last_seen} /> },
    { id: 'first', title: t('First seen'), kind: 'date', width: 130, off: true, value: (x) => x.first_seen, cell: (x) => <Ago at={x.first_seen} /> },
    { id: 'kind', title: t('Kind of error'), kind: 'text', width: 180, off: true, value: (x) => x.name },
    { id: 'file', title: t('File'), kind: 'text', width: 240, off: true, value: (x) => x.source },
    {
      id: 'status', title: t('Status'), kind: 'choice', width: 130, off: status !== 'all', value: (x) => x.status, options: ISSUE_STATES.map((s) => ({ id: s.id, label: t(s.label) })),
      cell: (x) => <StatusBadge tone={x.status === 'active' ? 'warn' : x.status === 'resolved' ? 'good' : 'plain'}>{t(ISSUE_STATES.find((s) => s.id === x.status)?.label ?? x.status)}</StatusBadge>,
    },
  ], [lines, status]);
  return (
    <Page
      title={t('Errors')} about={t("What went wrong in people's browsers and on your servers")}
      actions={<Segments of={SHOW.map((s) => ({ id: s.id, label: t(s.label) }))} value={status} onPick={(s) => set({ show: s, page: undefined })} label={t('Show')} width={360} />}
    >
      <DataTable<Issue>
        name="errors" state={state} cols={cols} of={issues} rows={issues.data?.results} keyOf={(x) => x.id} onOpen={go} search={t('Message or kind of error')}
        empty={<Nothing title={status === 'active' ? t('No open errors') : t('None here')} />}
        card={(x, last) => <Row title={titleOf(x)} last={last} onPress={() => go(x)} about={`${counted(x.occurrences, m('{n} time'), m('{n} times'))}, ${ago(Date.parse(x.last_seen), now)}\n${whereOf(x)}`} />}
      />
    </Page>
  );
}
