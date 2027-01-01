import { useLocalSearchParams } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { useState } from 'react';
import { Answer, Nothing, Page, Section } from '@/components/page.tsx';
import { PersonRow } from '@/components/people.tsx';
import type { Cohort, Page as Answers, Person } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { pretty } from '@/lib/format.ts';

const STEP = 50;

export default function CohortPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [limit, setLimit] = useState(STEP);
  const cohort = useAsk(['cohort', id], (api, signal) => api.get<Cohort>(`cohorts/${id}/`, undefined, signal));
  const people = useAsk(['cohort', id, 'people', limit], (api, signal) => api.get<Answers<Person>>(`cohorts/${id}/persons/`, { limit }, signal));
  return (
    <Page title={cohort.data?.name ?? 'Cohort'} about={cohort.data?.description || ' '} back={{ title: 'Cohorts', href: '/cohorts' }}>
      <Section title={people.data?.count === undefined ? 'People' : `${pretty(people.data.count)} ${people.data.count === 1 ? 'person' : 'people'}`}>
        <Answer of={people} height={500} isEmpty={(p) => p.results.length === 0} empty={<Nothing title="Nobody fits" />}>
          {(p) => (
            <>
              {p.results.map((x, i) => <PersonRow key={x.id} person={x} last={i === p.results.length - 1} />)}
              {p.next && limit < 1000 ? <Button variant="outline" size="sm" className="mt-4 self-center" loading={people.isFetching} onPress={() => setLimit((n) => n + STEP)}>Show more</Button> : null}
            </>
          )}
        </Answer>
      </Section>
    </Page>
  );
}
