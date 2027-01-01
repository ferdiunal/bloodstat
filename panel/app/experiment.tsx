import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { CodeBlock } from 'panelui-native/components/code-block';
import { Text } from 'panelui-native/primitives/text';
import { View } from 'react-native';
import { StatusBadge, stepName } from '@/components/answers.tsx';
import { Sure, useDo } from '@/components/do.tsx';
import { ExperimentForm } from '@/components/experimentform.tsx';
import { Bars, Row } from '@/components/lists.tsx';
import { Answer, Beside, Gone, isGone, Nothing, Page, Section } from '@/components/page.tsx';
import type { Arm, Experiment, Metric, Outcome } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { daysOf, liftOf, MOVES, reach, STAGES, valueOf } from '@/lib/experiments.ts';
import { counted, percent, pretty } from '@/lib/format.ts';
import { m, t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { useParams } from '@/lib/params.ts';

const signed = (x: number): string => `${x > 0 ? '+' : ''}${percent(x)}`;

/** Where the difference lies with a probability of 95 %, around the line that stands for no difference. */
function Interval({ of: [low, high], wide, sure }: { of: [number, number]; wide: number; sure: boolean }) {
  const at = (x: number) => `${((Math.max(-wide, Math.min(wide, x)) + wide) / (2 * wide)) * 100}%` as const;
  const colour = !sure ? 'bg-muted-foreground' : low > 0 ? 'bg-success' : 'bg-destructive';
  return (
    <View className="h-6 justify-center" accessibilityLabel={t('Between {low} and {high}', { low: signed(low), high: signed(high) })}>
      <View className="h-px w-full bg-border" />
      <View className="absolute bottom-0 left-1/2 top-0 w-px bg-muted-foreground" />
      <View className={`absolute h-2.5 rounded-full ${colour}`} style={{ left: at(low), right: `${100 - parseFloat(at(high))}%` }} />
    </View>
  );
}

function ArmRow({ metric, arm, baseline, wide }: { metric: Metric; arm: Arm; baseline?: Arm; wide: number }) {
  const value = valueOf(metric, arm);
  const shown = value === null ? t('nobody yet') : metric.metric_type === 'funnel' ? percent(value) : pretty(value, 2);
  const lift = baseline ? liftOf(metric, baseline, arm) : null;
  const better = arm.chance_to_win;
  return (
    <View className="gap-2 border-t border-border py-3">
      <View className="flex-row items-baseline justify-between gap-3">
        <Text weight="semibold">{arm.key}<Text size="sm" muted>{`  ${counted(arm.number_of_samples, m('{n} person'), m('{n} people'))}`}</Text></Text>
        <Text weight="semibold" className="tabular-nums">{shown}{lift === null ? null : <Text size="sm" muted>{`  ${signed(lift)}`}</Text>}</Text>
      </View>
      {baseline && arm.credible_interval ? (
        <>
          <Interval of={arm.credible_interval} wide={wide} sure={!!arm.significant} />
          <View className="flex-row flex-wrap items-center justify-between gap-2">
            <Text size="sm" muted>{t('{share} sure it is between {low} and {high}', { share: percent(0.95), low: signed(arm.credible_interval[0]), high: signed(arm.credible_interval[1]) })}</Text>
            {better === null || better === undefined ? null : (
              <StatusBadge tone={!arm.significant ? 'plain' : better > 0.5 ? 'good' : 'bad'}>
                {arm.significant ? (better > 0.5 ? t('Better') : t('Worse')) : t('{share} chance that it is better', { share: percent(better) })}
              </StatusBadge>
            )}
          </View>
        </>
      ) : baseline ? <Text size="sm" muted>{t('Not enough people yet to say anything.')}</Text> : null}
    </View>
  );
}

function Results({ id, metrics }: { id: number; metrics: Metric[] }) {
  const answer = useAsk(['experiment', id, 'results', metrics], (api, signal) => Promise.all(metrics.map((m) => api.outcome(id, m, signal))));
  return (
    <Answer<Outcome[]> of={answer} height={300}>
      {(all) => {
        const wide = reach(all) * 1.1;
        const mixed = Math.max(0, ...all.map((o) => o.excluded_multiple_variants));
        return (
          <View className="gap-4">
            {all.map((o, i) => (
              <Section key={i} title={stepName(metrics[i]!.name ?? t('Goal {n}', { n: i + 1 }))} about={metrics[i]!.metric_type === 'funnel' ? t('Part of the people who did it') : t('For each person')}>
                <View>
                  <ArmRow metric={metrics[i]!} arm={o.baseline} wide={wide} />
                  {o.variant_results.map((a) => <ArmRow key={a.key} metric={metrics[i]!} arm={a} baseline={o.baseline} wide={wide} />)}
                </View>
              </Section>
            ))}
            {mixed > 0 ? <Text size="sm" muted>{t("{n} people saw more than one variant. They don't count.", { n: pretty(mixed) })}</Text> : null}
          </View>
        );
      }}
    </Answer>
  );
}

/** What an experiment that hasn't started will look at. */
function Plan({ of: e }: { of: Experiment }) {
  return (
    <>
      <Section><Nothing title={t("It hasn't started")}>{t('Put the flag in your app, and press Start. From then on people get one of the variants, and always the same one.')}</Nothing></Section>
      <Section title={t('What people should do more')}>
        <View>{e.metrics.map((x, i) => <Row key={i} title={stepName(x.name ?? t('Goal {n}', { n: i + 1 }))} about={x.metric_type === 'funnel' ? t('Part of the people who did it') : t('For each person')} last={i === e.metrics.length - 1} />)}</View>
      </Section>
    </>
  );
}

function Show({ id }: { id: string }) {
  const router = useRouter();
  const { act } = useDo();
  const answer = useAsk(['experiment', id], (api, signal) => api.get<Experiment>(`experiments/${encodeURIComponent(id)}/`, undefined, signal), { keep: false });
  const back = { title: t('Experiments'), href: '/experiments' };
  if (isGone(answer.error)) return <Gone title={t("This experiment isn't here")} back={back} />;
  const x = answer.data;
  const days = x ? daysOf(x, Date.now()) : null;
  const variants = x?.parameters.feature_flag_variants ?? [];
  return (
    <Page
      title={x?.name ?? t('Experiment')} back={back}
      about={x ? [t(STAGES[x.status]?.name ?? x.status), days === null ? '' : x.end_date ? counted(days, m('{n} day'), m('{n} days')) : counted(days, m('{n} day so far'), m('{n} days so far'))].filter(Boolean).join(', ') : ' '}
      actions={x ? (
        <View className="flex-row flex-wrap gap-2">
          {(MOVES[x.status] ?? []).map((next) => (next.move === 'end' ? (
            <Sure key={next.move} button={t(next.title)} title={t('Stop this experiment?')} yes={t('Stop')} onYes={() => act((api) => api.post(`experiments/${x.id}/end/`), t('It has stopped'))}>
              {t('The results stay as they are, and nobody new takes part.')}
            </Sure>
          ) : <Button key={next.move} size="sm" variant={next.move === 'pause' ? 'outline' : 'primary'} onPress={() => void act((api) => api.post(`experiments/${x.id}/${next.move}/`))}>{t(next.title)}</Button>))}
          {x.status === 'stopped' || x.status === 'complete' ? (
            <Sure button={t('Start over')} title={t('Start this experiment over?')} yes={t('Start over')} onYes={() => act((api) => api.post(`experiments/${x.id}/reset/`), t('It is as if it had never started'))}>
              {t('Its results go, and you can press Start again. The events stay.')}
            </Sure>
          ) : null}
          <Sure
            button={t('Delete')} title={t('Delete {name}?', { name: x.name })} yes={t('Delete it')}
            onYes={async () => { const ok = await act((api) => api.remove(`experiments/${x.id}/`), t('{name} is deleted', { name: x.name }), x.id); if (ok) router.dismissTo('/experiments' as never); return ok; }}
          >{t('Its flag stays.')}</Sure>
        </View>
      ) : null}
    >
      <Answer of={answer} height={400}>
        {(e) => (
          <Beside width={384} side={(
            <>
              <Section title={t('In your code')}><CodeBlock language="js" code={`const variant =\n  posthog.getFeatureFlag('${e.feature_flag_key}')`} /></Section>
              <Section title={t('Variants')}>
                <Bars bars={variants.map((v) => ({ id: v.key, name: v.key, about: v.name, value: v.rollout_percentage, shown: percent(v.rollout_percentage / 100) }))} />
                {e.feature_flag ? <Button size="sm" variant="outline" className="self-start" onPress={() => router.push(pageOf('/flag', e.feature_flag!.id) as never)}>{t('Open the flag {flag}', { flag: e.feature_flag_key })}</Button> : null}
              </Section>
              {e.status !== 'draft' && variants.length ? (
                <Section title={t('Give everybody one variant')} about={e.end_date ? undefined : t('This ends the experiment.')}>
                  <View className="flex-row flex-wrap gap-2">
                    {variants.map((v) => (
                      <Sure
                        key={v.key} button={v.key} title={t('Give everybody {variant}?', { variant: v.key })} yes={t('Give everybody {variant}', { variant: v.key })} harmless
                        onYes={() => act((api) => api.post(`experiments/${e.id}/ship_variant/`, { variant_key: v.key, release_to_everyone: true }), t('Everybody gets {variant} now', { variant: v.key }))}
                      >
                        {t('The flag {flag} answers {variant} for everybody from then on.', { flag: e.feature_flag_key, variant: v.key })}
                      </Sure>
                    ))}
                  </View>
                </Section>
              ) : null}
            </>
          )}>
            {e.status === 'draft' ? <Plan of={e} /> : e.metrics.length ? <Results id={e.id} metrics={e.metrics} /> : <Section><Nothing title={t('It has no goal')} /></Section>}
          </Beside>
        )}
      </Answer>
    </Page>
  );
}

export default function ExperimentPage() {
  const id = useParams().one('id');
  return id ? <Show key={id} id={id} /> : <ExperimentForm />;
}
