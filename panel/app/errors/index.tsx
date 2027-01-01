import { useRouter } from 'expo-router';
import { Text } from 'panelui-native/primitives/text';
import { useMemo } from 'react';
import { View } from 'react-native';
import { Spark } from '@/components/charts.tsx';
import { Row } from '@/components/lists.tsx';
import { Answer, Nothing, Page, Section, useWide } from '@/components/page.tsx';
import { Segments } from '@/components/segments.tsx';
import type { Issue, Page as Answers } from '@/lib/api.ts';
import { useAsk, useSql, useView } from '@/lib/data.tsx';
import { ISSUE_STATES, titleOf } from '@/lib/errors.ts';
import { ago, pretty } from '@/lib/format.ts';
import { useParams } from '@/lib/params.ts';
import { useBloodstat } from '@/lib/session.tsx';
import { DAY, readWall, stepOf, toWall } from '@/lib/time.ts';

const DAYS = 14;
const PER_DAY = `SELECT properties.$issue AS issue, toDate(timestamp) AS day, count() FROM events WHERE event = '$exception' AND timestamp > now() - INTERVAL ${DAYS} DAY GROUP BY issue, day LIMIT 10000`;

export default function Errors() {
  const router = useRouter();
  const wide = useWide();
  const { now } = useView();
  const { project } = useBloodstat();
  const { one, set } = useParams();
  const status = (ISSUE_STATES.find((s) => s.id === one('show')) ?? ISSUE_STATES[0]!).id;
  const issues = useAsk(['issues', status], (api, signal) => api.get<Answers<Issue>>('error_tracking/issues/', { status, limit: 200 }, signal), { every: 60_000 });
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
  return (
    <Page
      title="Errors" about="What went wrong in people's browsers and on your servers"
      actions={(
        <Segments of={ISSUE_STATES} value={status} onPick={(s) => set({ show: s })} label="Show" width={280} />
      )}
    >
      <Section>
        <Answer of={issues} height={240} isEmpty={(x) => x.results.length === 0} empty={<Nothing title={status === 'active' ? 'No open errors' : 'None here'} />}>
          {(x) => x.results.map((issue, i) => (
            <Row
              key={issue.id} title={titleOf(issue)} last={i === x.results.length - 1} onPress={() => router.push(`/errors/${issue.id}` as never)}
              about={`${wide ? '' : `${pretty(issue.occurrences)} times, ${ago(Date.parse(issue.last_seen), now)}\n`}${[issue.name, issue.source].filter(Boolean).join(' in ')}`}
              end={wide ? (
                <View className="flex-row items-center gap-6">
                  {lines.has(issue.fingerprint) ? <Spark data={lines.get(issue.fingerprint)!} /> : null}
                  <View className="w-20 items-end"><Text weight="semibold" className="tabular-nums">{pretty(issue.occurrences)}</Text><Text size="sm" muted>times</Text></View>
                  <View className="w-20 items-end"><Text weight="semibold" className="tabular-nums">{pretty(issue.users)}</Text><Text size="sm" muted>people</Text></View>
                  <Text size="sm" muted className="w-24 text-right">{ago(Date.parse(issue.last_seen), now)}</Text>
                </View>
              ) : null}
            />
          ))}
        </Answer>
      </Section>
    </Page>
  );
}
