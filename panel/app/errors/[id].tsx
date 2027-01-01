import { useLocalSearchParams } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Text } from 'panelui-native/primitives/text';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { StatusBadge } from '@/components/answers.tsx';
import { TimeChart } from '@/components/charts.tsx';
import { useDo } from '@/components/do.tsx';
import { EventList } from '@/components/events.tsx';
import { Bars, Figure } from '@/components/lists.tsx';
import { Answer, Columns, Nothing, Page, RangeTabs, Section } from '@/components/page.tsx';
import type { Issue, IssueStatus } from '@/lib/api.ts';
import { useAsk, useSpan, useSql, useView } from '@/lib/data.tsx';
import { framesOf, ISSUE_STATES, titleOf } from '@/lib/errors.ts';
import { ago, pointName, pretty, valueName } from '@/lib/format.ts';
import { eventsSql, fillPoints, periods, pointsSql, quote, readEvent, topSql } from '@/lib/sql.ts';

const MOVES: Record<IssueStatus, { to: IssueStatus; title: string; done: string }[]> = {
  active: [{ to: 'resolved', title: 'Mark as solved', done: 'Solved. It opens again if it comes back.' }, { to: 'suppressed', title: 'Ignore', done: 'You no longer see it among the open ones' }],
  resolved: [{ to: 'active', title: 'Open again', done: 'It is open again' }],
  suppressed: [{ to: 'active', title: 'Open again', done: 'It is open again' }],
};

function Top({ name, title, where }: { name: string; title: string; where: string }) {
  const answer = useSql(topSql(name, where, 5));
  return (
    <Section title={title}>
      <Answer of={answer} height={170} isEmpty={(t) => t.rows.length === 0}>
        {(t) => <Bars bars={t.rows.map(([v, n]) => ({ id: String(v), name: valueName(name, v === null ? null : String(v)), value: Number(n), shown: pretty(Number(n)) }))} />}
      </Answer>
    </Section>
  );
}

export default function ErrorPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { now } = useView();
  const span = useSpan();
  const { busy, act } = useDo();
  const answer = useAsk(['issue', id], (api, signal) => api.get<Issue>(`error_tracking/issues/${id}/`, undefined, signal));
  const issue = answer.data;
  const only = `event = '$exception' AND properties.$issue = ${quote(issue?.fingerprint ?? '')}`;
  const where = `${periods(span, []).now} AND ${only}`;
  const enabled = !!issue;
  const points = useSql(pointsSql(span, 'count()', where), { enabled });
  const newest = useSql(eventsSql({ where: only, limit: 20 }), { enabled });
  const stack = useSql(`SELECT properties.$exception_list FROM events WHERE ${only} ORDER BY timestamp DESC LIMIT 1`, { enabled });
  const times = useMemo(() => Array.from({ length: span.points }, (_, i) => span.start + i * span.step), [span]);
  const curves = useMemo(() => [{ key: 'n', name: 'times', data: fillPoints(span, points.data?.rows ?? []), colour: 1 as const }], [span, points.data]);
  return (
    <Page title={issue ? titleOf(issue) : 'Error'} about={issue ? [issue.name, issue.source].filter(Boolean).join(' in ') : ' '} back={{ title: 'Errors', href: '/errors' }} actions={<RangeTabs />}>
      <Answer of={answer} height={500}>
        {(x) => (
          <View className="gap-4">
            <View className="flex-row flex-wrap items-center gap-2">
              {MOVES[x.status].map((m, i) => (
                <Button key={m.to} size="sm" variant={i === 0 ? 'primary' : 'outline'} disabled={busy} onPress={() => void act((api) => api.patch(`error_tracking/issues/${x.id}/`, { status: m.to }), m.done)}>{m.title}</Button>
              ))}
              <StatusBadge tone={x.status === 'active' ? 'warn' : x.status === 'resolved' ? 'good' : 'plain'}>{ISSUE_STATES.find((s) => s.id === x.status)?.label ?? x.status}</StatusBadge>
            </View>
            <Section>
              <View className="flex-row flex-wrap gap-x-10 gap-y-4">
                <Figure value={pretty(x.occurrences)} name="times" /><Figure value={pretty(x.users)} name="people" />
                <Figure value={ago(Date.parse(x.first_seen), now)} name="first" /><Figure value={ago(Date.parse(x.last_seen), now)} name="last" />
              </View>
              <Answer of={points} height={200}>{() => <TimeChart height={200} curves={curves} times={times} nameOf={(t) => pointName(t, span.step)} open label="How often it happened" />}</Answer>
            </Section>
            <Section title="Where it happened" about="From the newest one. The line that failed comes first.">
              <Answer of={stack} height={140}>
                {(t) => {
                  const errors = framesOf(t.rows[0]?.[0]);
                  if (!errors.some((e) => e.frames.length)) return <Nothing title="It came without a stack trace" />;
                  return (
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View className="gap-4">
                        {errors.map((e, i) => (
                          <View key={i} className="gap-1.5">
                            <Text size="sm" weight="semibold" selectable>{`${e.type}: ${e.message}`}</Text>
                            {e.frames.slice(0, 30).map((f, k) => (
                              <Text key={k} size="sm" selectable muted={!f.own}><Text size="sm" weight={f.own ? 'medium' : 'normal'} muted={!f.own}>{f.what}</Text><Text size="sm" muted>{`  ${f.where}`}</Text></Text>
                            ))}
                          </View>
                        ))}
                      </View>
                    </ScrollView>
                  );
                }}
              </Answer>
            </Section>
            <Columns min={280}>
              <Top name="$pathname" title="Pages" where={where} /><Top name="$browser" title="Browsers" where={where} /><Top name="$os" title="Systems" where={where} />
            </Columns>
            <Section title="Newest">
              <Answer of={newest} height={300}>{(t) => <EventList events={t.rows.map(readEvent)} />}</Answer>
            </Section>
          </View>
        )}
      </Answer>
    </Page>
  );
}
