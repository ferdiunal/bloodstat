import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Input } from 'panelui-native/components/input';
import { Text } from 'panelui-native/primitives/text';
import { memo, useCallback, useMemo, useState } from 'react';
import { ScrollView, View } from 'react-native';
import { CODE } from '@/components/form.tsx';
import Heatmap from '@/components/heatmap.dom.tsx';
import { Bars } from '@/components/lists.tsx';
import { Actions, Answer, Beside, Nothing, Page, Section, useWide } from '@/components/page.tsx';
import { useRecordingText } from '@/components/recorded.ts';
import { Segments } from '@/components/segments.tsx';
import { useAsk, useView } from '@/lib/data.tsx';
import { counted, short } from '@/lib/format.ts';
import { countedHeat, HEAT_COLOURS, HEAT_KINDS, HEAT_SCREENS, readHeatPages, sumOf, type Heat, type HeatKind, type HeatScreen } from '@/lib/heat.ts';
import { m, said, t } from '@/lib/i18n.ts';
import { useLanguage } from '@/lib/language.tsx';
import { useParams } from '@/lib/params.ts';
import { useBloodstat } from '@/lib/session.tsx';
import { RANGES } from '@/lib/time.ts';

const Picture = memo(Heatmap);
/** Heat is kept by the day, so there is nothing shorter than a week. */
const SPANS = RANGES.filter((r) => r.id !== '24h');

/** Which colour is more. */
function Legend() {
  return (
    <View className="flex-row items-center gap-2">
      <Text size="sm" muted>{t('Few')}</Text>
      <View className="h-2.5 flex-row overflow-hidden rounded-full">{HEAT_COLOURS.slice(1).map((c) => <View key={c.at} style={{ width: 18, backgroundColor: `rgb(${c.rgba.slice(0, 3).join(', ')})` }} />)}</View>
      <Text size="sm" muted>{t('Many')}</Text>
    </View>
  );
}

function Chosen({ kind, screen, range, page }: { kind: HeatKind; screen: HeatScreen; range: string; page: string }) {
  const { api } = useBloodstat();
  const { language } = useLanguage();
  const read = useRecordingText();
  const shop = useCallback(() => api.file('/_/panel/shop.html'), [api]);
  const heat = useAsk(['heat', kind, screen, range, page], async (a, signal) => {
    const text = await a.page(`/heatmaps/places?kind=${kind}&screen=${screen}&range=${range}&page=${encodeURIComponent(page)}`, undefined, signal);
    // The one from before stays until the next one is there, so it says itself of which kind it is.
    return { id: `${kind} ${page} ${sumOf(text)}`, kind, heat: JSON.parse(text) as Heat };
  });
  return (
    <Answer of={heat} height={600}>
      {({ id, kind: shown, heat: h }) => (
        <View className="gap-3">
          <View className="flex-row flex-wrap items-center justify-between gap-x-6 gap-y-2">
            <Text weight="medium">{h.all ? t('{heat} by {people}', { heat: countedHeat(shown, h.all), people: counted(h.people, m('{n} visitor'), m('{n} visitors')) }) : t('Nothing of this kind here in this period')}</Text>
            {h.all ? <Legend /> : null}
          </View>
          <View className="overflow-hidden rounded-xl border border-border bg-muted">
            <Picture id={id} heat={h} kind={shown} language={language} read={read} shop={shop} dom={{ matchContents: true, scrollEnabled: false }} />
          </View>
        </View>
      )}
    </Answer>
  );
}

/** Where people click, move and scroll, on the page itself. */
export default function Heatmaps() {
  const { one, set } = useParams();
  const { range: chosen, setRange } = useView();
  const router = useRouter();
  const wide = useWide();
  const [find, setFind] = useState('');
  const range = chosen === '24h' ? '7d' : chosen;
  const kind = (HEAT_KINDS.find((k) => k.id === one('kind'))?.id ?? 'clicks');
  const screen = HEAT_SCREENS.find((s) => s.id === one('screen'))?.id ?? '';
  const answer = useAsk(['heat pages', kind, screen, range], async (api, signal) => readHeatPages(await api.page(`/heatmaps?kind=${kind}&screen=${screen}&range=${range}`, undefined, signal)));
  // If nobody chose, Bloodstat takes the kind of screen with more heat, and the warmest page.
  const now = answer.data;
  const page = one('page') || now?.page || '';
  const bars = useMemo(() => {
    const all = now?.pages ?? [];
    const shown = all.filter((p) => p.page.toLowerCase().includes(find.trim().toLowerCase()));
    return (all.some((p) => p.page === page) || !page || find ? shown : [...shown, { page, name: page.replace(/^https?:\/\/[^/]+/, ''), n: 0 }]).map((p) => ({ id: p.page, name: p.name || p.page, value: p.n, shown: short(p.n), on: p.page === page }));
  }, [now, page, find]);
  return (
    <Page
      title={t('Heatmaps')} about={t('Where people click, move and how far they scroll')}
      actions={<Segments of={SPANS.map((r) => ({ id: r.id, label: t(r.short) }))} value={range} onPick={setRange} label={t('Time')} width={280} />}
    >
      <Answer
        of={answer} height={600} isEmpty={(x) => x === null}
        empty={(
          <Section>
            <Nothing title={range === 'all' ? t('Nobody has clicked yet') : t('Nobody clicked in this period')} action={<Button size="sm" onPress={() => router.push('/setup' as never)}>{t('Set up')}</Button>}>
              {t("With PostHog's library on your site, clicks, movement and scrolling come in by themselves.")}
            </Nothing>
          </Section>
        )}
      >
        {(x) => x && (
          <Beside
            width={300}
            side={(
              <Section title={t('Pages')}>
                {x.pages.length > 8 ? <Input size="sm" value={find} onChangeText={setFind} placeholder={t('Search')} accessibilityLabel={t('Search')} {...CODE} /> : null}
                {bars.length ? <ScrollView style={{ maxHeight: wide ? 640 : 220 }} nestedScrollEnabled><Bars bars={bars} onPress={(b) => set({ page: b.id })} /></ScrollView> : <Text size="sm" muted>{t('No matches')}</Text>}
              </Section>
            )}
          >
            <Actions>
              <Segments of={said(HEAT_KINDS)} value={kind} onPick={(id) => set({ kind: id })} label={t('Kind of heat')} width={wide ? 460 : 340} />
              <Segments of={said(HEAT_SCREENS)} value={x.screen} onPick={(id) => set({ screen: id })} label={t('Kind of screen')} width={220} />
            </Actions>
            <Chosen kind={kind} screen={x.screen} range={range} page={page} />
          </Beside>
        )}
      </Answer>
    </Page>
  );
}
