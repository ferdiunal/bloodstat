import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { StatusBadge } from '@/components/answers.tsx';
import { useClassic } from '@/components/do.tsx';
import { Row } from '@/components/lists.tsx';
import { Answer, Nothing, Page, Section } from '@/components/page.tsx';
import type { Page as Answers, Survey } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { surveyStage } from '@/lib/surveys.ts';

export default function Surveys() {
  const router = useRouter();
  const open = useClassic();
  const answer = useAsk(['surveys'], (api, signal) => api.get<Answers<Survey>>('surveys/', { limit: 200 }, signal));
  return (
    <Page title="Surveys" about="Ask the people who are on your site" actions={<Button size="sm" variant="outline" onPress={() => open('/surveys')}>New in Bloodstat</Button>}>
      <Section>
        <Answer of={answer} height={160} isEmpty={(s) => s.results.length === 0} empty={<Nothing title="No surveys yet">A survey is a few questions in a corner of your site.</Nothing>}>
          {(s) => s.results.map((x, i) => (
            <Row
              key={x.id} title={x.name} about={x.questions.map((q) => q.question).join('  ')} last={i === s.results.length - 1}
              onPress={() => router.push(`/surveys/${x.id}` as never)} end={<StatusBadge tone={surveyStage(x).tone}>{surveyStage(x).name}</StatusBadge>}
            />
          ))}
        </Answer>
      </Section>
    </Page>
  );
}
