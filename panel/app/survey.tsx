import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Text } from 'panelui-native/primitives/text';
import { View } from 'react-native';
import { DeleteSurvey } from '@/components/deletesurvey.tsx';
import { Sure, useDo } from '@/components/do.tsx';
import { shortId, useClock } from '@/components/events.tsx';
import { Bars, Figure } from '@/components/lists.tsx';
import { Answer, Columns, Gone, isGone, Nothing, Page, Section } from '@/components/page.tsx';
import { useRecorded } from '@/components/recorded.ts';
import { SurveyForm } from '@/components/surveyform.tsx';
import type { Page as Answers, Survey, SurveyAnswer, SurveyStats } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { percent, pretty } from '@/lib/format.ts';
import { t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { useParams } from '@/lib/params.ts';
import { recommendScore, surveyStage } from '@/lib/surveys.ts';

type Question = NonNullable<SurveyStats['per_question_stats']>[number];

function Result({ q, scale }: { q: Question; scale?: number }) {
  const all = Object.entries(q.distribution);
  // A scale keeps its order, and choices begin with the one that most people took.
  const sorted = q.question_type === 'rating' ? all.sort(([a], [b]) => Number(a) - Number(b)) : all.sort(([, a], [, b]) => b - a).slice(0, 12);
  const score = scale === 10 ? recommendScore(q.distribution) : null;
  return (
    <Section title={q.question_text} about={q.average === null ? t('{n} answers', { n: pretty(q.response_count) }) : t('{n} answers, {average} on average', { n: pretty(q.response_count), average: pretty(q.average, 1) })}>
      {sorted.length ? <Bars bars={sorted.map(([name, n]) => ({ id: name, name, value: n, shown: `${pretty(n)}  ${percent(q.response_count > 0 ? n / q.response_count : 0)}` }))} /> : <Nothing title={t('No answers yet')} />}
      {score === null ? null : <Text size="sm" muted>{t('Would recommend it: {score}. That is the part with 9 or 10 minus the part with 6 or less, from −100 to 100.', { score: pretty(score) })}</Text>}
    </Section>
  );
}

/** The newest answers, with the way to who gave them and to what they did in that visit. */
function Newest({ id }: { id: string }) {
  const router = useRouter();
  const clock = useClock();
  const answers = useAsk(['survey', id, 'answers'], (api, signal) => api.get<Answers<SurveyAnswer>>(`surveys/${id}/responses/`, { limit: 50 }, signal));
  const recorded = useRecorded((answers.data?.results ?? []).map((r) => r.session_id));
  return (
    <Section title={t('Newest answers')}>
      <Answer of={answers} height={400} isEmpty={(a) => a.results.length === 0} empty={<Nothing title={t('No answers yet')} />}>
        {(a) => a.results.map((r, i) => (
          <View key={r.uuid} className={`gap-1.5 py-3 ${i > 0 ? 'border-t border-border' : ''}`}>
            <View className="min-h-8 flex-row flex-wrap items-center justify-between gap-2">
              <Text size="sm" muted>{`${clock(Date.parse(r.submitted_at))}, ${shortId(r.distinct_id)}`}</Text>
              <View className="flex-row gap-1">
                {r.session_id && recorded.has(r.session_id) ? <Button size="sm" variant="ghost" onPress={() => router.push(pageOf('/replay', r.session_id!, { at: String(Date.parse(r.submitted_at)) }) as never)}>{t('Watch')}</Button> : null}
                <Button size="sm" variant="ghost" onPress={() => router.push(pageOf('/person', r.distinct_id) as never)}>{t('Person')}</Button>
              </View>
            </View>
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
  );
}

function Results({ survey: s }: { survey: Survey }) {
  const { act } = useDo();
  const stats = useAsk(['survey', s.id, 'stats'], (api, signal) => api.get<SurveyStats>(`surveys/${s.id}/stats/`, { include_per_question_stats: true }, signal));
  const n = (d: SurveyStats, event: string) => pretty(d.stats[event]?.unique_persons ?? 0);
  return (
    <Page
      title={s.name} about={t(surveyStage(s).name)} back={{ title: t('Surveys'), href: '/surveys' }}
      actions={(
        <View className="flex-row flex-wrap gap-2">
          {s.end_date ? (
            <Sure button={t('Go on')} harmless title={t('Ask again?')} yes={t('Go on')} onYes={() => act((api) => api.post(`surveys/${s.id}/resume/`), t('People see it now'))}>{t("People who haven't answered yet see it again.")}</Sure>
          ) : <Sure button={t('Stop')} title={t('Stop this survey?')} yes={t('Stop')} onYes={() => act((api) => api.post(`surveys/${s.id}/stop/`), t('It has stopped'))}>{t('Nobody sees it from then on. The answers stay.')}</Sure>}
          <DeleteSurvey survey={s} />
        </View>
      )}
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
              {(d.per_question_stats ?? []).filter((q) => q.question_type !== 'open' && q.question_type !== 'link').map((q) => <Result key={q.question_id} q={q} scale={s.questions.find((x) => x.id === q.question_id)?.scale} />)}
            </Columns>
          </View>
        )}
      </Answer>
      <Newest id={s.id} />
    </Page>
  );
}

function Show({ id }: { id: string }) {
  const answer = useAsk(['survey', id], (api, signal) => api.get<Survey>(`surveys/${encodeURIComponent(id)}/`, undefined, signal), { keep: false });
  const back = { title: t('Surveys'), href: '/surveys' };
  if (isGone(answer.error)) return <Gone title={t("This survey isn't here")} back={back} />;
  const s = answer.data;
  if (!s) return <Page title={t('Survey')} about=" " back={back}><Answer of={answer} height={400}>{() => null}</Answer></Page>;
  // Once people have answered it, its questions can't change any more.
  return s.start_date ? <Results survey={s} /> : <SurveyForm key={s.id} survey={s} />;
}

export default function SurveyPage() {
  const id = useParams().one('id');
  return id ? <Show key={id} id={id} /> : <SurveyForm />;
}
