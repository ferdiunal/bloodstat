import { useRouter } from 'expo-router';
import { Text } from 'panelui-native/primitives/text';
import { Row } from '@/components/lists.tsx';
import { Answer, Nothing, Page, Section } from '@/components/page.tsx';
import { useClassic } from '@/components/do.tsx';
import { Button } from 'panelui-native/components/button';
import type { Cohort, Page as Answers } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { pretty } from '@/lib/format.ts';

export default function Cohorts() {
  const router = useRouter();
  const open = useClassic();
  const cohorts = useAsk(['cohorts'], (api, signal) => api.get<Answers<Cohort>>('cohorts/', { limit: 200 }, signal));
  return (
    <Page title="Cohorts" about="Groups of people who have something in common" actions={<Button size="sm" variant="outline" onPress={() => open('/cohort')}>New in Bloodstat</Button>}>
      <Section>
        <Answer of={cohorts} height={200} isEmpty={(c) => c.results.length === 0} empty={<Nothing title="No cohorts yet">Flags, funnels and questions in SQL can be about a cohort.</Nothing>}>
          {(c) => c.results.map((x, i) => (
            <Row
              key={x.id} title={x.name} about={x.description || (x.is_static ? 'A fixed list of people' : 'Changes with what people do')} last={i === c.results.length - 1}
              onPress={() => router.push(`/cohorts/${x.id}` as never)}
              end={<Text weight="semibold" className="tabular-nums">{x.count === null ? '' : pretty(x.count)}<Text size="sm" muted>{x.count === null ? '' : '  people'}</Text></Text>}
            />
          ))}
        </Answer>
      </Section>
    </Page>
  );
}
