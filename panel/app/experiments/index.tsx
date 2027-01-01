import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Text } from 'panelui-native/primitives/text';
import { useMemo } from 'react';
import { StatusBadge } from '@/components/answers.tsx';
import { useClassic } from '@/components/do.tsx';
import { Row } from '@/components/lists.tsx';
import { Nothing, Page } from '@/components/page.tsx';
import { DataTable, type Col } from '@/components/table.tsx';
import type { Experiment, Page as Answers } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { daysOf, STAGES } from '@/lib/experiments.ts';
import { t } from '@/lib/i18n.ts';
import { useTable } from '@/lib/params.ts';

function Stage({ of: x }: { of: Experiment }) {
  const stage = STAGES[x.status] ?? { name: x.status, tone: 'plain' as const };
  return <StatusBadge tone={stage.tone}>{t(stage.name)}</StatusBadge>;
}

export default function Experiments() {
  const state = useTable();
  const router = useRouter();
  const open = useClassic();
  const answer = useAsk(['experiments'], (api, signal) => api.get<Answers<Experiment>>('experiments/', { limit: 1000 }, signal));
  const go = (x: Experiment) => router.push(`/experiments/${x.id}` as never);
  const cols = useMemo<Col<Experiment>[]>(() => [
    { id: 'name', title: t('Name'), kind: 'text', first: 'has', main: true, value: (x) => x.name, cell: (x) => <Text size="sm" weight="medium" numberOfLines={1}>{x.name}</Text> },
    { id: 'flag', title: t('Flag'), kind: 'text', width: 220, value: (x) => x.feature_flag_key },
    { id: 'stage', title: t('Stage'), kind: 'choice', width: 150, value: (x) => (x.status === 'complete' ? 'stopped' : x.status), options: Object.entries(STAGES).filter(([id]) => id !== 'complete').map(([id, s]) => ({ id, label: t(s.name) })), cell: (x) => <Stage of={x} /> },
    { id: 'variants', title: t('Variants'), kind: 'number', width: 110, right: true, value: (x) => x.parameters.feature_flag_variants?.length ?? 0 },
    { id: 'days', title: t('Days'), kind: 'number', width: 90, right: true, value: (x) => daysOf(x, Date.now()) },
    { id: 'start', title: t('Started'), kind: 'date', width: 150, value: (x) => x.start_date },
    { id: 'end', title: t('Ended'), kind: 'date', width: 150, off: true, value: (x) => x.end_date },
  ], []);
  return (
    <Page title={t('Experiments')} about={t('Which of two ways works better')} actions={<Button size="sm" variant="outline" onPress={() => open('/experiment')}>{t('New in Bloodstat')}</Button>}>
      <DataTable<Experiment>
        name="experiments" state={state} cols={cols} of={answer} rows={answer.data?.results} keyOf={(x) => String(x.id)} onOpen={go} search={t('Search experiments')}
        empty={<Nothing title={t('No experiments yet')}>{t('Half of the people see the new way, and you see what they do more often.')}</Nothing>}
        card={(x, last) => <Row title={x.name} about={x.feature_flag_key} last={last} onPress={() => go(x)} end={<Stage of={x} />} />}
      />
    </Page>
  );
}
