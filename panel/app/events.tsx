import { Switch } from 'panelui-native/components/switch';
import { Text } from 'panelui-native/primitives/text';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import { TimeChart } from '@/components/charts.tsx';
import { EventList } from '@/components/events.tsx';
import { Figure } from '@/components/lists.tsx';
import { Answer, Nothing, Page, Section, useWide } from '@/components/page.tsx';
import { Pick, useEvents } from '@/components/picker.tsx';
import { useSql } from '@/lib/data.tsx';
import { hourName, pretty } from '@/lib/format.ts';
import { useParams } from '@/lib/params.ts';
import { useBloodstat } from '@/lib/session.tsx';
import { eventsSql, LIVE_SQL, quote, readEvent } from '@/lib/sql.ts';
import { readWall, toWall } from '@/lib/time.ts';

const MINUTE = 60_000;
const MINUTES = 60;

export default function Events() {
  const { one, set } = useParams();
  const event = one('event');
  const [live, setLive] = useState(true);
  const every = live ? 5000 : undefined;
  const wide = useWide();
  const { project } = useBloodstat();
  const choices = useEvents();
  const list = useSql(eventsSql({ event: event || undefined }), { every });
  const here = useSql(LIVE_SQL, { every });
  const minutes = useSql(`SELECT toStartOfMinute(timestamp) AS t, count() FROM events WHERE timestamp > now() - INTERVAL ${MINUTES} MINUTE${event ? ` AND event = ${quote(event)}` : ''} GROUP BY t`, { every });
  const events = useMemo(() => (list.data?.rows ?? []).map(readEvent), [list.data]);
  const { times, data } = useMemo(() => {
    const end = Math.floor(toWall(minutes.dataUpdatedAt || Date.now(), project.timezone) / MINUTE) * MINUTE;
    const counts = new Map((minutes.data?.rows ?? []).map((r) => [readWall(String(r[0])), Number(r[1])]));
    const all = Array.from({ length: MINUTES }, (_, i) => end - (MINUTES - 1 - i) * MINUTE);
    return { times: all, data: all.map((t) => counts.get(t) ?? 0) };
  }, [minutes.data, minutes.dataUpdatedAt, project.timezone]);

  return (
    <Page
      title="Live events" about={`Times are in ${project.timezone.replaceAll('_', ' ')}`}
      actions={(
        <View className="flex-row items-center gap-4">
          <Pick className="w-48" search of={[{ id: '', label: 'All events' }, ...choices]} value={event} label="Event" onPick={(id) => set({ event: id || undefined })} />
          <View className="flex-row items-center gap-2"><Text size="sm">Live</Text><Switch value={live} onValueChange={setLive} accessibilityLabel="Live" /></View>
        </View>
      )}
    >
      <Section>
        <View className={wide ? 'flex-row items-center gap-8' : 'gap-4'}>
          <View className={wide ? 'gap-5' : 'flex-row gap-8'}>
            <Figure value={pretty(Number(here.data?.rows[0]?.[0] ?? 0))} name="here now" />
            <Figure value={pretty(data.reduce((a, b) => a + b, 0))} name="events in an hour" />
          </View>
          <View className={wide ? 'min-w-0 flex-1' : ''}>
            <Answer of={minutes} height={180}>
              {() => <TimeChart height={180} times={times} nameOf={hourName} label="Events each minute" open curves={[{ key: 'n', name: 'events', data, colour: 1 }]} />}
            </Answer>
          </View>
        </View>
      </Section>
      <Section title="Newest first">
        <Answer of={list} height={600} isEmpty={(t) => t.rows.length === 0} empty={<Nothing title="No events yet">They show up here as soon as they come in.</Nothing>}>
          {() => <EventList events={events} />}
        </Answer>
      </Section>
    </Page>
  );
}
