import assert from 'node:assert/strict';
import test from 'node:test';
import {
  idleSql, jobRows, jobRunsSql, jobsSql, queriesSql, queryHeadSql, queryPlacesSql, querySourcesSql, queryTotalsSql, queryVersionsSql, readJobRun, readQueryRow,
  readRequest, readTotals, requestsSql, routesSql, RUN, shortSql, sideSql, type Ask,
} from '../lib/queries.ts';
import { pointsSql } from '../lib/sql.ts';
import type { Op, Rule } from '../lib/table.ts';
import { MINUTE, readSince, sinceSpan, spanOf } from '../lib/time.ts';

const TIME = 'timestamp >= toDateTime(1)';
const rule = (column: string, op: Op, ...values: string[]): Rule => ({ column, op, values });
const side = (of: 'queries' | 'requests' | 'jobs', rules: Rule[], any = false) => sideSql(of, rules, any, TIME, 'UTC');
const ask = (more: Partial<Ask> = {}): Ask => ({ time: TIME, filter: '', sort: [], size: 25, page: 1, ...more });
const times = (text: string, part: string) => text.split(part).length - 1;

test('without filters there is no condition, and half a filter is none', () => {
  assert.equal(side('queries', []), '');
  assert.equal(side('queries', [rule('store', 'in')]), '');
});

test('a filter on a query is asked of the queries themselves', () => {
  assert.equal(side('queries', [rule('table', 'in', 'orders'), rule('duration_ms', 'gte', '100')]), "(properties['table'] IN ('orders') AND toFloat(properties['duration_ms']) >= 100)");
});

test('on the other lists the filters on a query share one question, so that one query has to fit them all', () => {
  const sql = side('requests', [rule('table', 'in', 'orders'), rule('duration_ms', 'gte', '100'), rule('route', 'in', '/orders')]);
  assert.equal(sql, `(properties['route'] IN ('/orders') AND ${RUN} IN (SELECT ${RUN} FROM events WHERE ${TIME} AND event = 'db query' AND properties['table'] IN ('orders') AND toFloat(properties['duration_ms']) >= 100))`);
});

test('with "or" every filter stands for itself', () => {
  const sql = side('jobs', [rule('table', 'in', 'orders'), rule('summary', 'has', 'list'), rule('run_ms', 'gte', '500')], true);
  assert.equal(times(sql, 'SELECT'), 2);
  assert.equal(times(sql, ' OR '), 2);
  assert.match(sql, / OR toFloat\(properties\['duration_ms'\]\) >= 500\)$/);
});

test('the time of a request is a filter on the queries in it', () => {
  const sql = side('queries', [rule('run_ms', 'gte', '500'), rule('status', 'gte', '500')]);
  assert.equal(times(sql, 'SELECT'), 1);
  // A request that another one made has the same number, and is not what somebody means.
  assert.match(sql, /\(\(event = 'backend request' AND \(properties\.nested IS NULL OR toString\(properties\.nested\) != 'true'\)\) OR event = 'background job'\) AND toFloat\(properties\['duration_ms'\]\) >= 500 AND toFloat\(properties\['status'\]\) >= 500\)$/);
});

test("the store of a request is its own, or that of one of its queries", () => {
  assert.equal(side('jobs', [rule('store', 'in', 'ada')]), `(properties['store'] IN ('ada') OR ${RUN} IN (SELECT ${RUN} FROM events WHERE ${TIME} AND event = 'db query' AND properties['store'] IN ('ada')))`);
  // The query on this table has to be for this store.
  const both = side('jobs', [rule('store', 'in', 'ada'), rule('table', 'in', 'orders')]);
  assert.equal(times(both, 'SELECT'), 1);
  assert.match(both, /properties\['table'\] IN \('orders'\) AND properties\['store'\] IN \('ada'\)\)$/);
  // What isn't for a store says nothing about the queries in it.
  assert.equal(times(side('jobs', [rule('store', 'notin', 'ada')]), 'SELECT'), 0);
});

test('what a query may not be, none of the queries of a request may be', () => {
  // Every request says BEGIN, which has no table. One query without the table must not be enough.
  assert.equal(side('requests', [rule('table', 'notin', 'orders')]), `${RUN} NOT IN (SELECT ${RUN} FROM events WHERE ${TIME} AND event = 'db query' AND properties['table'] IN ('orders'))`);
  const two = side('jobs', [rule('table', 'notin', 'orders'), rule('source', 'hasnt', 'sync')]);
  assert.equal(times(two, 'NOT IN (SELECT'), 2);
  assert.match(side('jobs', [rule('table', 'empty')]), /NOT IN \(SELECT .* AND \(properties\['table'\] IS NOT NULL AND properties\['table'\] != ''\)\)$/);
  // Next to what it has to be, it is about the same query.
  const same = side('requests', [rule('duration_ms', 'gte', '100'), rule('table', 'notin', 'orders')]);
  assert.equal(times(same, 'SELECT'), 1);
  assert.doesNotMatch(same, /NOT IN \(SELECT/);
  // The store of a request stays a question of its own then.
  const stores = side('requests', [rule('store', 'in', 'ada'), rule('table', 'notin', 'orders')]);
  assert.equal(times(stores, 'NOT IN (SELECT'), 1);
  assert.match(stores, /properties\['store'\] IN \('ada'\) OR /);
  // On the queries themselves it says what it says.
  assert.equal(side('queries', [rule('table', 'notin', 'orders')]), "(properties['table'] IS NULL OR properties['table'] NOT IN ('orders'))");
});

test('a request or job that failed is found by what the lists count as failed', () => {
  const failed = side('jobs', [rule('failed', 'is', 'true')]);
  assert.match(failed, /toString\(properties\.failed\), ''\) = 'true' OR .*properties\.status\), 0\) >= 500/);
  for (const not of [rule('failed', 'is', 'false'), rule('failed', 'isnt', 'true')]) assert.equal(side('jobs', [not]), `NOT ${failed}`);
  assert.equal(side('jobs', [rule('failed', 'isnt', 'false')]), failed);
  assert.match(side('queries', [rule('failed', 'is', 'true')]), /IN \(SELECT/);
});

test('turns without their queries are counted whatever is asked of a query', () => {
  assert.equal(shortSql([rule('table', 'in', 'orders')], false, TIME, 'UTC'), shortSql([], false, TIME, 'UTC'));
  assert.match(shortSql([rule('job', 'in', 'sweep'), rule('table', 'in', 'orders')], false, TIME, 'UTC'), /'false' AND properties\['job'\] IN \('sweep'\)$/);
});

test('a quote in a filter stays in its value', () => {
  assert.match(side('requests', [rule('table', 'in', "o'r) OR 1=1 --")]), /IN \('o''r\) OR 1=1 --'\)/);
  assert.match(queriesSql(ask({ find: "o'r" })), /ILIKE '%o''r%'/);
});

test('the queries: what counts, what is hidden, and the order', () => {
  const sql = queriesSql(ask({ sort: [{ column: 'p95', down: true }, { column: 'id; DROP', down: true }], page: 3 }));
  // What only a sample shows is in the list too, and counts nothing.
  assert.doesNotMatch(sql.slice(sql.indexOf('FROM events')), /sampled/);
  for (const number of ['countIf(', 'sumIf(toFloat(properties.duration_ms), ', 'quantileIf(0.95)(toFloat(properties.duration_ms), ', 'maxIf(toFloat(properties.duration_ms), ']) assert.ok(sql.includes(`${number}(properties.sampled IS NULL`), number);
  assert.match(sql, /AND properties\.summary IS NOT NULL GROUP BY id ORDER BY p95 DESC, id LIMIT 25 OFFSET 50$/);
  assert.match(queriesSql(ask()), /ORDER BY total DESC, id LIMIT 25 OFFSET 0$/);
  assert.doesNotMatch(queriesSql(ask({ plumbing: true })), /summary IS NOT NULL/);
  assert.ok(sql.includes(` / greatest(uniqIf(${RUN}, `));
});

test('the sums know what was hidden', () => {
  const sql = queryTotalsSql(ask());
  assert.match(sql, /countIf\(properties\.summary IS NULL AND \(properties\.sampled/);
  assert.doesNotMatch(sql.slice(sql.indexOf('FROM events')), /summary/);
  assert.deepEqual(readTotals([10, 50, 1, 4, 9, 0, 0, 3, 7, 2]), { calls: 10, total: 50, p50: 1, p95: 4, p99: 9, failed: null, queries: 3, hidden: 7, hiddenMs: 2 });
});

test('no verdict is not the same as no failures', () => {
  const row = (failed: number, judged: number) => readQueryRow(['f', 'orders.list', 'src/a.rs:1', 'v1', 'orders', 4, 8, 2, 3, 1.5, failed, judged, 99, 'SELECT 1']);
  assert.equal(row(0, 0).failed, null);
  assert.equal(row(0, 4).failed, 0);
  assert.equal(row(2, 4).failed, 2);
  assert.equal(row(0, 0).each, 1.5);
});

test('a request in a request is not counted twice', () => {
  for (const sql of [routesSql(ask()), requestsSql(ask())]) assert.match(sql, /properties\.nested IS NULL OR toString\(properties\.nested\) != 'true'/);
});

test('samples are in the list of turns and not in the sums', () => {
  assert.match(jobsSql(ask()), /sampled\) != 'true'/);
  assert.doesNotMatch(jobRunsSql(ask()), /sampled\) != 'true'/);
  assert.equal(readJobRun(['t', 'r', 5, 'sweep', null, 'succeeded', 'false', null, null, 2, 4, 1, 'true']).sampled, true);
});

test('turns without work hide behind a filter that they know nothing about', () => {
  assert.match(idleSql([rule('job', 'in', 'sweep')], false, TIME, 'UTC')!, /event = 'background idle' AND timestamp >= toDateTime\(1\) AND properties\['job'\] IN \('sweep'\) GROUP BY job/);
  assert.equal(idleSql([rule('store', 'in', 'ada')], false, TIME, 'UTC'), null);
  // Half a filter is none.
  assert.notEqual(idleSql([rule('store', 'in')], false, TIME, 'UTC'), null);
});

test('turns without work join their job, and a job that only idles is there too', () => {
  const rows = jobRows([['sweep', 'periodic', 3, 12, 1, 5, 100, 0, 30]], [['sweep', 60, 200, 0], ['relay', 240, 300, 0]]);
  assert.deepEqual(rows.map((r) => [r.id, r.runs, r.idle, r.p95, r.last]), [['sweep', 3, 60, 12, 200], ['relay', 0, 240, null, 300]]);
  assert.equal(jobRows([['sweep', 'periodic', 3, 12, 1, 5, 100, 0, 30]], null)[0]!.idle, null);
});

test('a request failed if the server says so', () => {
  const row = (status: number) => readRequest(['t', 'r', 5, 'GET', '/orders', 'ada', status, 2, 4, 1]);
  assert.equal(row(404).failed, false);
  assert.equal(row(500).failed, true);
  assert.equal(row(200).title, 'GET /orders');
});

test('one query: its places in the code, its versions, and who asks it', () => {
  assert.match(querySourcesSql("a'b", TIME), /coalesce\(properties\.fingerprint, properties\.summary\) = 'a''b' AND properties\.source IS NOT NULL GROUP BY source ORDER BY last DESC/);
  assert.match(queryVersionsSql('a', TIME), /min\(toUnixTimestamp64Milli\(timestamp\)\) AS first.* ORDER BY first DESC, version LIMIT 20$/);
  assert.match(queryPlacesSql('a', TIME), /GROUP BY job, method, route/);
  assert.match(queryHeadSql('a', TIME), /^SELECT argMax\(properties\.summary, timestamp\)/);
});

test('an hour has a point for each minute, and what the address says is known', () => {
  const now = Date.parse('2027-01-01T06:40:30Z');
  const span = sinceSpan('1h', now, 'UTC');
  assert.equal(span.points, 61);
  assert.equal(span.step, MINUTE);
  assert.equal(span.from, Date.parse('2027-01-01T05:40:00Z'));
  assert.match(pointsSql(span, 'count()', 'x'), /^SELECT toStartOfMinute\(timestamp\) AS t/);
  assert.deepEqual(sinceSpan('7d', now, 'UTC'), spanOf('7d', now, 'UTC'));
  assert.equal(readSince('1h'), '1h');
  assert.equal(readSince('all'), '24h');
  assert.equal(readSince(''), '24h');
});
