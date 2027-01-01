import { Button } from 'panelui-native/components/button';
import { Dialog } from 'panelui-native/components/dialog';
import { Input } from 'panelui-native/components/input';
import { useState } from 'react';
import { View } from 'react-native';
import type { Page as Answers, Saved as SavedChart } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { eventName } from '@/lib/format.ts';
import { t } from '@/lib/i18n.ts';
import { linkTo, lookOf, readFunnel, readRetention, readTrends, stepsOf, type Every, type Interval } from '@/lib/insights.ts';
import { FunnelView, RetentionView, SqlView, TrendsView } from './answers.tsx';
import { Sure, useDo } from './do.tsx';
import { useEscape } from './escape.ts';
import { Answer, Section } from './page.tsx';

function Result({ chart }: { chart: SavedChart }) {
  const q = chart.query;
  const key = ['saved', chart.id, q];
  const sql = useAsk([...key, 'sql'], (api, signal) => api.sql(q.source?.query ?? '', signal), { enabled: !!q.source });
  const insight = useAsk([...key, 'insight'], (api, signal) => api.insight<never>(q, signal), { enabled: !q.source });
  if (q.source) return <Answer of={sql}>{(t) => <SqlView table={t} look={lookOf(q.display)} rows={10} height={220} />}</Answer>;
  return (
    <Answer<never> of={insight}>
      {(r) => {
        if (q.kind === 'FunnelsQuery') return <FunnelView parts={readFunnel(r)} steps={stepsOf(q)} />;
        if (q.kind === 'RetentionQuery') return <RetentionView rows={readRetention(r)} every={(q.retentionFilter?.period ?? 'Day') as Every} />;
        return <TrendsView {...readTrends(r, eventName)} interval={(q.interval ?? 'day') as Interval} height={220} />;
      }}
    </Answer>
  );
}

export function SavedCard({ chart, onOpen }: { chart: SavedChart; onOpen: (href: string) => void }) {
  const { act } = useDo();
  const href = linkTo(chart.query);
  return (
    <Section
      title={chart.name}
      action={(
        <View className="flex-row">
          {href ? <Button size="sm" variant="ghost" onPress={() => onOpen(href)}>{t('Edit')}</Button> : null}
          <Sure button={t('Remove')} variant="ghost" title={t('Remove “{chart}”?', { chart: chart.name })} yes={t('Remove')} onYes={() => act((api) => api.remove(`insights/${chart.id}/`))}>
            {t("It goes from Bloodstat's own overview too. The events stay.")}
          </Sure>
        </View>
      )}
    >
      <Result chart={chart} />
    </Section>
  );
}

/** The charts that somebody put on the overview, here or on Bloodstat's own pages. */
export function useSaved(): SavedChart[] {
  return useAsk(['insights'], (api, signal) => api.get<Answers<SavedChart>>('insights/', { limit: 50 }, signal)).data?.results ?? [];
}

/** Puts a chart on the overview. */
export function Keep({ query, name }: { query: object; name: string }) {
  const { busy, act } = useDo();
  const [open, setOpen] = useState(false);
  const [title, setTitle] = useState(name);
  useEscape(open, () => setOpen(false));
  const keep = async () => {
    if (await act((api) => api.post('insights/', { name: title.trim() || name, query }), t('It is on the overview now'))) setOpen(false);
  };
  return (
    <>
      <Button size="sm" variant="outline" onPress={() => { setTitle(name); setOpen(true); }}>{t('Add to overview')}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <Dialog.Content closeLabel={t('Close')}>
          <Dialog.Title>{t('Add to overview')}</Dialog.Title>
          <Input label={t('Title')} value={title} onChangeText={setTitle} onSubmitEditing={() => void keep()} />
          <Dialog.Footer>
            <Button variant="outline" onPress={() => setOpen(false)}>{t('Cancel')}</Button>
            <Button loading={busy} onPress={() => void keep()}>{t('Add')}</Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog>
    </>
  );
}
