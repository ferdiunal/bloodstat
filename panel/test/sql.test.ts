import assert from 'node:assert/strict';
import test from 'node:test';
import { eventsSql, fillPoints, filterSql, periods, quote, visitsSql } from '../lib/sql.ts';
import { DAY, spanOf } from '../lib/time.ts';

const now = Date.parse('2027-01-01T06:40:00Z');

test('a value never ends its text', () => {
  assert.equal(quote("it's"), "'it''s'");
  assert.equal(quote("\\' OR 1=1 --"), "'\\\\'' OR 1=1 --'");
  assert.equal(filterSql([{ key: '$browser', value: null }, { key: 'event', value: "a'b" }]), " AND properties['$browser'] IS NULL AND event = 'a''b'");
});

test('the time before is as long and ends where this one starts', () => {
  const s = spanOf('7d', now, 'UTC');
  const p = periods(s, []);
  const from = Math.floor(s.from / 1000);
  assert.equal(p.now, `timestamp >= toDateTime(${from})`);
  assert.equal(p.before, `timestamp >= toDateTime(${Math.floor((s.from - (now - s.from)) / 1000)}) AND timestamp < toDateTime(${from})`);
  assert.equal(periods(spanOf('all', now, 'UTC', now - DAY), []).before, null);
});

test('points without events are zero, and others stay out', () => {
  const s = spanOf('30d', now, 'UTC');
  const points = fillPoints(s, [['2026-12-02', 5], ['2027-01-01', 2], ['2026-12-01', 9], ['2027-01-02', 9]]);
  assert.equal(points.length, 31);
  assert.equal(points[0], 5);
  assert.equal(points[30], 2);
  assert.equal(points.reduce((a, b) => a + b, 0), 7);
  assert.equal(fillPoints(s, [['2026-11-01', 3]], 1, 31 * DAY)[0], 3);
});

test('whole visits count, also when somebody looks at one page', () => {
  const filters = [{ key: '$pathname', value: '/a' }];
  const sql = visitsSql(`timestamp >= toDateTime(1)${filterSql(filters)}`, filters);
  assert.match(sql, /WHERE timestamp >= toDateTime\(1\) AND \$session_id IS NOT NULL AND \$session_id IN \(SELECT/);
});

test('newest events', () => {
  assert.match(eventsSql({}), /WHERE timestamp > now\(\) - INTERVAL 30 DAY ORDER/);
  assert.match(eventsSql({ person: 7.9 }), /WHERE person_id = 7 ORDER/);
  assert.match(eventsSql({ person: Number.NaN }), /WHERE person_id = 0 ORDER/);
  assert.match(eventsSql({ event: "x'y", limit: 5 }), /WHERE event = 'x''y' AND timestamp > .* LIMIT 5$/);
});
