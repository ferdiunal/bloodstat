import assert from 'node:assert/strict';
import test from 'node:test';
import { barOf, MOST, runsOf, traceSql, type TraceRow } from '../lib/runs.ts';

const request = (more: object = {}): TraceRow => ['backend request', { trace_id: 't', run_id: 'a', method: 'POST', route: '/orders', status: 201, duration_ms: 40, truncated_events: 0, ...more }, 1000];
const job = (run: string, at: number, more: object = {}): TraceRow => ['background job', { trace_id: 't', run_id: run, job: 'order.import', job_kind: 'queue', duration_ms: 90, wait_ms: 12, failed: false, ...more }, at];
const query = (run: string, from: number, fingerprint: string, more: object = {}): TraceRow => ['db query', { trace_id: 't', run_id: run, fingerprint, summary: `${fingerprint}.list`, source: 'src/a.rs:1', offset_ms: from, duration_ms: 2, outcome: 'success', sql_outcome: 'success', ...more }, 1000 + from];

test('a request and the jobs that came of it are runs of their own, and so is every try', () => {
  const runs = runsOf([request(), query('a', 1, 'x'), job('b', 1100, { failed: true, error_type: 'timeout' }), query('b', 1, 'y'), job('c', 1900), query('c', 1, 'y')]);
  assert.deepEqual(runs.map((r) => [r.kind, r.name, r.failed, r.steps.length]), [['request', 'POST /orders', false, 1], ['queue', 'order.import', true, 1], ['queue', 'order.import', false, 1]]);
  assert.equal(runs[1]!.end, 'timeout');
  assert.equal(runs[1]!.wait, 12);
});

test('the same query one right after the other is one step, and something in between parts them', () => {
  const [run] = runsOf([request(), query('a', 1, 'x'), query('a', 3, 'x'), query('a', 5, 'x', { sql_outcome: 'error' }), query('a', 7, 'y'), query('a', 9, 'x')]);
  assert.deepEqual(run!.steps.map((s) => [s.name, s.times, s.ms, s.failed]), [['x.list', 3, 6, true], ['y.list', 1, 2, false], ['x.list', 1, 2, false]]);
});

test('steps stand in the order in which they began, whenever they came in', () => {
  const [run] = runsOf([query('a', 7, 'y'), query('a', 1, 'x'), request()]);
  assert.deepEqual(run!.steps.map((s) => s.name), ['x.list', 'y.list']);
  assert.equal(run!.name, 'POST /orders');
});

test('the properties come as JSON in a text', () => {
  const [event, p, at] = query('a', 1, 'x');
  const runs = runsOf([[request()[0], JSON.stringify(request()[1]), 1000], [event, JSON.stringify(p), at]]);
  assert.deepEqual([runs[0]!.name, runs[0]!.steps[0]!.name], ['POST /orders', 'x.list']);
  assert.equal(runsOf([['db query', 'no json', 5]]).length, 1);
});

test('steps whose request is missing are still shown', () => {
  const [run] = runsOf([query('a', 10, 'x')]);
  assert.deepEqual([run!.kind, run!.name, run!.ms, run!.steps.length], ['unknown', '', 12, 1]);
});

test('a request that the page sent to its own server belongs to it, and old events have only a trace', () => {
  const runs = runsOf([request({ run_id: undefined }), request({ run_id: undefined, nested: true, route: '/inner', duration_ms: 5 }), query('a', 1, 'x', { run_id: undefined })]);
  assert.equal(runs.length, 1);
  assert.deepEqual([runs[0]!.name, runs[0]!.ms, runs[0]!.steps.length], ['POST /orders', 40, 1]);
});

test('a query that worked is no failure, whatever became of its answer', () => {
  const [run] = runsOf([request(), query('a', 1, 'x', { outcome: 'error' })]);
  assert.equal(run!.steps[0]!.failed, false);
});

test('a bar is in its place, and never too thin to see or outside', () => {
  const step = (from: number, ms: number) => ({ ...runsOf([query('a', from, 'x', { duration_ms: ms })])[0]!.steps[0]! });
  assert.deepEqual(barOf(step(20, 40), 80), { left: 25, width: 50 });
  assert.equal(barOf(step(0, 0), 80).width, 0.5);
  const late = barOf(step(200, 40), 80);
  assert.ok(late.left + late.width <= 100.01);
  assert.deepEqual(barOf(step(0, 1), 0), { left: 0, width: 100 });
});

test('a trace is asked with one more event than is shown', () => {
  assert.match(traceSql("a'b"), new RegExp(`trace_id = 'a''b' .* LIMIT ${MOST + 1}$`));
});
