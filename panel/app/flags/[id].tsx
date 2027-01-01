import { useLocalSearchParams } from 'expo-router';
import { CodeBlock } from 'panelui-native/components/code-block';
import { Slider } from 'panelui-native/components/slider';
import { Switch } from 'panelui-native/components/switch';
import { Text } from 'panelui-native/primitives/text';
import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button } from 'panelui-native/components/button';
import { useClassic, useDo } from '@/components/do.tsx';
import { Bars } from '@/components/lists.tsx';
import { Answer, Nothing, Page, Section, useWide } from '@/components/page.tsx';
import type { Flag } from '@/lib/api.ts';
import { useAsk, useSql } from '@/lib/data.tsx';
import { percent, pretty, show } from '@/lib/format.ts';
import { m, t } from '@/lib/i18n.ts';
import { conditionsOf, withShare } from '@/lib/flags.ts';
import { quote } from '@/lib/sql.ts';

function Group({ flag, at }: { flag: Flag; at: number }) {
  const { busy, act } = useDo();
  const group = flag.filters.groups![at]!;
  const saved = group.rollout_percentage ?? 100;
  const [share, setShare] = useState(saved);
  useEffect(() => setShare(saved), [saved]);
  const conditions = conditionsOf(group);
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

export default function FlagPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const wide = useWide();
  const open = useClassic();
  const { busy, act } = useDo();
  const answer = useAsk(['flag', id], (api, signal) => api.get<Flag>(`feature_flags/${id}/`, undefined, signal));
  const flag = answer.data;
  const used = useSql(
    `SELECT toString(properties.$feature_flag_response) AS got, uniq(person_id) AS people FROM events WHERE event = '$feature_flag_called' AND properties.$feature_flag = ${quote(flag?.key ?? '')} AND timestamp > now() - INTERVAL 30 DAY GROUP BY got ORDER BY people DESC LIMIT 20`,
    { enabled: !!flag });
  const variants = flag?.filters.multivariate?.variants ?? [];
  const groups = flag?.filters.groups ?? [];
  return (
    <Page
      title={flag?.key ?? t('Flag')} about={flag?.name || ' '} back={{ title: t('Flags'), href: '/flags' }}
      actions={flag ? (
        <View className="flex-row items-center gap-4">
          <Button size="sm" variant="outline" onPress={() => open(`/flag?id=${flag.id}`)}>{t('Edit in Bloodstat')}</Button>
          <Text size="sm">{flag.active ? t('On') : t('Off')}</Text>
          <Switch value={flag.active} disabled={busy} accessibilityLabel={t('{flag} is on', { flag: flag.key })} onValueChange={(active) => void act((api) => api.patch(`feature_flags/${flag.id}/`, { active }), active ? t('{flag} is on', { flag: flag.key }) : t('{flag} is off', { flag: flag.key }))} />
        </View>
      ) : null}
    >
      <Answer of={answer} height={400}>
        {(f) => (
          <View className={wide ? 'flex-row items-start gap-4' : 'gap-4'}>
            <View className={wide ? 'min-w-0 flex-1 gap-4' : 'gap-4'}>
              <Section title={t('Who gets it')} about={groups.length > 1 ? t('Somebody gets it if they fit into one of these groups.') : undefined}>
                {groups.length ? groups.map((_, i) => (
                  <View key={i} className={i > 0 ? 'border-t border-border pt-4' : ''}><Group flag={f} at={i} /></View>
                )) : <Nothing title={t('Nobody')}>{t('This flag has no group of people.')}</Nothing>}
                {f.creation_context === 'experiments' ? <Text size="sm" muted>{t('An experiment uses this flag. A change here changes who takes part.')}</Text> : null}
              </Section>
              {variants.length ? (
                <Section title={t('Variants')}>
                  <Bars bars={variants.map((v) => ({ id: v.key, name: v.key, about: v.name, value: v.rollout_percentage, shown: percent(v.rollout_percentage / 100) }))} />
                </Section>
              ) : null}
            </View>
            <View className={wide ? 'w-[420px] gap-4' : 'gap-4'}>
              <Section title={t('What people got')} about={t('In the last 30 days')}>
                <Answer of={used} height={90} isEmpty={(x) => x.rows.length === 0} empty={<Nothing title={t('Nobody asked for it')} />}>
                  {(x) => <Bars bars={x.rows.map((r) => ({ id: String(r[0]), name: String(r[0]) in ANSWERS ? t(ANSWERS[String(r[0])]!) : show(r[0]), value: Number(r[1]), shown: pretty(Number(r[1])) }))} />}
                </Answer>
              </Section>
              <Section title={t('In your code')}>
                <CodeBlock language="js" code={variants.length ? `const variant = posthog.getFeatureFlag('${f.key}')` : `if (posthog.isFeatureEnabled('${f.key}')) {\n  // …\n}`} />
              </Section>
            </View>
          </View>
        )}
      </Answer>
    </Page>
  );
}
