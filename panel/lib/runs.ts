// One request and the background jobs that came of it, put together again from their events.
import { quote } from './sql.ts';

/** One thing that was done on the way: a question to the database or a command for Redis. */
export interface Step {
  kind: 'query' | 'redis'; name: string; source: string | null;
  /** Under which the page about a query finds it. */ query: string | null;
  /** When it began, in ms after its request or job did. */ from: number;
  ms: number;
  /** How often it came in a row. */ times: number;
  failed: boolean;
}

/** A request, a job or a turn of one. If the same job was tried again, each try is one of these. */
export interface Run {
  id: string; kind: 'request' | 'queue' | 'periodic' | 'unknown'; name: string; store: string | null; at: number; ms: number;
  /** How long a job waited until somebody took it. */ wait: number | null;
  failed: boolean; /** What it ended with: the status of an answer, or the kind of an error. */ end: string | null;
  steps: Step[];
  /** Steps that were not sent. */ cut: number;
}

/** `properties` comes as JSON in a text. */
export type TraceRow = [event: string, properties: string | Record<string, unknown>, at: number];

function open(x: TraceRow[1]): Record<string, unknown> {
  if (typeof x !== 'string') return x;
  try { return JSON.parse(x) as Record<string, unknown>; } catch { return {}; }
}

/** A trace can go on and on, and a browser can't draw all of it. */
export const MOST = 2000;

/** One more than is shown, to see whether there are more. */
export const traceSql = (id: string): string =>
  `SELECT event, properties, toUnixTimestamp64Milli(timestamp) FROM events WHERE properties.trace_id = ${quote(id)} AND event IN ('backend request', 'background job', 'db query', 'redis command') ORDER BY timestamp, uuid LIMIT ${MOST + 1}`;

const text = (x: unknown): string | null => (x === null || x === undefined || x === '' ? null : String(x));
const num = (x: unknown): number => Number(x) || 0;
const yes = (x: unknown): boolean => x === true || x === 'true';

const empty = (id: string, at: number): Run => ({ id, kind: 'unknown', name: '', store: null, at, ms: 0, wait: null, failed: false, end: null, steps: [], cut: 0 });

function stepOf(event: string, p: Record<string, unknown>): Step {
  const query = event === 'db query';
  const said = text(p.statement);
  return {
    kind: query ? 'query' : 'redis', source: text(p.source), query: query ? text(p.fingerprint) ?? text(p.summary) : null,
    name: query ? text(p.summary) ?? said ?? '' : [text(p.operation), text(p.namespace)].filter(Boolean).join(' '),
    from: num(p.offset_ms), ms: num(p.duration_ms), times: 1, failed: p.sql_outcome === 'error' || (!query && p.outcome === 'error'),
  };
}

/** The same query again and again, one right after the other, is one line. That is what a question inside a loop looks like. */
function together(steps: Step[]): Step[] {
  const out: Step[] = [];
  for (const s of steps) {
    const last = out.at(-1);
    if (last && last.kind === s.kind && last.name === s.name && last.query === s.query && last.source === s.source) {
      last.times += 1;
      last.ms += s.ms;
      last.failed ||= s.failed;
    } else out.push({ ...s });
  }
  return out;
}

export function runsOf(rows: TraceRow[]): Run[] {
  const runs = new Map<string, Run>();
  for (const [event, said, at] of rows) {
    const p = open(said);
    const id = text(p.run_id) ?? text(p.trace_id) ?? '';
    const run = runs.get(id) ?? empty(id, at);
    runs.set(id, run);
    // A page that asks its own server sends a request for each of them, which belong to the one around them.
    if (event === 'backend request' && !yes(p.nested)) {
      Object.assign(run, { kind: 'request', name: [text(p.method), text(p.route)].filter(Boolean).join(' '), store: text(p.store), at, ms: num(p.duration_ms), failed: num(p.status) >= 500, end: text(p.status), cut: num(p.truncated_events) });
    } else if (event === 'background job') {
      Object.assign(run, {
        kind: p.job_kind === 'periodic' ? 'periodic' : 'queue', name: text(p.job) ?? '', store: text(p.store), at, ms: num(p.duration_ms),
        wait: text(p.wait_ms) === null ? null : num(p.wait_ms), failed: yes(p.failed), end: text(p.error_type), cut: num(p.truncated_events),
      });
    } else if (event === 'db query' || event === 'redis command') {
      run.steps.push(stepOf(event, p));
    }
  }
  return [...runs.values()].map((r) => {
    const steps = together(r.steps.sort((a, b) => a.from - b.from));
    // Without its own event nobody said how long it took. It was at least until its last step was done.
    const ms = r.kind === 'unknown' ? Math.max(0, ...r.steps.map((s) => s.from + s.ms)) : r.ms;
    return { ...r, steps, ms };
  }).sort((a, b) => a.at - b.at);
}

/** Where a step stands in the bar of its request or job, in percent. Something very short can still be seen. */
export function barOf(s: Step, whole: number): { left: number; width: number } {
  if (whole <= 0) return { left: 0, width: 100 };
  const left = Math.min(99.5, Math.max(0, (s.from / whole) * 100));
  return { left, width: Math.max(0.5, Math.min(100 - left, (s.ms / whole) * 100)) };
}
