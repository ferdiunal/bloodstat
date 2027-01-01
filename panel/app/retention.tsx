import { Text } from 'panelui-native/primitives/text';
import { View } from 'react-native';
import { RetentionView, stepName } from '@/components/answers.tsx';
import { Actions, Answer, Page, Section, useWide } from '@/components/page.tsx';
import { Pick, useEvents } from '@/components/picker.tsx';
import { Keep } from '@/components/saved.tsx';
import { useScope } from '@/components/scope.tsx';
import { Segments } from '@/components/segments.tsx';
import { useAsk } from '@/lib/data.tsx';
import { m, said, t } from '@/lib/i18n.ts';
import { linkOf, readRetention, retentionQuery, type Every } from '@/lib/insights.ts';
import { useParams } from '@/lib/params.ts';

const PERIODS: { id: Every; label: string; count: number }[] = [
  { id: 'Day', label: m('Days'), count: 14 }, { id: 'Week', label: m('Weeks'), count: 9 }, { id: 'Month', label: m('Months'), count: 7 },
];

export default function Retention() {
  const { one, set } = useParams();
  const wide = useWide();
  const choices = useEvents();
  const scope = useScope(true);
  const period = PERIODS.find((p) => p.id === one('every')) ?? PERIODS[1]!;
  const first = one('first') || '$pageview';
  const again = one('again') || first;
  const query = { ...retentionQuery(period.id, period.count, first, again), ...scope.ask };
  const answer = useAsk(['retention', query], (api, signal) => api.insight<never>(query, signal));
  return (
    <Page
      title={t('Retention')} about={t('Who comes back, and how long after the first time')}
      actions={(
        <Actions>{scope.button}<Segments of={said(PERIODS)} value={period.id} onPick={(every) => set({ every })} label={t('Count in')} width={280} /></Actions>
      )}
    >
      {scope.box}
      <View className={wide ? 'flex-row gap-4' : 'gap-3'}>
        <View className={wide ? 'w-64 gap-1.5' : 'gap-1.5'}>
          <Text size="sm" muted>{t('Did this for the first time')}</Text>
          <Pick search of={choices} value={first} label={t('Did this for the first time')} onPick={(id) => set({ first: id })} />
        </View>
        <View className={wide ? 'w-64 gap-1.5' : 'gap-1.5'}>
          <Text size="sm" muted>{t('And came back to do this')}</Text>
          <Pick search of={choices} value={again} label={t('And came back to do this')} onPick={(id) => set({ again: id })} />
        </View>
      </View>
      <Section
        title={t('Came back')} about={t('Paler cells are periods that are still going on.')}
        action={<Keep name={t('Who comes back: {event}', { event: stepName(first) })} query={scope.ask.properties ? query : { ...query, bloodstat_page: linkOf('/retention', { every: period.id, first, again }) }} />}
      >
        <Answer<never> of={answer} height={360}>{(r) => <RetentionView rows={readRetention(r)} every={period.id} />}</Answer>
      </Section>
    </Page>
  );
}
