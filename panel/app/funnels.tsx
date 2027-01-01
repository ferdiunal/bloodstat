import { Button } from 'panelui-native/components/button';
import { Text } from 'panelui-native/primitives/text';
import { View } from 'react-native';
import { FunnelView, stepName } from '@/components/answers.tsx';
import { Answer, Beside, Nothing, Page, RangeTabs, Section } from '@/components/page.tsx';
import { Pick, useEvents } from '@/components/picker.tsx';
import { Keep } from '@/components/saved.tsx';
import { useInk } from '@/components/theme.ts';
import { useAsk, useSql, useView } from '@/lib/data.tsx';
import { funnelQuery, linkOf, readFunnel, SPLITS, stepFrom, windowOf, WINDOWS } from '@/lib/insights.ts';
import { useParams } from '@/lib/params.ts';
import X from 'lucide-react-native/icons/x';

const MOST = 12;
// What a visit to most sites goes through, for somebody who hasn't said anything yet.
const USUAL = "SELECT event, uniq(person_id) AS n FROM events WHERE timestamp > now() - INTERVAL 30 DAY AND (event = '$pageview' OR event NOT LIKE '$%') GROUP BY event ORDER BY n DESC, event LIMIT 3";

export default function Funnels() {
  const { range } = useView();
  const { one, many, set } = useParams();
  // The address says what the funnel is, so that a link to it works.
  const ink = useInk();
  const choices = useEvents(true);
  const given = many('s');
  const usual = useSql(USUAL, { enabled: given.length === 0 });
  const steps = (given.length ? given : (usual.data?.rows ?? []).map((r) => String(r[0]))).slice(0, MOST);
  const within = windowOf(one('within')).id;
  const by = SPLITS.some((s) => s.id === one('by')) ? one('by') : '';
  const query = funnelQuery(steps.map(stepFrom), range, within, by);
  const answer = useAsk(['funnel', query], (api, signal) => api.insight<never>(query, signal), { enabled: steps.length > 1 });
  const change = (next: string[]) => set({ s: next });

  return (
    <Page title="Funnels" about="How many people go from one step to the next, and where they stop" actions={<RangeTabs />}>
      <Beside width={320} side={(
        <Section title="Steps">
          <View className="gap-2">
            {steps.map((s, i) => (
              <View key={`${i}${s}`} className="flex-row items-center gap-1.5">
                <Text size="sm" muted className="w-5 tabular-nums">{i + 1}</Text>
                <Pick className="min-w-0 flex-1" search of={choices} value={s} label={`Step ${i + 1}`} onPick={(id) => change(steps.map((x, k) => (k === i ? id : x)))} />
                <Button size="icon" variant="ghost" disabled={steps.length <= 2} accessibilityLabel={`Remove step ${i + 1}`} onPress={() => change(steps.filter((_, k) => k !== i))}>
                  <X size={16} color={ink['muted-foreground']} />
                </Button>
              </View>
            ))}
            {steps.length < MOST ? (
              <View className="flex-row items-center gap-1.5">
                <Text size="sm" muted className="w-5 tabular-nums">{steps.length + 1}</Text>
                <Pick className="min-w-0 flex-1" search of={choices} value="" label="Next step" onPick={(id) => change([...steps, id])} />
                <View className="w-10" />
              </View>
            ) : null}
          </View>
          <View className="gap-1.5">
            <Text size="sm" muted>All steps within</Text>
            <Pick of={WINDOWS} value={within} label="All steps within" onPick={(id) => set({ within: id })} />
          </View>
          <View className="gap-1.5">
            <Text size="sm" muted>Split by</Text>
            <Pick of={SPLITS} value={by} label="Split by" onPick={(id) => set({ by: id || undefined })} />
          </View>
        </Section>
      )}>
        <Section
          title={steps.length > 1 ? `From ${stepName(steps[0]!)} to ${stepName(steps.at(-1)!)}` : 'Funnel'}
          action={steps.length > 1 ? <Keep name={`From ${stepName(steps[0]!)} to ${stepName(steps.at(-1)!)}`} query={{ ...query, bloodstat_page: linkOf('/funnels', { range, s: steps, within, by }) }} /> : null}
        >
          {steps.length > 1 || usual.isPending ? (
            <Answer<never> of={answer} height={320}>{(r) => <FunnelView parts={readFunnel(r)} steps={steps} />}</Answer>
          ) : <Nothing title="A funnel needs two steps">Choose what people do first, and what you want them to do after that.</Nothing>}
        </Section>
      </Beside>
    </Page>
  );
}
