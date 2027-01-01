import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Drawer } from 'panelui-native/components/drawer';
import { Text } from 'panelui-native/primitives/text';
import { useCallback, useState, type ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import type { EventDetail } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { dayName, eventName, hourName, show } from '@/lib/format.ts';
import { t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { useBloodstat } from '@/lib/session.tsx';
import type { EventRow } from '@/lib/sql.ts';
import { toWall } from '@/lib/time.ts';
import { useEscape } from './escape.ts';
import { Facts } from './lists.tsx';
import { Answer, useWide } from './page.tsx';

/** When something happened, on the clock of the server. */
export function useClock(): (ms: number, seconds?: boolean) => string {
  const { project } = useBloodstat();
  return (ms, seconds) => {
    const wall = toWall(ms, project.timezone);
    const today = dayName(toWall(Date.now(), project.timezone)) === dayName(wall);
    return `${today ? '' : `${dayName(wall)}, `}${hourName(wall)}${seconds ? `:${String(new Date(wall).getUTCSeconds()).padStart(2, '0')}` : ''}`;
  };
}

/** Somebody without a name gets the beginning of what the library calls them. */
export const whoIs = (e: { name: string | null; distinctId: string }): string => e.name ?? shortId(e.distinctId);
export const shortId = (id: string): string => (/^[0-9a-f-]{32,}$/i.test(id) ? t('Visitor {id}', { id: id.slice(-4) }) : id);

/** Everything that is known about an event. */
function Detail({ event, onPerson }: { event: EventRow; onPerson?: (id: string) => void }) {
  const more = useAsk(['event', event.id], (api, signal) => api.get<EventDetail>(`events/${event.id}/`, undefined, signal), { keep: false });
  return (
    <View className="gap-4">
      {onPerson ? <Button size="sm" variant="outline" className="self-start" onPress={() => onPerson(event.distinctId)}>{t('About this person')}</Button> : null}
      <Answer of={more} height={320}>
        {(d) => <Facts of={Object.entries(d.properties).sort(([a], [b]) => Number(a.startsWith('$')) - Number(b.startsWith('$'))).map(([k, v]) => [k, show(v)])} />}
      </Answer>
    </View>
  );
}

/** What opens when somebody presses an event. */
export function useEventDrawer(people = true): { open: (e: EventRow) => void; drawer: ReactNode } {
  const [event, setEvent] = useState<EventRow | null>(null);
  const [shown, setShown] = useState(false);
  const wide = useWide();
  const clock = useClock();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  useEscape(shown, () => setShown(false));
  const open = useCallback((e: EventRow) => { setEvent(e); setShown(true); }, []);
  return {
    open,
    drawer: (
      <Drawer open={shown} onOpenChange={setShown}>
        <Drawer.Content side={wide ? 'end' : 'bottom'} size="lg">
          {event ? (
            <>
              <Drawer.Header title={eventName(event.event)} description={t('{time}, by {person}', { time: clock(event.at, true), person: whoIs(event) })} />
              <Drawer.Body contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
                <Detail event={event} onPerson={people ? (id) => { setShown(false); router.push(pageOf('/person', id) as never); } : undefined} />
              </Drawer.Body>
            </>
          ) : null}
        </Drawer.Content>
      </Drawer>
    ),
  };
}

interface EventLineProps { event: EventRow; onOpen: (e: EventRow) => void; last?: boolean; /** False on the page of a person. */ people?: boolean }

export function EventLine({ event: e, onOpen, last, people = true }: EventLineProps) {
  const wide = useWide();
  const clock = useClock();
  return (
    <View className={last ? '' : 'border-b border-border'}>
      <Pressable accessibilityRole="button" onPress={() => onOpen(e)} className="-mx-2 min-h-11 flex-row items-center gap-3 rounded-md px-2 py-2 active:opacity-60 web:hover:bg-muted">
        <Text size="sm" muted className={wide ? 'w-28 tabular-nums' : 'w-16 tabular-nums'} numberOfLines={2}>{clock(e.at, wide || !people)}</Text>
        <View className={wide ? 'min-w-0 flex-1 flex-row items-center gap-3' : 'min-w-0 flex-1'}>
          <Text size="sm" weight="medium" numberOfLines={1} className={wide ? 'w-44' : ''}>{eventName(e.event)}</Text>
          <Text size="sm" muted numberOfLines={1} className={wide ? 'min-w-0 flex-1' : ''}>{[e.about, e.page].filter(Boolean).join('  ') || (wide ? '' : whoIs(e))}</Text>
        </View>
        {people && wide ? <Text size="sm" numberOfLines={1} className="w-44">{whoIs(e)}</Text> : null}
        {wide ? <Text size="sm" muted numberOfLines={1} className="w-28">{e.browser ?? ''}</Text> : null}
      </Pressable>
    </View>
  );
}

export function EventList({ events, people = true }: { events: EventRow[]; people?: boolean }) {
  const { open, drawer } = useEventDrawer(people);
  return (
    <View>
      {events.map((e, i) => <EventLine key={e.id} event={e} onOpen={open} last={i === events.length - 1} people={people} />)}
      {drawer}
    </View>
  );
}
