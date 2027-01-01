import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Text } from 'panelui-native/primitives/text';
import { useMemo } from 'react';
import { View } from 'react-native';
import { EventList, useClock } from '@/components/events.tsx';
import { Facts, Figure } from '@/components/lists.tsx';
import { Answer, Beside, Gone, Page, Section } from '@/components/page.tsx';
import { nameOf } from '@/components/people.ts';
import type { Page as Answers, Person, Recording } from '@/lib/api.ts';
import { useAsk, useSql } from '@/lib/data.tsx';
import { ago, counted, keyName, length, pretty, show, valueName } from '@/lib/format.ts';
import { m, t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { useParams } from '@/lib/params.ts';
import { eventsSql, readEvent, type EventRow } from '@/lib/sql.ts';

const MOST = 200;

/** Events with the same visit belong together. What a server sent has none. */
function visitsOf(events: EventRow[]): { key: string; session: string | null; events: EventRow[] }[] {
  const out: { key: string; session: string | null; events: EventRow[] }[] = [];
  for (const e of events) {
    const last = out.at(-1);
    if (last && last.session === e.session) last.events.push(e);
    else out.push({ key: e.id, session: e.session, events: [e] });
  }
  return out;
}

export default function PersonPage() {
  // The link has what the library calls somebody. One person can have several of those.
  const who = useParams().one('id');
  const router = useRouter();
  const clock = useClock();
  const person = useAsk(['person', who], async (api, signal) => (await api.get<Answers<Person>>('persons/', { distinct_id: who }, signal)).results[0] ?? null, { keep: false });
  const id = person.data?.id ?? 0;
  const ids = person.data?.distinct_ids;
  const events = useSql(eventsSql({ person: id, limit: MOST }), { enabled: id > 0, keep: false });
  const sums = useSql(`SELECT count(), uniq($session_id), countIf(event = '$pageview') FROM events WHERE person_id = ${Math.trunc(id) || 0}`, { enabled: id > 0, keep: false });
  const replays = useAsk(['replays of', ids], (api, signal) => api.get<Answers<Recording>>('session_recordings/', { distinct_ids: JSON.stringify(ids), date_from: '-365d', limit: 100 }, signal), { enabled: !!ids?.length });
  const recorded = useMemo(() => new Set(replays.data?.results.map((r) => r.id)), [replays.data]);
  const visits = useMemo(() => visitsOf((events.data?.rows ?? []).map(readEvent)), [events.data]);
  const n = (i: number) => pretty(Number(sums.data?.rows[0]?.[i] ?? 0));
  const p = person.data;
  const back = { title: t('People'), href: '/people' };
  if (p === null) return <Gone title={t("This person isn't here")} back={back} />;

  const about = (
    <>
      <Section>
        <View className="flex-row flex-wrap gap-6">
          <Figure value={n(1)} name={t('visits')} /><Figure value={n(2)} name={t('page views')} /><Figure value={n(0)} name={t('events')} />
        </View>
      </Section>
      <Section title={t('What is known')}>
        <Answer of={person} height={200}>
          {(x) => x && (
            <Facts
              of={[
                ...Object.entries(x.properties).sort(([a], [b]) => Number(a.startsWith('$')) - Number(b.startsWith('$'))).map(([k, v]): [string, string] => [keyName(`person.${k}`), typeof v === 'string' ? valueName(k, v) : show(v)]),
                [t('First seen'), x.created_at ? clock(Date.parse(x.created_at)) : ''],
                [t('IDs'), x.distinct_ids.join('\n')],
              ]}
            />
          )}
        </Answer>
      </Section>
    </>
  );
  return (
    <Page title={p ? nameOf(p) : t('Person')} about={p?.last_seen_at ? t('Last seen: {when}', { when: ago(Date.parse(p.last_seen_at), Date.now()) }) : ' '} back={back}>
      <Beside side={about} width={384}>
          <Answer of={events} height={500}>
            {() => <View className="gap-4">{visits.map((v) => {
              const end = v.events[0]!.at;
              const start = v.events.at(-1)!.at;
              return (
                <Section
                  key={v.key} title={v.session ? t('Visit, {time}', { time: clock(start) }) : t('Without a visit, {time}', { time: clock(start) })}
                  about={[end > start ? length((end - start) / 1000) : '', counted(v.events.length, m('{n} event'), m('{n} events'))].filter(Boolean).join(', ')}
                  action={v.session && recorded.has(v.session) ? <Button size="sm" variant="outline" onPress={() => router.push(pageOf('/replay', v.session!) as never)}>{t('Watch')}</Button> : null}
                >
                  <EventList events={v.events} people={false} />
                </Section>
              );
            })}</View>}
          </Answer>
          {(events.data?.rows.length ?? 0) >= MOST ? <Text size="sm" muted>{t('These are the newest {n} events.', { n: MOST })}</Text> : null}
      </Beside>
    </Page>
  );
}
