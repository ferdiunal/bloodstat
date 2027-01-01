// What the page "Queries" asks. A server can send an event for every request, every background job and every question that
// it asked its database in them. Which events and properties those are stands in ../README.md.
import { m } from './i18n.ts';
import { isWhole, type Field, type Op, type Rule, type Sort } from './table.ts';
import { EVENTS, quote, ruleSql, rulesSql, type Where } from './where.ts';

/** The three lists of the page. */
export type Side = 'queries' | 'requests' | 'jobs';

/** One request or one turn of a job. Events from before that had a number of its own have only the trace. */
export const RUN = 'coalesce(properties.run_id, properties.trace_id)';
const KEY = 'coalesce(properties.fingerprint, properties.summary)';
const MS = 'toFloat(properties.duration_ms)';
const AT = 'toUnixTimestamp64Milli(timestamp)';

const QUERY = "event = 'db query'";
const REQUEST = "event = 'backend request'";
const JOB = "event = 'background job'";
const IDLE = "event = 'background idle'";
/** A turn without any work that was sent to show what it looks like. It counts nowhere. */
const COUNTS = "(properties.sampled IS NULL OR toString(properties.sampled) != 'true')";
/** A request that a request made on the same server, and that is in its numbers already. */
const OUTER = "(properties.nested IS NULL OR toString(properties.nested) != 'true')";
/** What a database is told around the questions, such as BEGIN and COMMIT, has no name. */
const NAMED = 'properties.summary IS NOT NULL';

// What only a question to the database has, what only a request or a job has, and what each of them has for itself.
const OF_QUERY = ['table', 'source', 'summary', 'operation', 'sql_outcome', 'duration_ms'];
const OF_RUN = ['run_ms', 'status', 'outcome', 'failed'];
const OF_BOTH = ['store', 'tenant_id'];

const NAMES: { id: string; title: string; kind: Field['kind']; options?: Field['options']; first?: Field['first'] }[] = [
  { id: 'store', title: m('Store'), kind: 'text' },
  { id: 'surface', title: m('Surface'), kind: 'text' },
  { id: 'route', title: m('Route'), kind: 'text' },
  { id: 'job', title: m('Background job'), kind: 'text' },
  { id: 'table', title: m('Table'), kind: 'text' },
  { id: 'operation', title: m('Operation'), kind: 'text' },
  { id: 'source', title: m('Source'), kind: 'text', first: 'has' },
  { id: 'summary', title: m('Name of the query'), kind: 'text', first: 'has' },
  { id: 'duration_ms', title: m('Time of the query in ms'), kind: 'number' },
  { id: 'run_ms', title: m('Time of the request or job in ms'), kind: 'number' },
  { id: 'sql_outcome', title: m('Outcome of the query'), kind: 'choice', options: [{ id: 'success', label: m('Worked') }, { id: 'error', label: m('Failed') }] },
  { id: 'failed', title: m('The request or job failed'), kind: 'yes' },
  { id: 'outcome', title: m('Outcome of the job'), kind: 'choice', options: [{ id: 'succeeded', label: m('Worked') }, { id: 'failed', label: m('Gave up') }, { id: 'retried', label: m('Tried again') }, { id: 'cancelled', label: m('Stopped') }] },
  { id: 'status', title: m('Status of the answer'), kind: 'number' },
  { id: 'version', title: m('Version'), kind: 'text' },
  { id: 'method', title: m('Method'), kind: 'text' },
  { id: 'tenant_id', title: m('ID of the store'), kind: 'text' },
  { id: 'trace_id', title: m('Trace'), kind: 'text' },
];

/** What the page can be filtered by. `t` says the names in the language that somebody chose. */
export const queryFields = (t: (text: string) => string): Field[] =>
  NAMES.map((f) => ({ ...f, title: t(f.title), ...(f.options ? { options: f.options.map((o) => ({ ...o, label: t(o.label) })) } : {}) }));

const kindOf = (id: string): Field['kind'] => NAMES.find((f) => f.id === id)?.kind ?? 'text';

/** What each filter that looks for nothing is the opposite of. */
const OPPOSITE: Partial<Record<Op, Op>> = { notin: 'in', isnt: 'is', hasnt: 'has', empty: 'full' };

/** A turn of a job says itself whether it failed, and a request with its status. */
const FAILED = "(coalesce(toString(properties.failed), '') = 'true' OR coalesce(toFloat(properties.status), 0) >= 500)";
const failedSql = (r: Rule): string => ((r.op === 'is') === (r.values[0] === 'true') ? FAILED : `NOT ${FAILED}`);

/** The filters as a condition on the events of one list. A filter on something that only other events have asks for what
 *  belongs to them: `table = orders` shows the requests that asked that table. Filters on a question that all have to fit
 *  have to fit the same one. If they only say what it may not be, none of the questions may be that: every request also
 *  says BEGIN, which is not about `orders` either. Empty without filters. */
export function sideSql(side: Side, rules: Rule[], any: boolean, time: string, zone: string): string {
  const where: Where = { own: EVENTS, zone, kindOf };
  const own = (r: Rule) => (r.column === 'failed' ? failedSql(r) : ruleSql(r.column === 'run_ms' ? { ...r, column: 'duration_ms' } : r, where));
  const among = (events: string, rs: Rule[], not = '') => `${RUN} ${not}IN (SELECT ${RUN} FROM events WHERE ${time} AND ${[events, ...rs.map(own)].join(' AND ')})`;
  const queries = (rs: Rule[]) => among(QUERY, rs);
  const runs = (rs: Rule[]) => among(`((${REQUEST} AND ${OUTER}) OR ${JOB})`, rs);
  const without = (r: Rule) => among(QUERY, [{ ...r, op: OPPOSITE[r.op]! }], 'NOT ');
  // The store of a request is the one that it was for, or one that it asked about.
  const either = (r: Rule) => (OPPOSITE[r.op] ? own(r) : `(${own(r)} OR ${queries([r])})`);
  const whole = rules.filter(isWhole);
  const far = side === 'queries' ? OF_RUN : OF_QUERY;
  // One after another, or all in one question if there is something that it has to be.
  const ask = (rs: Rule[]): string[] => (side === 'queries' ? [runs(rs)] : rs.every((r) => OPPOSITE[r.op]) ? rs.map(without) : [queries(rs)]);
  const both = (r: Rule) => side !== 'queries' && OF_BOTH.includes(r.column);

  let parts: string[];
  if (any) {
    parts = whole.flatMap((r) => (far.includes(r.column) ? ask([r]) : both(r) ? either(r) : own(r)));
  } else {
    const others = whole.filter((r) => far.includes(r.column));
    const stores = whole.filter(both);
    parts = whole.filter((r) => !far.includes(r.column) && !both(r)).map(own);
    if (others.some((r) => !OPPOSITE[r.op]) || side === 'queries') parts.push(...(others.length ? ask([...others, ...stores]) : []));
    else parts.push(...ask(others), ...stores.map(either));
  }
  return parts.length > 1 ? `(${parts.join(any ? ' OR ' : ' AND ')})` : parts[0] ?? '';
}

/** What is asked: a stretch of time, the filters from `sideSql`, and which page of the list. */
export interface Ask { time: string; filter: string; sort: Sort[]; size: number; page: number; find?: string; /** Also what has no name. */ plumbing?: boolean }

const all = (...parts: (string | undefined | false)[]): string => parts.filter(Boolean).join(' AND ');

/** What somebody typed above the list. */
const findSql = (text: string | undefined, zone = 'UTC'): string =>
  (text ? rulesSql(['summary', 'source', 'table'].map((column) => ({ column, op: 'has' as const, values: [text] })), true, { own: EVENTS, zone }) : '');

/** Only columns that are in the answer, so that a link can't put anything else there. */
function orderSql(sort: Sort[], known: readonly string[], usual: string, last: string): string {
  const fit = sort.filter((s) => known.includes(s.column));
  return ` ORDER BY ${[...(fit.length ? fit.map((s) => `${s.column} ${s.down ? 'DESC' : 'ASC'}`) : [usual]), last].join(', ')}`;
}
const pageSql = (a: Ask): string => ` LIMIT ${a.size} OFFSET ${(a.page - 1) * a.size}`;

// What only a sample shows is in the list, with nothing that counts.
const queryWhere = (a: Ask): string => all(QUERY, a.time, a.filter, findSql(a.find));

/** The newest value of a property. */
const newest = (key: string): string => `argMax(properties.${key}, timestamp)`;

const QUERY_SORTS = ['calls', 'total', 'p95', 'longest', 'each', 'failed', 'last'] as const;

/** The queries, each with all of its calls. */
export const queriesSql = (a: Ask): string =>
  `SELECT ${KEY} AS id, ${newest('summary')} AS name, ${newest('source')} AS source, ${newest('version')} AS version, ${newest('table')} AS tbl, `
  + `countIf(${COUNTS}) AS calls, sumIf(${MS}, ${COUNTS}) AS total, quantileIf(0.95)(${MS}, ${COUNTS}) AS p95, maxIf(${MS}, ${COUNTS}) AS longest, countIf(${COUNTS}) / greatest(uniqIf(${RUN}, ${COUNTS}), 1) AS each, `
  + `countIf(properties.sql_outcome = 'error' AND ${COUNTS}) AS failed, countIf(properties.sql_outcome IS NOT NULL AND ${COUNTS}) AS judged, max(${AT}) AS last, ${newest('statement')} AS statement `
  + `FROM events WHERE ${all(queryWhere(a), !a.plumbing && NAMED)} GROUP BY id${orderSql(a.sort, QUERY_SORTS, 'total DESC', 'id')}${pageSql(a)}`;

export interface QueryRow {
  id: string; name: string | null; source: string | null; version: string | null; table: string | null;
  calls: number; total: number; p95: number; longest: number; /** Calls in one request or job. */ each: number;
  /** Null if no event says whether the query itself worked. */ failed: number | null; last: number; statement: string | null;
}

const text = (x: unknown): string | null => (x === null || x === undefined || x === '' ? null : String(x));
const num = (x: unknown): number => Number(x) || 0;

export const readQueryRow = (r: unknown[]): QueryRow => ({
  id: String(r[0] ?? ''), name: text(r[1]), source: text(r[2]), version: text(r[3]), table: text(r[4]), calls: num(r[5]), total: num(r[6]), p95: num(r[7]),
  longest: num(r[8]), each: num(r[9]), failed: num(r[11]) > 0 ? num(r[10]) : null, last: num(r[12]), statement: text(r[13]),
});

/** All queries together, how many there are, and what was left out because it has no name. */
export const queryTotalsSql = (a: Ask): string => {
  const there = a.plumbing ? `${KEY} IS NOT NULL` : NAMED;
  const seen = all(there, COUNTS);
  return `SELECT countIf(${seen}), sumIf(${MS}, ${seen}), quantileIf(0.5)(${MS}, ${seen}), quantileIf(0.95)(${MS}, ${seen}), quantileIf(0.99)(${MS}, ${seen}), `
    + `countIf(properties.sql_outcome = 'error' AND ${seen}), countIf(properties.sql_outcome IS NOT NULL AND ${seen}), uniqIf(${KEY}, ${there}), `
    + `countIf(properties.summary IS NULL AND ${COUNTS}), sumIf(${MS}, properties.summary IS NULL AND ${COUNTS}) FROM events WHERE ${queryWhere(a)}`;
};

export interface QueryTotals { calls: number; total: number; p50: number; p95: number; p99: number; failed: number | null; queries: number; hidden: number; hiddenMs: number }
export const readTotals = (r: unknown[] = []): QueryTotals => ({
  calls: num(r[0]), total: num(r[1]), p50: num(r[2]), p95: num(r[3]), p99: num(r[4]), failed: num(r[6]) > 0 ? num(r[5]) : null, queries: num(r[7]), hidden: num(r[8]), hiddenMs: num(r[9]),
});

/** What the chart draws, for `pointsSql`: how long queries took, and how many there were. */
export const TIMES = `quantile(0.5)(${MS}), quantile(0.95)(${MS}), quantile(0.99)(${MS}), count()`;
export const timesWhere = (a: Ask): string => all(queryWhere(a), COUNTS, !a.plumbing && NAMED);

const requestWhere = (a: Ask): string => all(REQUEST, a.time, OUTER, a.filter);

/** The requests of each route. */
export const routesSql = (a: Ask): string =>
  `SELECT properties.method AS method, properties.route AS route, count() AS calls, quantile(0.95)(${MS}) AS p95, avg(toFloat(properties.db_count)) AS queries, `
  + `avg(toFloat(properties.db_ms)) AS db, countIf(toFloat(properties.status) >= 500) AS failed, sum(${MS}) AS total `
  + `FROM events WHERE ${requestWhere(a)} GROUP BY method, route ORDER BY total DESC, route LIMIT 1000`;

export interface RouteRow { id: string; method: string; route: string; calls: number; p95: number; queries: number; db: number; failed: number; total: number }
export const readRoute = (r: unknown[]): RouteRow => ({
  id: `${text(r[0]) ?? ''} ${text(r[1]) ?? ''}`, method: text(r[0]) ?? '', route: text(r[1]) ?? '', calls: num(r[2]), p95: num(r[3]), queries: num(r[4]), db: num(r[5]), failed: num(r[6]), total: num(r[7]),
});

const RUN_SORTS = ['at', 'ms', 'queries', 'db'] as const;

/** One request after another, newest first. */
export const requestsSql = (a: Ask): string =>
  `SELECT properties.trace_id AS trace, ${RUN} AS run, ${AT} AS at, properties.method AS method, properties.route AS route, properties.store AS store, `
  + `toFloat(properties.status) AS status, ${MS} AS ms, toFloat(properties.db_count) AS queries, toFloat(properties.db_ms) AS db `
  + `FROM events WHERE ${requestWhere(a)}${orderSql(a.sort, RUN_SORTS, 'at DESC', 'uuid')}${pageSql(a)}`;
export const requestCountSql = (a: Ask): string => `SELECT count() FROM events WHERE ${requestWhere(a)}`;

export interface RunRow {
  trace: string; run: string; at: number; title: string; store: string | null; ms: number; queries: number; db: number;
  status: number | null; outcome: string | null; failed: boolean; why: string | null; wait: number | null; sampled: boolean;
}
export const readRequest = (r: unknown[]): RunRow => ({
  trace: String(r[0] ?? ''), run: String(r[1] ?? ''), at: num(r[2]), title: [text(r[3]), text(r[4])].filter(Boolean).join(' '), store: text(r[5]), status: num(r[6]), ms: num(r[7]), queries: num(r[8]), db: num(r[9]),
  outcome: null, failed: num(r[6]) >= 500, why: null, wait: null, sampled: false,
});

const jobWhere = (a: Ask): string => all(JOB, a.time, a.filter);

/** The background jobs, each with all of its turns. */
export const jobsSql = (a: Ask): string =>
  `SELECT properties.job AS job, any(properties.job_kind) AS kind, count() AS runs, quantile(0.95)(${MS}) AS p95, countIf(toString(properties.failed) = 'true') AS failed, `
  + `avg(toFloat(properties.db_count)) AS queries, max(${AT}) AS last, countIf(toString(properties.detail) = 'false') AS short, sum(${MS}) AS total `
  + `FROM events WHERE ${all(jobWhere(a), COUNTS)} GROUP BY job ORDER BY total DESC, job LIMIT 1000`;

/** How many turns came without their queries. What is asked of a query can't be asked of them, so it is left out. */
export function shortSql(rules: Rule[], any: boolean, time: string, zone: string): string {
  return `SELECT count() FROM events WHERE ${all(JOB, time, "toString(properties.detail) = 'false'", sideSql('jobs', rules.filter((r) => !OF_QUERY.includes(r.column)), any, time, zone))}`;
}

/** The turns in which a job found nothing to do. They come as one event a minute, and know only the job and the version.
 *  Null if a filter asks for something else, because then nobody can say whether they fit. */
export function idleSql(rules: Rule[], any: boolean, time: string, zone: string): string | null {
  const whole = rules.filter(isWhole);
  if (whole.some((r) => r.column !== 'job' && r.column !== 'version')) return null;
  return `SELECT properties.job AS job, sum(toFloat(properties.runs)) AS runs, max(${AT}) AS last, sum(toFloat(properties.db_count)) AS queries `
    + `FROM events WHERE ${all(IDLE, time, rulesSql(whole, any, { own: EVENTS, zone }))} GROUP BY job ORDER BY job LIMIT 1000`;
}

export interface JobRow { id: string; kind: string | null; runs: number; idle: number | null; p95: number | null; failed: number; queries: number | null; last: number; short: number; total: number }

/** The jobs with their turns without work. A job that never had any work is there too. `idle` is missing if nobody asked. */
export function jobRows(jobs: unknown[][], idle: unknown[][] | null): JobRow[] {
  const turns = new Map((idle ?? []).map((r) => [String(r[0] ?? ''), { runs: num(r[1]), last: num(r[2]) }]));
  const out = jobs.map((r): JobRow => {
    const id = String(r[0] ?? '');
    const quiet = turns.get(id);
    turns.delete(id);
    return { id, kind: text(r[1]), runs: num(r[2]), idle: idle ? quiet?.runs ?? 0 : null, p95: num(r[3]), failed: num(r[4]), queries: num(r[5]), last: Math.max(num(r[6]), quiet?.last ?? 0), short: num(r[7]), total: num(r[8]) };
  });
  for (const [id, { runs, last }] of turns) out.push({ id, kind: 'periodic', runs: 0, idle: runs, p95: null, failed: 0, queries: null, last, short: 0, total: 0 });
  return out;
}

/** One turn of a job after another, newest first. The ones that only show what an empty turn looks like are there too. */
export const jobRunsSql = (a: Ask): string =>
  `SELECT properties.trace_id AS trace, ${RUN} AS run, ${AT} AS at, properties.job AS job, properties.store AS store, properties.outcome AS outcome, toString(properties.failed) AS failed, `
  + `properties.error_type AS why, toFloat(properties.wait_ms) AS wait, ${MS} AS ms, toFloat(properties.db_count) AS queries, toFloat(properties.db_ms) AS db, toString(properties.sampled) AS sampled `
  + `FROM events WHERE ${jobWhere(a)}${orderSql(a.sort, RUN_SORTS, 'at DESC', 'uuid')}${pageSql(a)}`;
export const jobCountSql = (a: Ask): string => `SELECT count() FROM events WHERE ${jobWhere(a)}`;

export const readJobRun = (r: unknown[]): RunRow => ({
  trace: String(r[0] ?? ''), run: String(r[1] ?? ''), at: num(r[2]), title: text(r[3]) ?? '', store: text(r[4]), outcome: text(r[5]), failed: r[6] === 'true', why: text(r[7]),
  wait: r[8] === null || r[8] === undefined ? null : num(r[8]), ms: num(r[9]), queries: num(r[10]), db: num(r[11]), sampled: r[12] === 'true', status: null,
});

// One query.

const ofQuery = (id: string, time: string): string => all(QUERY, time, `${KEY} = ${quote(id)}`);

/** What it is called, what it says, its numbers, and how often it was seen at all, samples too. */
export const queryHeadSql = (id: string, time: string): string =>
  `SELECT ${newest('summary')}, ${newest('statement')}, ${newest('table')}, ${newest('operation')}, max(${AT}), countIf(${COUNTS}), sumIf(${MS}, ${COUNTS}), quantileIf(0.5)(${MS}, ${COUNTS}), quantileIf(0.95)(${MS}, ${COUNTS}), maxIf(${MS}, ${COUNTS}), `
  + `countIf(${COUNTS}) / greatest(uniqIf(${RUN}, ${COUNTS}), 1), countIf(properties.sql_outcome = 'error' AND ${COUNTS}), countIf(properties.sql_outcome IS NOT NULL AND ${COUNTS}), argMax(toString(properties.statement_truncated), timestamp), count() FROM events WHERE ${ofQuery(id, time)}`;
export const queryTimesWhere = (id: string, time: string): string => all(ofQuery(id, time), COUNTS);

/** The places in the code that it comes from, the one that asked last first. The same text can stand in several. */
export const querySourcesSql = (id: string, time: string): string =>
  `SELECT properties.source AS source, argMax(properties.version, timestamp) AS version, max(${AT}) AS last, count() AS calls FROM events WHERE ${all(ofQuery(id, time), 'properties.source IS NOT NULL')} GROUP BY source ORDER BY last DESC, source LIMIT 20`;

/** How it did in each version, the newest one first. */
export const queryVersionsSql = (id: string, time: string): string =>
  `SELECT properties.version AS version, min(${AT}) AS first, count() AS calls, quantile(0.5)(${MS}) AS p50, quantile(0.95)(${MS}) AS p95, count() / uniq(${RUN}) AS each FROM events WHERE ${all(ofQuery(id, time), COUNTS, 'properties.version IS NOT NULL')} GROUP BY version ORDER BY first DESC, version LIMIT 20`;

/** The routes and jobs that ask it. */
export const queryPlacesSql = (id: string, time: string): string =>
  `SELECT properties.job AS job, properties.method AS method, properties.route AS route, count() AS calls, quantile(0.95)(${MS}) AS p95 FROM events WHERE ${all(ofQuery(id, time), COUNTS)} GROUP BY job, method, route ORDER BY calls DESC, job, route LIMIT 12`;

/** The stores that it is asked for. */
export const queryStoresSql = (id: string, time: string): string =>
  `SELECT coalesce(properties.store, properties.tenant_id) AS store, count() AS calls, quantile(0.95)(${MS}) AS p95 FROM events WHERE ${all(ofQuery(id, time), COUNTS)} GROUP BY store ORDER BY calls DESC, store LIMIT 12`;

/** The calls that took longest. */
export const slowestSql = (id: string, time: string): string =>
  `SELECT properties.trace_id AS trace, ${AT} AS at, ${MS} AS ms, properties.store AS store, properties.job AS job, properties.method AS method, properties.route AS route, properties.version AS version FROM events WHERE ${ofQuery(id, time)} ORDER BY ms DESC, uuid LIMIT 20`;

/** Whether there is anything for this page at all. */
export const ANY_SQL = `SELECT count() FROM events WHERE ${QUERY} AND timestamp > now() - INTERVAL 90 DAY`;
/** The values that a filter offers come from here. */
export const VALUES_ONLY = `(${QUERY} OR ${REQUEST} OR ${JOB}) AND timestamp > now() - INTERVAL 7 DAY`;
