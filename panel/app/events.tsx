import { Switch } from 'panelui-native/components/switch';
import { Text } from 'panelui-native/primitives/text';
import { useCallback, useMemo, useState } from 'react';
import { View } from 'react-native';
import { TimeChart } from '@/components/charts.tsx';
import { EventLine, useClock, useEventDrawer, whoIs } from '@/components/events.tsx';
import { useEventFields } from '@/components/fields.ts';
import { fieldOf } from '@/components/filters.tsx';
import { Figure } from '@/components/lists.tsx';
import { Answer, Nothing, Page, RangeTabs, Section, useWide } from '@/components/page.tsx';
import { useKept } from '@/components/scope.tsx';
import { DataTable, type Col } from '@/components/table.tsx';
import { useSpan, useSql } from '@/lib/data.tsx';
import { eventName, hourName, pretty, show, valueName } from '@/lib/format.ts';
import { t } from '@/lib/i18n.ts';
import { useTable } from '@/lib/params.ts';
import { useBloodstat } from '@/lib/session.tsx';
import { eventPageSql, LIVE_SQL, periods, readEvent, type EventRow } from '@/lib/sql.ts';
import type { Field } from '@/lib/table.ts';
import { readWall, toWall } from '@/lib/time.ts';
import { EVENTS, rulesSql } from '@/lib/where.ts';

const MINUTE = 60_000;
const MINUTES = 60;
/** These columns come with every event. */
const THERE = ['timestamp', 'event', '$pathname', 'person.name', '$browser', 'distinct_id'];

export default function Events() {
  const state = useTable(50);
  const { query } = state;
  useKept(query.rules, query.any);
  const wide = useWide();
  const clock = useClock();
  const { project } = useBloodstat();
  const fields = useEventFields();
  const span = useSpan();
  const { open, drawer } = useEventDrawer();
  const [live, setLive] = useState(true);
  const [ids, setIds] = useState<string[]>(THERE);
  const every = live ? 5000 : undefined;

  const filter = useMemo(() => rulesSql(query.rules, query.any, { own: EVENTS, zone: project.timezone, kindOf: (id) => fieldOf(fields, id).kind }), [query.rules, query.any, project.timezone, fields]);
  const where = periods(span, filter).now;
  const more = useMemo(() => ids.filter((id) => !THERE.includes(id)), [ids]);
  // Only the newest events move. Somebody who looks at page 3 doesn't want it to change below their eyes.
  const moving = query.page === 1 && !query.sort.length;
  const list = useSql(eventPageSql({ where, sort: query.sort, more, size: query.size, page: query.page }), { every: moving ? every : undefined });
  const count = useSql(`SELECT count() FROM events WHERE ${where}`, { every: moving ? every : undefined });
  const here = useSql(LIVE_SQL, { every });
  const minutes = useSql(`SELECT toStartOfMinute(timestamp) AS t, count() FROM events WHERE timestamp > now() - INTERVAL ${MINUTES} MINUTE${filter ? ` AND ${filter}` : ''} GROUP BY t`, { every });
  const events = useMemo(() => list.data?.rows.map(readEvent), [list.data]);
  const { times, data } = useMemo(() => {
    const end = Math.floor(toWall(minutes.dataUpdatedAt || Date.now(), project.timezone) / MINUTE) * MINUTE;
    const counts = new Map((minutes.data?.rows ?? []).map((r) => [readWall(String(r[0])), Number(r[1])]));
    const all = Array.from({ length: MINUTES }, (_, i) => end - (MINUTES - 1 - i) * MINUTE);
    return { times: all, data: all.map((x) => counts.get(x) ?? 0) };
  }, [minutes.data, minutes.dataUpdatedAt, project.timezone]);

  const field = useCallback((id: string, rest: Partial<Col<EventRow>>): Col<EventRow> => ({ ...fieldOf(fields, id), ...rest }), [fields]);
  const cols = useMemo<Col<EventRow>[]>(() => [
    field('timestamp', { kind: 'date', main: true, width: 140, cell: (e) => <Text size="sm" muted className="tabular-nums" numberOfLines={1}>{clock(e.at, true)}</Text> }),
    field('event', { width: 190, cell: (e) => <Text size="sm" weight="medium" numberOfLines={1}>{eventName(e.event)}</Text> }),
    field('$pathname', { title: t('What and where'), cell: (e) => <Text size="sm" muted numberOfLines={1}>{[e.about, e.page].filter(Boolean).join('  ')}</Text> }),
    field('person.name', { title: t('Person'), width: 180, cell: (e) => <Text size="sm" numberOfLines={1}>{whoIs(e)}</Text> }),
    field('$browser', { width: 130, value: (e) => e.browser }),
    field('distinct_id', { width: 200, off: true, value: (e) => e.distinctId }),
  ], [field]); // eslint-disable-line react-hooks/exhaustive-deps
  // A property that somebody made a column of. Its values come behind those of the other columns, in the same order.
  const colOf = (f: Field): Col<EventRow> => ({
    ...f, width: 180, right: f.kind === 'number',
    cell: (e) => {
      const v = e.more[more.indexOf(f.id)];
      return v === null || v === undefined || v === '' ? <Text size="sm" muted>–</Text> : <Text size="sm" numberOfLines={1} className="tabular-nums">{typeof v === 'string' ? valueName(f.id, v) : show(v)}</Text>;
    },
  });

  return (
    <Page
      title={t('Live events')} about={t('Times are in {zone}', { zone: project.timezone.replaceAll('_', ' ') })}
      actions={(
        <View className={wide ? 'flex-row items-center gap-5' : 'w-full gap-3'}>
          <View className="flex-row items-center gap-2"><Text size="sm">{t('Live')}</Text><Switch value={live} onValueChange={setLive} accessibilityLabel={t('Live')} /></View>
          <RangeTabs />
        </View>
      )}
    >
      <Section>
        <View className={wide ? 'flex-row items-center gap-8' : 'gap-4'}>
          <View className={wide ? 'gap-5' : 'flex-row gap-8'}>
            <Figure value={pretty(Number(here.data?.rows[0]?.[0] ?? 0))} name={t('here now')} />
            <Figure value={pretty(data.reduce((a, b) => a + b, 0))} name={t('events in an hour')} />
          </View>
          <View className={wide ? 'min-w-0 flex-1' : ''}>
            <Answer of={minutes} height={180}>
              {() => <TimeChart height={180} times={times} nameOf={hourName} label={t('Events each minute')} open curves={[{ key: 'n', name: t('events'), data, colour: 1 }]} />}
            </Answer>
          </View>
        </View>
      </Section>
      <DataTable<EventRow>
        name="events" state={state} cols={cols} more={fields} colOf={colOf} onColumns={setIds} of={list} rows={events} served={{ total: count.data ? Number(count.data.rows[0]?.[0] ?? 0) : undefined }}
        source={EVENT_VALUES} keyOf={(e) => e.id} onOpen={open} card={(e, last) => <EventLine event={e} onOpen={open} last={last} />}
        empty={<Nothing title={t('No events in this period')}>{t('They show up here as soon as they come in.')}</Nothing>}
      />
      {drawer}
    </Page>
  );
}

const EVENT_VALUES = { table: 'events' } as const;
