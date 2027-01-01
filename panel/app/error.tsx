import { Button } from 'panelui-native/components/button';
import { Text } from 'panelui-native/primitives/text';
import { useMemo } from 'react';
import { ScrollView, View } from 'react-native';
import { StatusBadge } from '@/components/answers.tsx';
import { TimeChart } from '@/components/charts.tsx';
import { useDo } from '@/components/do.tsx';
import { EventList } from '@/components/events.tsx';
import { Bars, Figure } from '@/components/lists.tsx';
import { Answer, Columns, Gone, isGone, Nothing, Page, RangeTabs, Section } from '@/components/page.tsx';
import type { Issue, IssueStatus } from '@/lib/api.ts';
import { useAsk, useSpan, useSql, useView } from '@/lib/data.tsx';
import { framesOf, ISSUE_STATES, titleOf } from '@/lib/errors.ts';
import { ago, pointName, pretty, valueName } from '@/lib/format.ts';
import { m, t } from '@/lib/i18n.ts';
import { useParams } from '@/lib/params.ts';
import { eventsSql, fillPoints, periods, pointsSql, quote, readEvent, topSql } from '@/lib/sql.ts';

const MOVES: Record<IssueStatus, { to: IssueStatus; title: string; done: string }[]> = {
  active: [{ to: 'resolved', title: m('Mark as solved'), done: m('Solved. It opens again if it comes back.') }, { to: 'suppressed', title: m('Ignore'), done: m('You no longer see it among the open ones') }],
  resolved: [{ to: 'active', title: m('Open again'), done: m('It is open again') }],
  suppressed: [{ to: 'active', title: m('Open again'), done: m('It is open again') }],
};

function Top({ name, title, where }: { name: string; title: string; where: string }) {
  const answer = useSql(topSql(name, where, 5));
  return (
    <Section title={title}>
      <Answer of={answer} height={170} isEmpty={(x) => x.rows.length === 0}>
        {(x) => <Bars bars={x.rows.map(([v, n]) => ({ id: String(v), name: valueName(name, v === null ? null : String(v)), value: Number(n), shown: pretty(Number(n)) }))} />}
      </Answer>
    </Section>
  );
}

export default function ErrorPage() {
  const id = useParams().one('id');
  const { now } = useView();
  const span = useSpan();
  const { busy, act } = useDo();
  const answer = useAsk(['issue', id], (api, signal) => api.get<Issue>(`error_tracking/issues/${encodeURIComponent(id)}/`, undefined, signal), { enabled: !!id, keep: false });
  const issue = answer.data;
  const only = `event = '$exception' AND properties.$issue = ${quote(issue?.fingerprint ?? '')}`;
  const where = `${periods(span).now} AND ${only}`;
  const enabled = !!issue;
  const points = useSql(pointsSql(span, 'count()', where), { enabled });
  const newest = useSql(eventsSql({ where: only, limit: 20 }), { enabled });
  const stack = useSql(`SELECT properties.$exception_list FROM events WHERE ${only} ORDER BY timestamp DESC LIMIT 1`, { enabled });
  const times = useMemo(() => Array.from({ length: span.points }, (_, i) => span.start + i * span.step), [span]);
  const curves = useMemo(() => [{ key: 'n', name: t('times'), data: fillPoints(span, points.data?.rows ?? []), colour: 1 as const }], [span, points.data]);
  const back = { title: t('Errors'), href: '/errors' };
  if (!id || isGone(answer.error)) return <Gone title={t("This error isn't here")} back={back} />;
  return (
    <Page title={issue ? titleOf(issue) : t('Error')} about={issue ? (issue.name && issue.source ? t('{error} in {file}', { error: issue.name, file: issue.source }) : issue.name ?? issue.source ?? ' ') : ' '} back={back} actions={<RangeTabs />}>
      <Answer of={answer} height={500}>
        {(x) => (
          <View className="gap-4">
            <View className="flex-row flex-wrap items-center gap-2">
              {MOVES[x.status].map((move, i) => (
                <Button key={move.to} size="sm" variant={i === 0 ? 'primary' : 'outline'} disabled={busy} onPress={() => void act((api) => api.patch(`error_tracking/issues/${x.id}/`, { status: move.to }), t(move.done))}>{t(move.title)}</Button>
              ))}
              <StatusBadge tone={x.status === 'active' ? 'warn' : x.status === 'resolved' ? 'good' : 'plain'}>{t(ISSUE_STATES.find((s) => s.id === x.status)?.label ?? x.status)}</StatusBadge>
            </View>
            <Section>
              <View className="flex-row flex-wrap gap-x-10 gap-y-4">
                <Figure value={pretty(x.occurrences)} name={t('times')} /><Figure value={pretty(x.users)} name={t('people')} />
                <Figure value={ago(Date.parse(x.first_seen), now)} name={t('first')} /><Figure value={ago(Date.parse(x.last_seen), now)} name={t('last')} />
              </View>
              <Answer of={points} height={200}>{() => <TimeChart height={200} curves={curves} times={times} nameOf={(at) => pointName(at, span.step)} open label={t('How often it happened')} />}</Answer>
            </Section>
            <Section title={t('Where it happened')} about={t('From the newest one. The line that failed comes first.')}>
              <Answer of={stack} height={140}>
                {(x) => {
                  const errors = framesOf(x.rows[0]?.[0]);
                  if (!errors.some((e) => e.frames.length)) return <Nothing title={t('It came without a stack trace')} />;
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
              <Top name="$pathname" title={t('Pages')} where={where} /><Top name="$browser" title={t('Browsers')} where={where} /><Top name="$os" title={t('Systems')} where={where} />
            </Columns>
            <Section title={t('Newest')}>
              <Answer of={newest} height={300}>{(x) => <EventList events={x.rows.map(readEvent)} />}</Answer>
            </Section>
          </View>
        )}
      </Answer>
    </Page>
  );
}
