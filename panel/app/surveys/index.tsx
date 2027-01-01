import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Text } from 'panelui-native/primitives/text';
import { useMemo } from 'react';
import { StatusBadge } from '@/components/answers.tsx';
import { useClassic } from '@/components/do.tsx';
import { Row } from '@/components/lists.tsx';
import { Nothing, Page } from '@/components/page.tsx';
import { DataTable, type Col } from '@/components/table.tsx';
import type { Page as Answers, Survey } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { m, t } from '@/lib/i18n.ts';
import { useTable } from '@/lib/params.ts';
import { surveyStage } from '@/lib/surveys.ts';

const STAGES = [m('Not started'), m('Running'), m('Stopped')];
const questionsOf = (x: Survey): string => x.questions.map((q) => q.question).join('  ');
const Stage = ({ of: x }: { of: Survey }) => <StatusBadge tone={surveyStage(x).tone}>{t(surveyStage(x).name)}</StatusBadge>;

export default function Surveys() {
  const state = useTable();
  const router = useRouter();
  const open = useClassic();
  const answer = useAsk(['surveys'], (api, signal) => api.get<Answers<Survey>>('surveys/', { limit: 1000 }, signal));
  const go = (x: Survey) => router.push(`/surveys/${x.id}` as never);
  const cols = useMemo<Col<Survey>[]>(() => [
    { id: 'name', title: t('Name'), kind: 'text', first: 'has', main: true, width: 260, value: (x) => x.name, cell: (x) => <Text size="sm" weight="medium" numberOfLines={1}>{x.name}</Text> },
    { id: 'questions', title: t('Questions'), kind: 'text', first: 'has', value: questionsOf },
    { id: 'stage', title: t('Stage'), kind: 'choice', width: 150, value: (x) => surveyStage(x).name, options: STAGES.map((id) => ({ id, label: t(id) })), cell: (x) => <Stage of={x} /> },
    { id: 'start', title: t('Started'), kind: 'date', width: 150, value: (x) => x.start_date },
    { id: 'end', title: t('Ended'), kind: 'date', width: 150, off: true, value: (x) => x.end_date },
  ], []);
  return (
    <Page title={t('Surveys')} about={t('Ask the people who are on your site')} actions={<Button size="sm" variant="outline" onPress={() => open('/surveys')}>{t('New in Bloodstat')}</Button>}>
      <DataTable<Survey>
        name="surveys" state={state} cols={cols} of={answer} rows={answer.data?.results} keyOf={(x) => x.id} onOpen={go} search={t('Search surveys')}
        empty={<Nothing title={t('No surveys yet')}>{t('A survey is a few questions in a corner of your site.')}</Nothing>}
        card={(x, last) => <Row title={x.name} about={questionsOf(x)} last={last} onPress={() => go(x)} end={<Stage of={x} />} />}
      />
    </Page>
  );
}
