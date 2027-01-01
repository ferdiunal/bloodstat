import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { StatusBadge } from '@/components/answers.tsx';
import { useClassic } from '@/components/do.tsx';
import { Row } from '@/components/lists.tsx';
import { Answer, Nothing, Page, Section } from '@/components/page.tsx';
import type { Experiment, Page as Answers } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { STAGES } from '@/lib/experiments.ts';

export default function Experiments() {
  const router = useRouter();
  const open = useClassic();
  const answer = useAsk(['experiments'], (api, signal) => api.get<Answers<Experiment>>('experiments/', { limit: 200 }, signal));
  return (
    <Page title="Experiments" about="Which of two ways works better" actions={<Button size="sm" variant="outline" onPress={() => open('/experiment')}>New in Bloodstat</Button>}>
      <Section>
        <Answer of={answer} height={160} isEmpty={(e) => e.results.length === 0} empty={<Nothing title="No experiments yet">Half of the people see the new way, and you see what they do more often.</Nothing>}>
          {(e) => e.results.map((x, i) => {
            const stage = STAGES[x.status] ?? { name: x.status, tone: 'plain' as const };
            return <Row key={x.id} title={x.name} about={x.feature_flag_key} last={i === e.results.length - 1} onPress={() => router.push(`/experiments/${x.id}` as never)} end={<StatusBadge tone={stage.tone}>{stage.name}</StatusBadge>} />;
          })}
        </Answer>
      </Section>
    </Page>
  );
}
