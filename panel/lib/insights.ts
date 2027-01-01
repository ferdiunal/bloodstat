// Funnels, retention and trends, in the form of PostHog's questions, which Bloodstat's API takes as they are.

import type { SavedQuery } from './api.ts';
import { m, t } from './i18n.ts';
import { filterParams, isDate, isWhole, type Params, type Kind, type Rule } from './table.ts';
import { EVENTS } from './where.ts';
import { DAY } from './time.ts';

export interface Step { event: string; page?: string }

/** `/checkout` means the page, and anything else an event. */
export const stepFrom = (text: string): Step => (text.startsWith('/') ? { event: '$pageview', page: text } : { event: text });

export const nodeOf = (s: Step) => ({
  kind: 'EventsNode',
  event: s.event,
  ...(s.page ? { properties: [{ key: '$pathname', type: 'event', operator: 'exact', value: [s.page] }] } : {}),
});

/** "All" has a name of its own in a question. */
const since = (range: string): string => (range === 'all' ? 'all' : `-${range}`);

interface Condition { key: string; type: 'event' | 'person'; operator: string; value?: unknown }
interface Group { type: 'AND' | 'OR'; values: (Condition | Group)[] }

/** Whether a filter can be a part of a question. What an event is called, when it was and who did it are no properties. */
export const isAskable = (r: Rule): boolean => !Object.hasOwn(EVENTS, r.column);

const SIGNS = { has: 'icontains', hasnt: 'not_icontains', in: 'exact', notin: 'is_not', is: 'exact', isnt: 'is_not', empty: 'is_not_set', full: 'is_set' } as const;
const dayAfter = (day: string): string => new Date(Date.parse(`${day}T00:00:00Z`) + DAY).toISOString().slice(0, 10);

function conditionsOf(r: Rule, kind: Kind): Condition | Group {
  const isPerson = r.column.startsWith('person.');
  const of = (operator: string, value?: unknown): Condition => ({ key: isPerson ? r.column.slice(7) : r.column, type: isPerson ? 'person' : 'event', operator, ...(value === undefined ? {} : { value }) });
  const [a = '', b = ''] = r.values;
  if (kind === 'date' && isDate(a) && r.op === 'is') return { type: 'AND', values: [of('is_date_after', a), of('is_date_before', dayAfter(a))] };
  if (kind === 'date' && isDate(a) && r.op === 'isnt') return { type: 'OR', values: [of('is_not_set'), of('is_date_before', a), of('is_date_after', dayAfter(a))] };
  if (r.op in SIGNS) {
    const sign = SIGNS[r.op as keyof typeof SIGNS];
    return of(sign, r.op === 'empty' || r.op === 'full' ? undefined : r.op === 'has' || r.op === 'hasnt' ? a : r.values.filter((v) => v !== ''));
  }
  if (r.op === 'last') return of('is_date_after', `-${a}d`);
  if (r.op === 'between') {
    if (!isDate(a)) return of('between', [Math.min(Number(a), Number(b)), Math.max(Number(a), Number(b))]);
    const [x, y] = a < b ? [a, b] : [b, a];
    return { type: 'AND', values: [of('is_date_after', x), of('is_date_before', dayAfter(y))] };
  }
  if (!isDate(a)) return of(r.op, Number(a));
  return r.op === 'lt' || r.op === 'lte' ? of('is_date_before', r.op === 'lt' ? a : dayAfter(a)) : of('is_date_after', r.op === 'gte' ? a : dayAfter(a));
}

/** Filters in the form of PostHog's questions. */
export function askWith(rules: Rule[], any: boolean, kindOf: (id: string) => Kind = () => 'text'): { properties?: Group } {
  const values = rules.filter((r) => isAskable(r) && isWhole(r)).map((r) => conditionsOf(r, kindOf(r.column)));
  return values.length ? { properties: { type: any ? 'OR' : 'AND', values } } : {};
}

/** The filters of a saved chart. Null if it has some that this panel can't show. */
export function filtersIn(properties: unknown): { rules: Rule[]; any: boolean } | null {
  if (properties === undefined || properties === null) return { rules: [], any: false };
  const group = (Array.isArray(properties) ? { type: 'AND', values: properties } : properties) as Partial<Group>;
  if (!Array.isArray(group.values)) return null;
  const rules = group.values.map((c): Rule | null => {
    if (!('key' in c)) return null;
    const column = c.type === 'person' ? `person.${c.key}` : c.key;
    const values = (Array.isArray(c.value) ? c.value : c.value === undefined || c.value === null ? [] : [c.value]).map(String);
    const several = values.length > 1;
    switch (c.operator ?? 'exact') {
      case 'exact': return { column, op: several ? 'in' : 'is', values };
      case 'is_not': return { column, op: several ? 'notin' : 'isnt', values };
      case 'icontains': return { column, op: 'has', values };
      case 'not_icontains': return { column, op: 'hasnt', values };
      case 'is_set': return { column, op: 'full', values: [] };
      case 'is_not_set': return { column, op: 'empty', values: [] };
      case 'gt': case 'gte': case 'lt': case 'lte': case 'between': return { column, op: c.operator as Rule['op'], values };
      case 'is_date_after': { const days = /^-(\d+)d$/.exec(values[0] ?? ''); return days ? { column, op: 'last', values: [days[1]!] } : isDate(values[0] ?? '') ? { column, op: 'gte', values } : null; }
      case 'is_date_before': return isDate(values[0] ?? '') ? { column, op: 'lt', values } : null;
      default: return null;
    }
  });
  return rules.every((r) => r !== null) ? { rules, any: group.type === 'OR' } : null;
}

const split = (by: string) => (by ? { breakdownFilter: { breakdown: by, breakdown_type: 'event' } } : {});

/** How long people may take for all steps, with the same names as on Bloodstat's own page. */
export const WINDOWS: { id: string; label: string; count: number; unit: string }[] = [
  { id: '30m', label: m('30 minutes'), count: 30, unit: 'minute' },
  { id: '1h', label: m('1 hour'), count: 1, unit: 'hour' },
  { id: '1d', label: m('1 day'), count: 1, unit: 'day' },
  { id: '7d', label: m('7 days'), count: 7, unit: 'day' },
  { id: '14d', label: m('14 days'), count: 14, unit: 'day' },
  { id: '30d', label: m('30 days'), count: 30, unit: 'day' },
];
export const windowOf = (id: string | undefined) => WINDOWS.find((w) => w.id === id) ?? WINDOWS[4]!;

export const SPLITS: { id: string; label: string }[] = [
  { id: '', label: m('Everybody') }, { id: '$browser', label: m('Browser') }, { id: '$device_type', label: m('Device') },
  { id: '$os', label: m('System') }, { id: '$referring_domain', label: m('Source') }, { id: 'utm_source', label: m('Campaign') },
];

export const funnelQuery = (steps: Step[], range: string, within: string, by: string) => ({
  kind: 'FunnelsQuery',
  series: steps.map(nodeOf),
  dateRange: { date_from: since(range) },
  funnelsFilter: { funnelWindowInterval: windowOf(within).count, funnelWindowIntervalUnit: windowOf(within).unit },
  ...split(by),
});

interface RawStep { count: number; median_conversion_time: number | null; breakdown_value?: string[] | string }
export interface FunnelStep { people: number; share: number; stepShare: number; median: number | null }
export interface FunnelPart { name: string; steps: FunnelStep[] }

/** Without a split an answer is a list of steps, and with one it is a list of those. */
export function readFunnel(results: RawStep[] | RawStep[][]): FunnelPart[] {
  const parts = (Array.isArray(results[0]) ? results : [results]) as RawStep[][];
  return parts.filter((p) => p.length > 0).map((steps) => {
    const name = steps[0]!.breakdown_value;
    return {
      name: (Array.isArray(name) ? name.join(', ') : name) ?? '',
      steps: steps.map((s, i) => {
        const before = i > 0 ? steps[i - 1]!.count : s.count;
        return {
          people: s.count,
          share: steps[0]!.count > 0 ? s.count / steps[0]!.count : 0,
          stepShare: before > 0 ? s.count / before : 0,
          median: s.median_conversion_time,
        };
      }),
    };
  });
}

export type Every = 'Day' | 'Week' | 'Month';

export const retentionQuery = (every: Every, intervals: number, came: string, back: string) => ({
  kind: 'RetentionQuery',
  retentionFilter: {
    period: every, totalIntervals: intervals, retentionType: 'retention_first_time',
    targetEntity: { id: came, type: 'events' }, returningEntity: { id: back, type: 'events' },
  },
});

interface RawKept { date: string; values: { count: number }[] }
/** `shares`: null for what is still to come, and the last one that isn't is still going on. */
export interface KeptRow { start: number; people: number; shares: (number | null)[] }

export function readRetention(results: RawKept[]): KeptRow[] {
  return results.map((r, i) => {
    const people = r.values[0]?.count ?? 0;
    const there = results.length - i;
    return {
      start: Date.parse(r.date),
      people,
      shares: r.values.map((v, k) => (k >= there ? null : people > 0 ? v.count / people : 0)),
    };
  });
}

/** Which part came back after so many periods, over all rows that are that old. The period that is still going on would
 *  pull it down, so it doesn't count. */
export function averageRetention(rows: KeptRow[]): (number | null)[] {
  const width = rows[0]?.shares.length ?? 0;
  return Array.from({ length: width }, (_, k) => {
    let people = 0;
    let came = 0;
    rows.forEach((r, i) => {
      const done = k === 0 || k < rows.length - i - 1;
      const share = r.shares[k];
      if (!done || share === null || share === undefined) return;
      people += r.people;
      came += r.people * share;
    });
    return people > 0 ? came / people : null;
  });
}

export type Count = 'total' | 'dau';
export type Interval = 'hour' | 'day' | 'week' | 'month';

export const trendsQuery = (events: string[], count: Count, range: string, interval: Interval, by: string) => ({
  kind: 'TrendsQuery',
  interval,
  series: events.map((event) => ({ kind: 'EventsNode', event, math: count })),
  dateRange: { date_from: since(range) },
  // Five lines have a colour. The rest stand together, as far as Bloodstat says so.
  ...(by ? { breakdownFilter: { breakdown: by, breakdown_type: 'event', breakdown_limit: 4 } } : {}),
});

export interface RawTrend { label: string; count: number; data: number[]; days: string[]; breakdown_value?: string | string[] }
export interface Line { key: string; name: string; total: number; data: number[] }

const OTHERS = '$$_posthog_breakdown_other_$$';
const NOTHING = '$$_posthog_breakdown_null_$$';

export function readTrends(results: RawTrend[], nameOf: (s: string) => string): { days: string[]; lines: Line[] } {
  return {
    days: results[0]?.days ?? [],
    lines: results.slice(0, 5).map((r, i) => {
      const part = Array.isArray(r.breakdown_value) ? r.breakdown_value.join(', ') : r.breakdown_value;
      const name = part === undefined ? nameOf(r.label) : part === OTHERS ? t('Others') : part === NOTHING || part === '' ? t('(none)') : part;
      return { key: `s${i}`, name, total: r.count, data: r.data };
    }),
  };
}

// Charts that somebody saved. The links have the same form as those of Bloodstat's own pages, so that a chart opens in
// both, whichever of them made it.

export function linkOf(page: string, params: Params): string {
  const parts = Object.entries(params).flatMap(([k, v]) => (Array.isArray(v) ? v : v ? [v] : []).map((x) => `${k}=${encodeURIComponent(x)}`));
  return parts.length ? `${page}?${parts.join('&')}` : page;
}

/** The steps of a funnel, the way somebody types them. */
export const stepsOf = (q: SavedQuery): string[] => (q.series ?? []).map((s) => {
  const page = s.event === '$pageview' ? s.properties?.find((p) => p.key === '$pathname')?.value : undefined;
  return page === undefined ? s.event ?? '' : String(Array.isArray(page) ? page[0] : page);
});

const rangeOf = (q: SavedQuery): string => (q.dateRange?.date_from ?? '-30d').replace(/^-/, '');

function windowIn(q: SavedQuery): string | undefined {
  const { funnelWindowInterval: count, funnelWindowIntervalUnit: unit = 'day' } = q.funnelsFilter ?? {};
  return WINDOWS.find((w) => w.count === count && w.unit === unit)?.id;
}

/** The page where somebody can change a saved chart. Null if that page would show something else. */
export function linkTo(q: SavedQuery): string | null {
  if (q.source) return linkOf('/sql', { q: q.source.query });
  const filters = filtersIn(q.properties);
  if (!filters) return null;
  const more = filterParams(filters.rules, filters.any);
  const by = typeof q.breakdownFilter?.breakdown === 'string' ? q.breakdownFilter.breakdown : '';
  if (q.kind === 'FunnelsQuery') return linkOf('/funnels', { range: rangeOf(q), s: stepsOf(q), within: windowIn(q), by, ...more });
  if (q.kind === 'RetentionQuery') {
    return linkOf('/retention', { every: q.retentionFilter?.period, first: q.retentionFilter?.targetEntity?.id, again: q.retentionFilter?.returningEntity?.id, ...more });
  }
  return q.kind === 'TrendsQuery' ? linkOf('/trends', { range: rangeOf(q), e: stepsOf(q), by, count: q.series?.[0]?.math, each: q.interval, ...more }) : null;
}

/** What PostHog calls the forms of a chart in SQL. */
export const LOOKS = { table: 'ActionsTable', line: 'ActionsLineGraph', bars: 'ActionsBar', number: 'BoldNumber' } as const;

export const lookOf = (display: string | undefined): keyof typeof LOOKS =>
  (Object.keys(LOOKS) as (keyof typeof LOOKS)[]).find((k) => LOOKS[k] === display) ?? 'table';

export const sqlInsight = (sql: string, look: keyof typeof LOOKS) => ({
  kind: 'DataVisualizationNode', source: { kind: 'HogQLQuery', query: sql }, display: LOOKS[look],
});
