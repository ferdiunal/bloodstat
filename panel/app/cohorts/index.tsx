import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Text } from 'panelui-native/primitives/text';
import { useMemo } from 'react';
import { useClassic } from '@/components/do.tsx';
import { Row } from '@/components/lists.tsx';
import { Nothing, Page } from '@/components/page.tsx';
import { DataTable, type Col } from '@/components/table.tsx';
import type { Cohort, Page as Answers } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { counted } from '@/lib/format.ts';
import { m, t } from '@/lib/i18n.ts';
import { useTable } from '@/lib/params.ts';

const aboutIt = (x: Cohort): string => x.description || (x.is_static ? t('A fixed list of people') : t('Changes with what people do'));

export default function Cohorts() {
  const state = useTable();
  const router = useRouter();
  const open = useClassic();
  const cohorts = useAsk(['cohorts'], (api, signal) => api.get<Answers<Cohort>>('cohorts/', { limit: 1000 }, signal));
  const go = (x: Cohort) => router.push(`/cohorts/${x.id}` as never);
  const cols = useMemo<Col<Cohort>[]>(() => [
    { id: 'name', title: t('Name'), kind: 'text', first: 'has', main: true, width: 280, value: (x) => x.name, cell: (x) => <Text size="sm" weight="medium" numberOfLines={1}>{x.name}</Text> },
    { id: 'about', title: t('What it is'), kind: 'text', first: 'has', value: aboutIt },
    { id: 'kind', title: t('Kind'), kind: 'choice', width: 160, value: (x) => (x.is_static ? 'fixed' : 'moving'), options: [{ id: 'moving', label: t('Changes') }, { id: 'fixed', label: t('Fixed') }] },
    { id: 'people', title: t('People'), kind: 'number', width: 120, right: true, value: (x) => x.count },
    { id: 'made', title: t('Made'), kind: 'date', width: 160, value: (x) => x.created_at },
  ], []);
  return (
    <Page title={t('Cohorts')} about={t('Groups of people who have something in common')} actions={<Button size="sm" variant="outline" onPress={() => open('/cohort')}>{t('New in Bloodstat')}</Button>}>
      <DataTable<Cohort>
        name="cohorts" state={state} cols={cols} of={cohorts} rows={cohorts.data?.results} keyOf={(x) => String(x.id)} onOpen={go} search={t('Search cohorts')}
        empty={<Nothing title={t('No cohorts yet')}>{t('Flags, funnels and questions in SQL can be about a cohort.')}</Nothing>}
        card={(x, last) => <Row title={x.name} about={aboutIt(x)} last={last} onPress={() => go(x)} end={x.count === null ? null : <Text size="sm" muted>{counted(x.count, m('{n} person'), m('{n} people'))}</Text>} />}
      />
    </Page>
  );
}
