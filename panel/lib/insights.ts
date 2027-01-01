// Funnels, retention and trends, in the form of PostHog's questions, which Bloodstat's API takes as they are.

import type { SavedQuery } from './api.ts';

export interface Step { event: string; page?: string }

/** `/checkout` means the page, and anything else an event. */
export const stepFrom = (text: string): Step => (text.startsWith('/') ? { event: '$pageview', page: text } : { event: text });

const node = (s: Step) => ({
  kind: 'EventsNode',
  event: s.event,
  ...(s.page ? { properties: [{ key: '$pathname', type: 'event', operator: 'exact', value: [s.page] }] } : {}),
});

/** "All" has a name of its own in a question. */
const since = (range: string): string => (range === 'all' ? 'all' : `-${range}`);

const split = (by: string) => (by ? { breakdownFilter: { breakdown: by, breakdown_type: 'event' } } : {});

/** How long people may take for all steps, with the same names as on Bloodstat's own page. */
export const WINDOWS: { id: string; label: string; count: number; unit: string }[] = [
  { id: '30m', label: '30 minutes', count: 30, unit: 'minute' },
  { id: '1h', label: '1 hour', count: 1, unit: 'hour' },
  { id: '1d', label: '1 day', count: 1, unit: 'day' },
  { id: '7d', label: '7 days', count: 7, unit: 'day' },
  { id: '14d', label: '14 days', count: 14, unit: 'day' },
  { id: '30d', label: '30 days', count: 30, unit: 'day' },
];
export const windowOf = (id: string | undefined) => WINDOWS.find((w) => w.id === id) ?? WINDOWS[4]!;

export const SPLITS: { id: string; label: string }[] = [
  { id: '', label: 'Everybody' }, { id: '$browser', label: 'Browser' }, { id: '$device_type', label: 'Device' },
  { id: '$os', label: 'System' }, { id: '$referring_domain', label: 'Source' }, { id: 'utm_source', label: 'Campaign' },
];

export const funnelQuery = (steps: Step[], range: string, within: string, by: string) => ({
  kind: 'FunnelsQuery',
  series: steps.map(node),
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
      const name = part === undefined ? nameOf(r.label) : part === OTHERS ? 'Others' : part === NOTHING || part === '' ? '(none)' : part;
      return { key: `s${i}`, name, total: r.count, data: r.data };
    }),
  };
}

// Charts that somebody saved. The links have the same form as those of Bloodstat's own pages, so that a chart opens in
// both, whichever of them made it.

type Params = Record<string, string | string[] | undefined>;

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

/** The page where somebody can change a saved chart. */
export function linkTo(q: SavedQuery): string | null {
  if (q.source) return linkOf('/sql', { q: q.source.query });
  const by = typeof q.breakdownFilter?.breakdown === 'string' ? q.breakdownFilter.breakdown : '';
  if (q.kind === 'FunnelsQuery') return linkOf('/funnels', { range: rangeOf(q), s: stepsOf(q), within: windowIn(q), by });
  if (q.kind === 'RetentionQuery') {
    return linkOf('/retention', { every: q.retentionFilter?.period, first: q.retentionFilter?.targetEntity?.id, again: q.retentionFilter?.returningEntity?.id });
  }
  return q.kind === 'TrendsQuery' ? linkOf('/trends', { range: rangeOf(q), e: stepsOf(q), by, count: q.series?.[0]?.math, each: q.interval }) : null;
}

/** What PostHog calls the forms of a chart in SQL. */
export const LOOKS = { table: 'ActionsTable', line: 'ActionsLineGraph', bars: 'ActionsBar', number: 'BoldNumber' } as const;

export const lookOf = (display: string | undefined): keyof typeof LOOKS =>
  (Object.keys(LOOKS) as (keyof typeof LOOKS)[]).find((k) => LOOKS[k] === display) ?? 'table';

export const sqlInsight = (sql: string, look: keyof typeof LOOKS) => ({
  kind: 'DataVisualizationNode', source: { kind: 'HogQLQuery', query: sql }, display: LOOKS[look],
});
