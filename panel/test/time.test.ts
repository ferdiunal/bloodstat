import assert from 'node:assert/strict';
import test from 'node:test';
import { DAY, fromWall, HOUR, marksOf, RANGES, readWall, spanOf, stepOf, toWall } from '../lib/time.ts';

const at = (s: string) => Date.parse(s);

test('the clock of another zone', () => {
  assert.equal(toWall(at('2026-07-01T12:00:00Z'), 'Europe/Istanbul'), at('2026-07-01T15:00:00Z'));
  assert.equal(toWall(at('2026-01-01T02:30:00.250Z'), 'America/New_York'), at('2025-12-31T21:30:00.250Z'));
  assert.equal(toWall(at('2026-01-01T02:30:00Z'), 'Nowhere/Land'), at('2026-01-01T02:30:00Z'));
});

test('back from the clock to the moment, also around a clock change', () => {
  // Berlin goes from 2:00 to 3:00 on 29 March 2026, and from 3:00 to 2:00 on 25 October.
  for (const m of ['2026-03-28T23:00:00Z', '2026-03-29T00:30:00Z', '2026-03-29T01:30:00Z', '2026-10-24T22:00:00Z', '2026-10-25T05:00:00Z']) {
    assert.equal(fromWall(toWall(at(m), 'Europe/Berlin'), 'Europe/Berlin'), at(m), m);
  }
});

test('times in an answer have no zone', () => {
  assert.equal(readWall('2026-12-31'), at('2026-12-31T00:00:00Z'));
  assert.equal(readWall('2026-12-31T18:00:00'), at('2026-12-31T18:00:00Z'));
  assert.equal(readWall('2026-12-31 18:00:00'), at('2026-12-31T18:00:00Z'));
});

test('weeks start on Monday', () => {
  assert.equal(stepOf(at('2027-01-01T09:00:00Z'), 7 * DAY), at('2026-12-28T00:00:00Z'));
  assert.equal(stepOf(at('2026-12-28T00:00:00Z'), 7 * DAY), at('2026-12-28T00:00:00Z'));
});

test('a span ends with the piece of time that is going on', () => {
  const now = at('2027-01-01T06:40:00Z');
  for (const { id } of RANGES) {
    const s = spanOf(id, now, 'Europe/Istanbul', at('2025-03-01T00:00:00Z'));
    const last = s.start + (s.points - 1) * s.step;
    const wall = toWall(now, s.zone);
    assert.ok(last <= wall && wall < last + s.step, id);
    assert.equal(s.from, fromWall(s.start, s.zone), id);
  }
  assert.deepEqual([spanOf('24h', now, 'UTC').step, spanOf('24h', now, 'UTC').points], [HOUR, 25]);
  assert.equal(spanOf('30d', now, 'UTC').start, at('2026-12-02T00:00:00Z'));
});

test('all time has days while there are few, and weeks after that', () => {
  const now = at('2027-01-01T06:40:00Z');
  assert.equal(spanOf('all', now, 'UTC', now - 20 * DAY).step, DAY);
  const long = spanOf('all', now, 'UTC', now - 400 * DAY);
  assert.equal(long.step, 7 * DAY);
  assert.ok(long.from <= now - 400 * DAY);
  assert.ok(spanOf('all', now, 'UTC', 0).points < 600);
});

test('names below a chart stand at times people think in', () => {
  const points = (from: string, step: number, n: number) => Array.from({ length: n }, (_, i) => at(from) + i * step);
  const names = (times: number[], most: number) => marksOf(times, most).map((i) => new Date(times[i]!).toISOString().slice(5, 16));
  assert.deepEqual(names(points('2026-12-25T00:00:00Z', 3 * HOUR, 58), 8), [25, 26, 27, 28, 29, 30, 31].map((d) => `12-${d}T00:00`).concat('01-01T00:00'));
  assert.deepEqual(names(points('2026-12-31T06:00:00Z', HOUR, 25), 8), ['12-31T06:00', '12-31T12:00', '12-31T18:00', '01-01T00:00', '01-01T06:00']);
  assert.deepEqual(names(points('2026-12-31T05:59:00Z', 60_000, 61), 4), ['12-31T06:00', '12-31T06:15', '12-31T06:30', '12-31T06:45']);
  assert.equal(marksOf(points('2026-12-02T00:00:00Z', DAY, 31), 8).length, 8);
  assert.deepEqual(marksOf(points('2026-12-28T00:00:00Z', 7 * DAY, 3), 8), [0, 1, 2]);
  assert.deepEqual([marksOf([], 5), marksOf([at('2026-12-28T00:00:00Z')], 5)], [[], [0]]);
});
