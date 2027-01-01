// Bloodstat's days begin at midnight where its server is. So everything here counts in the time zone of the server, and
// a "wall" time is the time on a clock there, written as if it were UTC.

import { m } from './i18n.ts';

export const MINUTE = 60_000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

const formats = new Map<string, Intl.DateTimeFormat>();

function formatFor(zone: string): Intl.DateTimeFormat | null {
  const known = formats.get(zone);
  if (known) return known;
  try {
    const made = new Intl.DateTimeFormat('en-US', {
      timeZone: zone, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    });
    formats.set(zone, made);
    return made;
  } catch {
    // A zone that this device doesn't know. UTC is what the server falls back to as well.
    return null;
  }
}

/** What a clock in `zone` shows at a moment. */
export function toWall(ms: number, zone: string): number {
  const format = formatFor(zone);
  if (!format) return ms;
  const part: Record<string, number> = {};
  for (const p of format.formatToParts(ms)) part[p.type] = Number(p.value);
  const seconds = Date.UTC(part.year!, part.month! - 1, part.day, part.hour, part.minute, part.second);
  return seconds + (((ms % 1000) + 1000) % 1000);
}

/** The moment at which a clock in `zone` shows `wall`. */
export function fromWall(wall: number, zone: string): number {
  // The offset can be another one on the other side of a clock change, so look twice.
  const first = wall - (toWall(wall, zone) - wall);
  return wall - (toWall(first, zone) - first);
}

/** The time in an answer, such as `2026-12-31T18:00:00` or `2026-12-31`, which has no zone. */
export function readWall(text: string): number {
  return Date.parse(text.length === 10 ? `${text}T00:00:00Z` : `${text.replace(' ', 'T')}Z`);
}

export type RangeName = '24h' | '7d' | '30d' | '90d' | 'all';

export const RANGES: { id: RangeName; label: string; short: string }[] = [
  { id: '24h', label: m('Last 24 hours'), short: m('24h') },
  { id: '7d', label: m('Last 7 days'), short: m('7d') },
  { id: '30d', label: m('Last 30 days'), short: m('30d') },
  { id: '90d', label: m('Last 90 days'), short: m('90d') },
  { id: 'all', label: m('All time'), short: m('All') },
];

/** The stretch of time that a page is about, cut in the same pieces as on Bloodstat's own overview. */
export interface Span {
  name: RangeName | '1h';
  zone: string;
  now: number;
  /** How long one point of a chart is. */
  step: number;
  points: number;
  /** The wall time of the first point. */
  start: number;
  /** The moment of the first point. */
  from: number;
}

/** Weeks start on Monday, and 1970 started on a Thursday. */
export function stepOf(wall: number, step: number): number {
  const shift = step === 7 * DAY ? 4 * DAY : 0;
  return Math.floor((wall - shift) / step) * step + shift;
}

/** `first`: the moment of the oldest event, for "all". */
export function spanOf(name: RangeName, now: number, zone: string, first = now): Span {
  let step = DAY;
  let points = 31;
  if (name === '24h') [step, points] = [HOUR, 25];
  else if (name === '7d') [step, points] = [3 * HOUR, 57];
  else if (name === '90d') points = 91;
  else if (name === 'all') {
    // One event with a wrong date shouldn't stretch the chart over centuries.
    const days = Math.min(Math.floor((now - first) / DAY) + 2, 3650);
    if (days <= 120) points = Math.max(days, 2);
    else [step, points] = [7 * DAY, Math.floor(days / 7) + 2];
  }
  const start = stepOf(toWall(now, zone), step) - (points - 1) * step;
  return { name, zone, now, step, points, start, from: fromWall(start, zone) };
}

/** The stretches of time of the page "Queries". What went wrong there often went wrong just now. */
export type Since = '1h' | '24h' | '7d' | '30d' | '90d';
export const SINCE: { id: Since; label: string; short: string }[] = [{ id: '1h', label: m('Last hour'), short: m('1h') }, ...RANGES.filter((r): r is typeof r & { id: Since } => r.id !== 'all')];
export const readSince = (text: string): Since => SINCE.find((s) => s.id === text)?.id ?? '24h';

export function sinceSpan(since: Since, now: number, zone: string): Span {
  if (since !== '1h') return spanOf(since, now, zone);
  const points = 61;
  const start = stepOf(toWall(now, zone), MINUTE) - (points - 1) * MINUTE;
  return { name: since, zone, now, step: MINUTE, points, start, from: fromWall(start, zone) };
}

const MARKS = [60_000, 5 * 60_000, 10 * 60_000, 15 * 60_000, 30 * 60_000, HOUR, 2 * HOUR, 3 * HOUR, 6 * HOUR, 12 * HOUR, DAY];

/** Which points of a chart get their name below it: at most this many, and at times people think in, such as midnight. */
export function marksOf(times: number[], most: number): number[] {
  const step = (times[1] ?? 0) - (times[0] ?? 0);
  for (const unit of MARKS) {
    if (unit < step) continue;
    const at = times.flatMap((t, i) => (t % unit === 0 ? [i] : []));
    if (at.length > 0 && at.length <= most) return at;
  }
  // Every so many days or weeks.
  const days = times.flatMap((t, i) => (t % DAY === 0 ? [i] : []));
  const from = days.length > 0 ? days : times.map((_, i) => i);
  const every = Math.ceil(from.length / Math.max(1, most));
  return from.filter((_, i) => i % every === 0);
}
