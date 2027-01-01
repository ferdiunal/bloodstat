import { Text } from 'panelui-native/primitives/text';
import { View } from 'react-native';
import { RetentionView, stepName } from '@/components/answers.tsx';
import { Answer, Page, Section, useWide } from '@/components/page.tsx';
import { Pick, useEvents } from '@/components/picker.tsx';
import { Keep } from '@/components/saved.tsx';
import { Segments } from '@/components/segments.tsx';
import { useAsk } from '@/lib/data.tsx';
import { linkOf, readRetention, retentionQuery, type Every } from '@/lib/insights.ts';
import { useParams } from '@/lib/params.ts';

const PERIODS: { id: Every; label: string; count: number }[] = [
  { id: 'Day', label: 'Days', count: 14 }, { id: 'Week', label: 'Weeks', count: 9 }, { id: 'Month', label: 'Months', count: 7 },
];

export default function Retention() {
  const { one, set } = useParams();
  const wide = useWide();
  const choices = useEvents();
  const period = PERIODS.find((p) => p.id === one('every')) ?? PERIODS[1]!;
  const first = one('first') || '$pageview';
  const again = one('again') || first;
  const query = retentionQuery(period.id, period.count, first, again);
  const answer = useAsk(['retention', query], (api, signal) => api.insight<never>(query, signal));
  return (
    <Page
      title="Retention" about="Who comes back, and how long after the first time"
      actions={(
        <Segments of={PERIODS} value={period.id} onPick={(every) => set({ every })} label="Count in" width={280} />
      )}
    >
      <View className={wide ? 'flex-row gap-4' : 'gap-3'}>
        <View className={wide ? 'w-64 gap-1.5' : 'gap-1.5'}>
          <Text size="sm" muted>Did this for the first time</Text>
          <Pick search of={choices} value={first} label="Did this for the first time" onPick={(id) => set({ first: id })} />
        </View>
        <View className={wide ? 'w-64 gap-1.5' : 'gap-1.5'}>
          <Text size="sm" muted>And came back to do this</Text>
          <Pick search of={choices} value={again} label="And came back to do this" onPick={(id) => set({ again: id })} />
        </View>
      </View>
      <Section
        title="Came back" about="Paler cells are periods that are still going on."
        action={<Keep name={`Who comes back after ${stepName(first)}`} query={{ ...query, bloodstat_page: linkOf('/retention', { every: period.id, first, again }) }} />}
      >
        <Answer<never> of={answer} height={360}>{(r) => <RetentionView rows={readRetention(r)} every={period.id} />}</Answer>
      </Section>
    </Page>
  );
}
