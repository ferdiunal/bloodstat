import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { View } from 'react-native';
import { shortId, useClock } from '@/components/events.tsx';
import { Facts } from '@/components/lists.tsx';
import { Answer, Gone, isGone, Page, Section } from '@/components/page.tsx';
import { useRecorded } from '@/components/recorded.ts';
import type { EventDetail } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { eventName, show } from '@/lib/format.ts';
import { t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { useParams } from '@/lib/params.ts';

/** Everything that is known about one event. */
export default function EventPage() {
  const id = useParams().one('id');
  const router = useRouter();
  const clock = useClock();
  const answer = useAsk(['event', id], (api, signal) => api.get<EventDetail>(`events/${encodeURIComponent(id)}/`, undefined, signal), { keep: false, enabled: !!id });
  const e = answer.data;
  const visit = typeof e?.properties.$session_id === 'string' ? e.properties.$session_id : null;
  const recorded = useRecorded([visit]);
  const back = { title: t('Live events'), href: '/events' };
  if (!id || isGone(answer.error)) return <Gone title={t("This event isn't here")} back={back} />;
  return (
    <Page
      title={e ? eventName(e.event) : t('Event')} about={e ? t('{time}, by {person}', { time: clock(Date.parse(e.timestamp), true), person: shortId(e.distinct_id) }) : ' '} back={back}
      actions={e ? (
        <View className="flex-row flex-wrap gap-2">
          {visit && recorded.has(visit) ? <Button size="sm" onPress={() => router.push(pageOf('/replay', visit, { at: String(Date.parse(e.timestamp)) }) as never)}>{t('Watch the visit')}</Button> : null}
          <Button size="sm" variant="outline" onPress={() => router.push(pageOf('/person', e.distinct_id) as never)}>{t('About this person')}</Button>
        </View>
      ) : null}
    >
      <Section>
        <Answer of={answer} height={400}>
          {(d) => <Facts of={Object.entries(d.properties).sort(([a], [b]) => Number(a.startsWith('$')) - Number(b.startsWith('$'))).map(([k, v]) => [k, show(v)])} />}
        </Answer>
      </Section>
    </Page>
  );
}
