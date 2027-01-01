import { useRouter } from 'expo-router';
import { CodeBlock } from 'panelui-native/components/code-block';
import { Slider } from 'panelui-native/components/slider';
import { Switch } from 'panelui-native/components/switch';
import { Text } from 'panelui-native/primitives/text';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button } from 'panelui-native/components/button';
import { Sure, useDo } from '@/components/do.tsx';
import { FlagForm } from '@/components/flagform.tsx';
import { Bars, Row } from '@/components/lists.tsx';
import { Answer, Beside, Gone, isGone, Nothing, Page, Section } from '@/components/page.tsx';
import { useCohortName } from '@/components/things.ts';
import type { Experiment, Flag, Page as Answers } from '@/lib/api.ts';
import { useAsk, useSql } from '@/lib/data.tsx';
import { percent, pretty, show } from '@/lib/format.ts';
import { m, t } from '@/lib/i18n.ts';
import { conditionsOf, withShare } from '@/lib/flags.ts';
import { pageOf } from '@/lib/pages.ts';
import { useParams } from '@/lib/params.ts';
import { quote } from '@/lib/sql.ts';

function Group({ flag, at }: { flag: Flag; at: number }) {
  const { busy, act } = useDo();
  const group = flag.filters.groups![at]!;
  const saved = group.rollout_percentage ?? 100;
  const [share, setShare] = useState(saved);
  useEffect(() => setShare(saved), [saved]);
  const conditions = conditionsOf(group, useCohortName());
  return (
    <View className="gap-3">
      <Text size="sm">{conditions.length ? t('People where {conditions}', { conditions: conditions.join(` ${t('and')} `) }) : t('Everybody')}{group.variant ? `. ${t('They get {variant}.', { variant: group.variant })}` : ''}</Text>
      <Slider
        label={t('Part that gets it')} min={0} max={100} step={1} value={share} onValueChange={setShare} showValue formatValue={(v) => percent(v / 100)} disabled={busy}
        onValueCommit={(v) => { if (v !== saved) void act((api) => api.patch(`feature_flags/${flag.id}/`, withShare(flag, at, v)), t('{share} get {flag} now', { share: percent(v / 100), flag: flag.key })).then((ok) => { if (!ok) setShare(saved); }); }}
      />
    </View>
  );
}

const ANSWERS: Record<string, string> = { true: m('On'), false: m('Off') };

/** What the app gets with the flag, for each variant that has something. */
function Payloads({ flag }: { flag: Flag }) {
  const all = Object.entries(flag.filters.payloads ?? {}).filter(([, v]) => v !== null && v !== undefined && v !== '');
  if (!all.length) return null;
  return (
    <Section title={t('Value for the app')}>
      {all.map(([key, v]) => (
        <View key={key} className="gap-1.5">
          {key === 'true' ? null : <Text size="sm" weight="medium">{key}</Text>}
          <CodeBlock language="json" code={typeof v === 'string' ? v : JSON.stringify(v)} />
        </View>
      ))}
    </Section>
  );
}

function Show({ id, edit }: { id: string; edit: boolean }) {
  const router = useRouter();
  const { busy, act } = useDo();
  const answer = useAsk(['flag', id], (api, signal) => api.get<Flag>(`feature_flags/${encodeURIComponent(id)}/`, undefined, signal), { keep: false });
  const flag = answer.data;
  const used = useSql(
    `SELECT toString(properties.$feature_flag_response) AS got, uniq(person_id) AS people FROM events WHERE event = '$feature_flag_called' AND properties.$feature_flag = ${quote(flag?.key ?? '')} AND timestamp > now() - INTERVAL 30 DAY GROUP BY got ORDER BY people DESC LIMIT 20`,
    { enabled: !!flag });
  const experiments = useAsk(['experiments'], (api, signal) => api.get<Answers<Experiment>>('experiments/', { limit: 1000 }, signal), { enabled: !!flag?.experiment_set?.length });
  const back = { title: t('Flags'), href: '/feature-flags' };
  if (isGone(answer.error)) return <Gone title={t("This flag isn't here")} back={back} />;
  if (edit && flag) return <FlagForm key={flag.id} flag={flag} />;
  const variants = flag?.filters.multivariate?.variants ?? [];
  const groups = flag?.filters.groups ?? [];
  const mine = (experiments.data?.results ?? []).filter((x) => flag?.experiment_set?.includes(x.id));
  return (
    <Page
      title={flag?.key ?? t('Flag')} about={flag?.name || ' '} back={back}
      actions={flag ? (
        <View className="flex-row flex-wrap items-center gap-2">
          <View className="mr-2 flex-row items-center gap-3">
            <Text size="sm">{flag.active ? t('On') : t('Off')}</Text>
            <Switch value={flag.active} disabled={busy} accessibilityLabel={t('{flag} is on', { flag: flag.key })} onValueChange={(active) => void act((api) => api.patch(`feature_flags/${flag.id}/`, { active }), active ? t('{flag} is on', { flag: flag.key }) : t('{flag} is off', { flag: flag.key }))} />
          </View>
          <Button size="sm" variant="outline" onPress={() => router.push(pageOf('/flag', flag.id, { edit: '1' }) as never)}>{t('Edit')}</Button>
          <Sure
            button={t('Delete')} title={t('Delete {name}?', { name: flag.key })} yes={t('Delete it')}
            onYes={async () => { const ok = await act((api) => api.remove(`feature_flags/${flag.id}/`), t('{name} is deleted', { name: flag.key }), flag.id); if (ok) router.dismissTo('/feature-flags' as never); return ok; }}
          >{t('Apps that ask for it get nothing from then on.')}</Sure>
        </View>
      ) : null}
    >
      <Answer of={answer} height={400}>
        {(f) => (
          <Beside width={420} side={(
            <>
              <Section title={t('What people got')} about={t('In the last 30 days')}>
                <Answer of={used} height={90} isEmpty={(x) => x.rows.length === 0} empty={<Nothing title={t('Nobody asked for it')} />}>
                  {(x) => <Bars bars={x.rows.map((r) => ({ id: String(r[0]), name: String(r[0]) in ANSWERS ? t(ANSWERS[String(r[0])]!) : show(r[0]), value: Number(r[1]), shown: pretty(Number(r[1])) }))} />}
                </Answer>
              </Section>
              <Section title={t('In your code')}>
                <CodeBlock language="js" code={variants.length ? `const variant = posthog.getFeatureFlag('${f.key}')` : `if (posthog.isFeatureEnabled('${f.key}')) {\n  // …\n}`} />
              </Section>
              {mine.length ? <Section title={t('Experiments that use it')}><View>{mine.map((x, i) => <Row key={x.id} title={x.name} last={i === mine.length - 1} onPress={() => router.push(pageOf('/experiment', x.id) as never)} />)}</View></Section> : null}
            </>
          )}>
            <Section title={t('Who gets it')} about={groups.length > 1 ? t('Somebody gets it if they fit into one of these groups.') : undefined}>
              {groups.length ? groups.map((_, i) => (
                <View key={i} className={i > 0 ? 'border-t border-border pt-4' : ''}><Group flag={f} at={i} /></View>
              )) : <Nothing title={t('Nobody')}>{t('This flag has no group of people.')}</Nothing>}
              {f.creation_context === 'experiments' || f.experiment_set?.length ? <Text size="sm" muted>{t('An experiment uses this flag. A change here changes who takes part.')}</Text> : null}
            </Section>
            {variants.length ? (
              <Section title={t('Variants')}>
                <Bars bars={variants.map((v) => ({ id: v.key, name: v.key, about: v.name, value: v.rollout_percentage, shown: percent(v.rollout_percentage / 100) }))} />
              </Section>
            ) : null}
            <Payloads flag={f} />
          </Beside>
        )}
      </Answer>
    </Page>
  );
}

export default function FlagPage() {
  const { one } = useParams();
  const id = one('id');
  return id ? <Show key={id} id={id} edit={one('edit') === '1'} /> : <FlagForm />;
}
