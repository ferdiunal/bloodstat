import { useLocalSearchParams } from 'expo-router';
import { Nothing, Page } from '@/components/page.tsx';
import { PeopleTable } from '@/components/peopletable.tsx';
import type { Cohort } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { t } from '@/lib/i18n.ts';

export default function CohortPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const cohort = useAsk(['cohort', id], (api, signal) => api.get<Cohort>(`cohorts/${id}/`, undefined, signal));
  return (
    <Page title={cohort.data?.name ?? t('Cohort')} about={cohort.data?.description || ' '} back={{ title: t('Cohorts'), href: '/cohorts' }}>
      <PeopleTable name="cohort" only={`id IN COHORT ${Math.trunc(Number(id)) || 0}`} empty={<Nothing title={t('Nobody fits')} />} />
    </Page>
  );
}
