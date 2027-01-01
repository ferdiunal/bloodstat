import { Chip } from 'panelui-native/components/chip';
import { View } from 'react-native';
import { TrendsView } from '@/components/answers.tsx';
import { Bars } from '@/components/lists.tsx';
import { Actions, Answer, Page, RangeTabs, Section } from '@/components/page.tsx';
import { Pick, useEvents } from '@/components/picker.tsx';
import { Keep } from '@/components/saved.tsx';
import { useScope } from '@/components/scope.tsx';
import { Segments } from '@/components/segments.tsx';
import { useAsk, useView } from '@/lib/data.tsx';
import { eventName, pretty } from '@/lib/format.ts';
import { m, said, t } from '@/lib/i18n.ts';
import { readTrends, SPLITS, trendsQuery, type Count, type Interval } from '@/lib/insights.ts';
import { useParams } from '@/lib/params.ts';

const INTERVALS: { id: Interval; label: string }[] = [{ id: 'hour', label: m('Hours') }, { id: 'day', label: m('Days') }, { id: 'week', label: m('Weeks') }, { id: 'month', label: m('Months') }];
const COUNTS: { id: Count; label: string }[] = [{ id: 'dau', label: m('People') }, { id: 'total', label: m('Times') }];
const FITTING: Record<string, Interval> = { '24h': 'hour', '7d': 'day', '30d': 'day', '90d': 'week', all: 'week' };

export default function Trends() {
  const { range } = useView();
  const { one, many, set } = useParams();
  const choices = useEvents();
  const scope = useScope(true);
  const events = (many('e').length ? many('e') : ['$pageview']).slice(0, 5);
  const count: Count = one('count') === 'total' ? 'total' : 'dau';
  const interval = INTERVALS.find((i) => i.id === one('each'))?.id ?? FITTING[range]!;
  // With several events, a split would make more lines than anybody can tell apart.
  const by = events.length === 1 && SPLITS.some((s) => s.id === one('by')) ? one('by') : '';
  const query = { ...trendsQuery(events, count, range, interval, by), ...scope.ask };
  const answer = useAsk(['trends', query], (api, signal) => api.insight<never>(query, signal));
  const title = events.map(eventName).join(', ');
  return (
    <Page title={t('Trends')} about={t('How often things happen, next to each other')} actions={<Actions>{scope.button}<RangeTabs /></Actions>}>
      {scope.box}
      <View className="flex-row flex-wrap items-center gap-2">
        {events.map((e) => (
          <View key={e} className="justify-center"><Chip variant="default" onClose={events.length > 1 ? () => set({ e: events.filter((x) => x !== e) }) : undefined}>{eventName(e)}</Chip></View>
        ))}
        {events.length < 5 ? <Pick className="w-44" search of={choices.filter((c) => !events.includes(c.id))} value="" label={t('Add an event')} onPick={(id) => set({ e: [...events, id], by: undefined })} /> : null}
      </View>
      <View className="flex-row flex-wrap items-center gap-3">
        <Segments of={said(COUNTS)} value={count} onPick={(c) => set({ count: c })} label={t('Count')} width={208} />
        <Pick className="w-32" of={said(INTERVALS)} value={interval} label={t('Each point is')} onPick={(id) => set({ each: id })} />
        {events.length === 1 ? <Pick className="w-40" of={said(SPLITS)} value={by} label={t('Split by')} onPick={(id) => set({ by: id || undefined })} /> : null}
      </View>
      <Section title={title} action={<Keep name={title} query={query} />}>
        <Answer<never> of={answer} height={300}>{(r) => <TrendsView {...readTrends(r, eventName)} interval={interval} height={300} />}</Answer>
      </Section>
      <Section title={t('In total')} about={count === 'dau' ? t('The sum of all points. Somebody who came on two days counts twice.') : undefined}>
        <Answer<never> of={answer} height={120}>
          {(r) => <Bars bars={readTrends(r, eventName).lines.map((l) => ({ id: l.key, name: l.name, value: l.total, shown: pretty(l.total) }))} />}
        </Answer>
      </Section>
    </Page>
  );
}
