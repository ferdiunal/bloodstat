import { useLocalSearchParams } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Text } from 'panelui-native/primitives/text';
import { View } from 'react-native';
import { Sure, useDo } from '@/components/do.tsx';
import { shortId, useClock } from '@/components/events.tsx';
import { Bars, Figure } from '@/components/lists.tsx';
import { Answer, Columns, Nothing, Page, Section } from '@/components/page.tsx';
import type { Page as Answers, Survey, SurveyAnswer, SurveyStats } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { percent, pretty } from '@/lib/format.ts';
import { t } from '@/lib/i18n.ts';
import { surveyStage } from '@/lib/surveys.ts';

type Question = NonNullable<SurveyStats['per_question_stats']>[number];

function Result({ q }: { q: Question }) {
  const all = Object.entries(q.distribution);
  // A scale keeps its order, and choices begin with the one that most people took.
  const sorted = q.question_type === 'rating' ? all.sort(([a], [b]) => Number(a) - Number(b)) : all.sort(([, a], [, b]) => b - a).slice(0, 12);
  return (
    <Section title={q.question_text} about={q.average === null ? t('{n} answers', { n: pretty(q.response_count) }) : t('{n} answers, {average} on average', { n: pretty(q.response_count), average: pretty(q.average, 1) })}>
      {sorted.length ? <Bars bars={sorted.map(([name, n]) => ({ id: name, name, value: n, shown: `${pretty(n)}  ${percent(q.response_count > 0 ? n / q.response_count : 0)}` }))} /> : <Nothing title={t('No answers yet')} />}
    </Section>
  );
}

export default function SurveyPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { act } = useDo();
  const clock = useClock();
  const survey = useAsk(['survey', id], (api, signal) => api.get<Survey>(`surveys/${id}/`, undefined, signal));
  const stats = useAsk(['survey', id, 'stats'], (api, signal) => api.get<SurveyStats>(`surveys/${id}/stats/`, { include_per_question_stats: true }, signal));
  const answers = useAsk(['survey', id, 'answers'], (api, signal) => api.get<Answers<SurveyAnswer>>(`surveys/${id}/responses/`, { limit: 50 }, signal));
  const s = survey.data;
  const stage = s ? surveyStage(s) : null;
  const n = (d: SurveyStats, event: string) => pretty(d.stats[event]?.unique_persons ?? 0);
  return (
    <Page
      title={s?.name ?? t('Survey')} about={stage ? t(stage.name) : ' '} back={{ title: t('Surveys'), href: '/surveys' }}
      actions={s ? (
        <View>
          {!s.start_date ? <Button size="sm" onPress={() => void act((api) => api.post(`surveys/${id}/launch/`), t('People see it now'))}>{t('Start')}</Button>
            : !s.end_date ? <Sure button={t('Stop')} title={t('Stop this survey?')} yes={t('Stop')} onYes={() => act((api) => api.post(`surveys/${id}/stop/`), t('It has stopped'))}>{t('Nobody sees it from then on. The answers stay.')}</Sure> : null}
        </View>
      ) : null}
    >
      <Answer of={stats} height={120}>
        {(d) => (
          <View className="gap-4">
            <Section>
              <View className="flex-row flex-wrap gap-x-10 gap-y-4">
                <Figure value={n(d, 'survey shown')} name={t('people saw it')} />
                <Figure value={n(d, 'survey sent')} name={t('answered')} />
                <Figure value={n(d, 'survey dismissed')} name={t('closed it')} />
                <Figure value={percent(d.rates.response_rate / 100)} name={t('of the times it was shown')} />
              </View>
            </Section>
            <Columns min={360}>
              {(d.per_question_stats ?? []).filter((q) => q.question_type !== 'open' && q.question_type !== 'link').map((q) => <Result key={q.question_id} q={q} />)}
            </Columns>
          </View>
        )}
      </Answer>
      <Section title={t('Newest answers')}>
        <Answer of={answers} height={400} isEmpty={(a) => a.results.length === 0} empty={<Nothing title={t('No answers yet')} />}>
          {(a) => a.results.map((r, i) => (
            <View key={r.uuid} className={`gap-1.5 py-3 ${i > 0 ? 'border-t border-border' : ''}`}>
              <Text size="sm" muted>{`${clock(Date.parse(r.submitted_at))}, ${shortId(r.distinct_id)}`}</Text>
              {r.answers.filter((x) => x.answer !== null && x.answer.length > 0).map((x) => (
                <View key={x.question_id} className="flex-row flex-wrap gap-x-3">
                  <Text size="sm" muted className="min-w-56 flex-1">{x.question_text}</Text>
                  <Text size="sm" weight="medium" selectable className="min-w-56 flex-1">{Array.isArray(x.answer) ? x.answer.join(', ') : x.answer}</Text>
                </View>
              ))}
            </View>
          ))}
        </Answer>
      </Section>
    </Page>
  );
}
