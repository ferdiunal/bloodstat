// The questions that the panel asks in SQL. Those of the overview are the same as on Bloodstat's own overview, in
// ../src/pages.blood, so that both show the same numbers.
import { m } from './i18n.ts';
import type { Sort } from './table.ts';
import { DAY, HOUR, MINUTE, readWall, type Span } from './time.ts';
import { columnSql, EVENTS, quote, sortSql } from './where.ts';

export { quote };

/** A column of an event: a property, or one of the few that all events have. */
export const column = (key: string): string => columnSql(key, EVENTS);

const moment = (ms: number): string => `toDateTime(${Math.floor(ms / 1000)})`;

/** The conditions for a span and for the time of the same length before it. `time` and `timeBefore` are without the filters. */
export interface Periods { now: string; before: string | null; time: string; timeBefore: string | null }

/** `more`: what somebody filters by, as a condition. */
export function periods(s: Span, more = ''): Periods {
  const long = s.now - s.from;
  const and = more ? ` AND ${more}` : '';
  const time = `timestamp >= ${moment(s.from)}`;
  const timeBefore = s.name === 'all' ? null : `timestamp >= ${moment(s.from - long)} AND timestamp < ${moment(s.from)}`;
  return { now: time + and, before: timeBefore === null ? null : timeBefore + and, time, timeBefore };
}

export type Metric = 'visitors' | 'views' | 'visits';

export const METRICS: Record<Metric, { label: string; sql: string }> = {
  visitors: { label: m('Visitors'), sql: 'uniq(person_id)' },
  views: { label: m('Page views'), sql: "countIf(event = '$pageview')" },
  visits: { label: m('Visits'), sql: 'uniq($session_id)' },
};

export const totalsSql = (where: string): string =>
  `SELECT ${METRICS.visitors.sql}, ${METRICS.views.sql}, ${METRICS.visits.sql} FROM events WHERE ${where}`;

/** How many visits there were, how long they took in seconds, and which part of them saw one page at most. With a filter
 *  on a page or a source these are whole visits, also what happened on other pages. */
export function visitsSql(time: string, more = ''): string {
  const only = more ? ` AND $session_id IN (SELECT $session_id FROM events WHERE ${time} AND ${more} AND $session_id IS NOT NULL)` : '';
  return `SELECT count(), avg(seconds), countIf(views <= 1) / count() FROM (SELECT $session_id AS visit, (max(toUnixTimestamp64Milli(timestamp)) - min(toUnixTimestamp64Milli(timestamp))) / 1000 AS seconds, countIf(event = '$pageview') AS views FROM events WHERE ${time} AND $session_id IS NOT NULL${only} GROUP BY visit)`;
}

function pieceSql(step: number): string {
  if (step === MINUTE) return 'toStartOfMinute(timestamp)';
  if (step === HOUR) return 'toStartOfHour(timestamp)';
  if (step === 3 * HOUR) return 'toStartOfHour(timestamp) - INTERVAL (toHour(timestamp) % 3) HOUR';
  return step === DAY ? 'toDate(timestamp)' : 'toStartOfWeek(timestamp, 1)';
}

/** One number for every point of a chart. */
export const pointsSql = (s: Span, what: string, where: string): string =>
  `SELECT ${pieceSql(s.step)} AS t, ${what} FROM events WHERE ${where} GROUP BY t LIMIT 100000`;

/** Puts the rows of `pointsSql` in their places. Where nothing happened there is no row. `back` moves an earlier period
 *  on top of this one. */
export function fillPoints(s: Span, rows: unknown[][], columnAt = 1, back = 0): number[] {
  const out = new Array<number>(s.points).fill(0);
  for (const row of rows) {
    const i = Math.floor((readWall(String(row[0])) + back - s.start) / s.step);
    if (i >= 0 && i < s.points) out[i]! += Number(row[columnAt]) || 0;
  }
  return out;
}

/** What people have in common, most visitors first. */
export const topSql = (key: string, where: string, limit = 8): string =>
  `SELECT ${column(key)} AS name, uniq(person_id) AS visitors FROM events WHERE ${where} GROUP BY name ORDER BY visitors DESC LIMIT ${limit}`;

export const TOP_LISTS: { key: string; title: string; only: string }[] = [
  { key: '$pathname', title: m('Pages'), only: " AND event = '$pageview'" },
  { key: '$referring_domain', title: m('Sources'), only: ' AND properties.$referring_domain IS NOT NULL' },
  { key: 'event', title: m('Events'), only: " AND event NOT IN ('$pageview', '$pageleave', '$web_vitals')" },
  // Events from a server have no browser.
  { key: '$browser', title: m('Browsers'), only: ' AND properties.$browser IS NOT NULL' },
  { key: '$device_type', title: m('Devices'), only: ' AND properties.$device_type IS NOT NULL' },
  { key: '$timezone', title: m('Time zones'), only: ' AND properties.$timezone IS NOT NULL' },
];

/** When people are here: a row for each day of the week and hour. */
export const clockSql = (where: string): string =>
  `SELECT toDayOfWeek(timestamp) AS day, toHour(timestamp) AS hour, uniq(person_id) FROM events WHERE ${where} GROUP BY day, hour LIMIT 168`;

export const LIVE_SQL = 'SELECT uniq(person_id) FROM events WHERE timestamp > now() - INTERVAL 5 MINUTE';

const EVENT_COLUMNS =
  "uuid, toUnixTimestamp64Milli(timestamp), event, distinct_id, properties.$pathname, properties.$el_text, properties.$issue_message, properties.$browser, person.properties.name, person_id, $session_id";

export interface EventRow {
  id: string; at: number; event: string; distinctId: string; page: string | null; about: string | null;
  browser: string | null; name: string | null; person: number; session: string | null;
  /** The columns that somebody added to the table, in their order. */
  more: unknown[];
}

export function readEvent(r: unknown[]): EventRow {
  const text = (x: unknown) => (x === null || x === undefined || x === '' ? null : String(x));
  return {
    id: String(r[0]), at: Number(r[1]), event: String(r[2]), distinctId: String(r[3]), page: text(r[4]),
    about: text(r[6]) ?? text(r[5]), browser: text(r[7]), name: text(r[8]), person: Number(r[9]), session: text(r[10]), more: r.slice(11),
  };
}

/** The newest events. All of them from the last 30 days, or those of somebody or of some kind from ever. */
export function eventsSql({ event, person, where, limit = 100 }: { event?: string; person?: number; where?: string; limit?: number }): string {
  const all = [
    person === undefined ? null : `person_id = ${Math.trunc(person) || 0}`,
    event ? `event = ${quote(event)}` : null,
    where ?? null,
    person === undefined && !where ? 'timestamp > now() - INTERVAL 30 DAY' : null,
  ].filter((x) => x !== null);
  return `SELECT ${EVENT_COLUMNS} FROM events WHERE ${all.join(' AND ')} ORDER BY timestamp DESC LIMIT ${limit}`;
}

/** One page of events in any order, with more of their properties. */
export const eventPageSql = ({ where, sort, more, size, page }: { where: string; sort: Sort[]; more: string[]; size: number; page: number }): string =>
  `SELECT ${[EVENT_COLUMNS, ...more.map(column)].join(', ')} FROM events WHERE ${where}${sortSql(sort.length ? sort : [{ column: 'timestamp', down: true }], EVENTS, 'uuid')} LIMIT ${size} OFFSET ${(page - 1) * size}`;
