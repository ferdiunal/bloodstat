import { Text } from 'panelui-native/primitives/text';
import { useMemo } from 'react';
import { View } from 'react-native';
import { StatusBadge } from '@/components/answers.tsx';
import { useClock } from '@/components/events.tsx';
import { Answer, Gone, Page, Section } from '@/components/page.tsx';
import { Steps } from '@/components/steps.tsx';
import { useSql } from '@/lib/data.tsx';
import { counted, millis } from '@/lib/format.ts';
import { m, t } from '@/lib/i18n.ts';
import { useParams } from '@/lib/params.ts';
import { MOST, runsOf, traceSql, type Run, type TraceRow } from '@/lib/runs.ts';
import { readSince } from '@/lib/time.ts';

const KINDS: Record<Run['kind'], string> = { request: m('Request'), queue: m('Job from a queue'), periodic: m('Job that runs by the clock'), unknown: m('Its own event is missing') };

/** One request with everything that it asked, and the background jobs that came of it. */
export default function RequestPage() {
  const { one } = useParams();
  const id = one('id');
  const clock = useClock();
  const answer = useSql(traceSql(id), { enabled: !!id, keep: false });
  const rows = answer.data?.rows;
  const runs = useMemo(() => runsOf((rows ?? []).slice(0, MOST) as TraceRow[]), [rows]);
  const back = { title: t('Queries'), href: '/queries' };
  if (!id || (rows && !rows.length)) return <Gone title={t("This request isn't here")} back={back} />;
  const first = runs[0];
  return (
    <Page title={first?.name || t('Request')} back={back} about={first ? [clock(first.at, true), first.store, runs.length > 1 ? t('{n} requests and jobs', { n: runs.length }) : null].filter(Boolean).join(', ') : ' '}>
      <Answer of={answer} height={400}>
        {() => (
          <View className="gap-4">
            {runs.map((r) => (
              <Section
                key={r.id} title={r.name || t('Without a name')}
                about={[t(KINDS[r.kind]), clock(r.at, true), r.store, r.wait === null ? null : t('waited {ms}', { ms: millis(r.wait) }), counted(r.steps.reduce((sum, s) => sum + s.times, 0), m('{n} step'), m('{n} steps'))].filter(Boolean).join(', ')}
                action={<View className="flex-row items-center gap-3">{r.end ? <StatusBadge tone={r.failed ? 'bad' : 'good'}>{r.end}</StatusBadge> : null}<Text weight="semibold" className="tabular-nums">{millis(r.ms)}</Text></View>}
              >
                {r.steps.length || r.cut ? <Steps run={r} since={readSince(one('since'))} /> : <Text size="sm" muted>{t('Nothing was asked here, or it came without its steps.')}</Text>}
              </Section>
            ))}
            {rows && rows.length > MOST ? <Text size="sm" muted>{t('There is more. Only the first {n} events are shown.', { n: MOST })}</Text> : null}
          </View>
        )}
      </Answer>
    </Page>
  );
}
