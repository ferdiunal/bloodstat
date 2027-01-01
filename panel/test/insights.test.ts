import assert from 'node:assert/strict';
import test from 'node:test';
import { averageRetention, funnelQuery, linkTo, readFunnel, readRetention, readTrends, retentionQuery, stepFrom, trendsQuery } from '../lib/insights.ts';
import { setLanguage } from '../lib/i18n.ts';

setLanguage('en');

test('a funnel with and without a split', () => {
  const steps = [{ count: 100, median_conversion_time: null }, { count: 40, median_conversion_time: 12 }, { count: 10, median_conversion_time: 60 }];
  const [all] = readFunnel(steps);
  assert.deepEqual(all!.steps.map((s) => [s.share, s.stepShare]), [[1, 1], [0.4, 0.4], [0.1, 0.25]]);
  const parts = readFunnel([steps.map((s) => ({ ...s, breakdown_value: ['Chrome'] })), []]);
  assert.deepEqual(parts.map((p) => p.name), ['Chrome']);
  assert.equal(readFunnel([{ count: 0, median_conversion_time: null }, { count: 0, median_conversion_time: null }])[0]!.steps[1]!.share, 0);
});

test('retention leaves out what is still to come', () => {
  const row = (date: string, ...counts: number[]) => ({ date, values: counts.map((count) => ({ count })) });
  const rows = readRetention([row('2026-12-14T00:00:00Z', 100, 50, 20), row('2026-12-21T00:00:00Z', 50, 10, 0), row('2026-12-28T00:00:00Z', 10, 0, 0)]);
  assert.deepEqual(rows.map((r) => r.shares), [[1, 0.5, 0.2], [1, 0.2, null], [1, null, null]]);
  // +1 of the second row and +2 of the first are still going on.
  assert.deepEqual(averageRetention(rows), [1, 0.5, null]);
});

test('lines of a trend', () => {
  const raw = (label: string, breakdown_value?: string) => ({ label, count: 3, data: [1, 2], days: ['2026-12-31', '2027-01-01'], breakdown_value });
  assert.deepEqual(readTrends([raw('$pageview')], (s) => `<${s}>`).lines.map((l) => l.name), ['<$pageview>']);
  assert.deepEqual(readTrends([raw('x', 'Chrome'), raw('x', '$$_posthog_breakdown_other_$$'), raw('x', '')], String).lines.map((l) => l.name), ['Chrome', 'Others', '(none)']);
  assert.deepEqual(readTrends([], String), { days: [], lines: [] });
});

test('a saved chart opens with what it was made from', () => {
  const steps = ['$pageview', '/a b', "it's"];
  assert.equal(linkTo(funnelQuery(steps.map(stepFrom), '7d', '1h', '$browser')), "/funnels?range=7d&s=%24pageview&s=%2Fa%20b&s=it's&within=1h&by=%24browser");
  assert.equal(linkTo(funnelQuery([stepFrom('a')], 'all', '', '')), '/funnels?range=all&s=a&within=14d');
  assert.equal(linkTo(retentionQuery('Week', 9, 'a', 'b')), '/retention?every=Week&first=a&again=b');
  assert.equal(linkTo(trendsQuery(['a', 'b'], 'total', '30d', 'week', '')), '/trends?range=30d&e=a&e=b&count=total&each=week');
  assert.equal(linkTo({ kind: 'DataVisualizationNode', source: { kind: 'HogQLQuery', query: 'SELECT 1' } }), '/sql?q=SELECT%201');
  assert.equal(linkTo({ kind: 'PathsQuery' }), null);
});
