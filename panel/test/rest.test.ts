import assert from 'node:assert/strict';
import test from 'node:test';
import { Api, readAddress, type Flag } from '../lib/api.ts';
import { framesOf } from '../lib/errors.ts';
import { liftOf, valueOf } from '../lib/experiments.ts';
import { conditionsOf, reachOf, withShare } from '../lib/flags.ts';
import { setLanguage } from '../lib/i18n.ts';

setLanguage('en');

test('addresses that people type and paste', () => {
  assert.deepEqual(readAddress(' stats.example.com '), { base: 'https://stats.example.com', key: null });
  assert.deepEqual(readAddress('localhost:7777'), { base: 'http://localhost:7777', key: null });
  assert.deepEqual(readAddress('192.168.1.5:7777/'), { base: 'http://192.168.1.5:7777', key: null });
  assert.deepEqual(readAddress('http://localhost:7777/login?key=key_abc%20d'), { base: 'http://localhost:7777', key: 'key_abc d' });
  for (const bad of ['', '   ', 'ftp://x', 'javascript:alert(1)//', 'https://']) assert.equal(readAddress(bad), null, bad);
});

test('the key goes to Bloodstat only as a header, and what it says is what people read', async () => {
  const before = globalThis.fetch;
  const seen: { url: string; init: RequestInit }[] = [];
  let answer = () => new Response('{"detail":"No such event."}', { status: 400 });
  globalThis.fetch = (async (url: string, init: RequestInit) => { seen.push({ url, init }); return answer(); }) as typeof fetch;
  try {
    let refused = 0;
    const api = new Api('https://s.example', 'key_1', () => { refused += 1; });
    await assert.rejects(api.get('persons/', { search: 'a&b', limit: undefined }), { message: 'No such event.', status: 400 });
    assert.equal(seen[0]!.url, 'https://s.example/api/projects/1/persons/?search=a%26b');
    assert.equal((seen[0]!.init.headers as Record<string, string>).Authorization, 'Bearer key_1');
    assert.equal(seen[0]!.init.credentials, 'omit');
    answer = () => new Response('{}', { status: 401 });
    await assert.rejects(api.get(''));
    assert.equal(refused, 1);
    answer = () => new Response('<html>', { status: 200 });
    await assert.rejects(api.get(''), /something else than Bloodstat/);
    answer = () => new Response(null, { status: 204 });
    assert.equal(await api.remove('insights/1/'), undefined);
  } finally {
    globalThis.fetch = before;
  }
});

test('who gets a flag', () => {
  const flag = (groups: object[]) => ({ id: 1, key: 'k', filters: { groups, payloads: { true: '1' } } }) as unknown as Flag;
  assert.equal(reachOf(flag([])), 'Nobody');
  assert.equal(reachOf(flag([{ properties: [], rollout_percentage: null }])), 'Everybody');
  assert.equal(reachOf(flag([{ properties: [], rollout_percentage: 35 }])), '35% of people');
  assert.deepEqual(conditionsOf({ properties: [{ key: 'plan', operator: 'exact', value: ['pro', 'team'] }, { key: 'id', type: 'cohort', value: 3 }, { key: 'mail', operator: 'is_set', value: 'is_set' }] }), ['plan is pro or team', 'in cohort 3', 'mail is set']);
  // The rest of the flag goes back as it came.
  assert.deepEqual(withShare(flag([{ rollout_percentage: 1, variant: 'a' }, { rollout_percentage: 2 }]), 1, 50), { filters: { payloads: { true: '1' }, groups: [{ rollout_percentage: 1, variant: 'a' }, { rollout_percentage: 50 }] } });
});

test('results of an experiment', () => {
  const arm = (key: string, n: number, sum: number, steps: number[] | null) => ({ key, number_of_samples: n, sum, step_counts: steps, validation_failures: [] });
  const funnel = { kind: 'ExperimentMetric', metric_type: 'funnel' };
  assert.equal(valueOf(funnel, arm('a', 100, 7, [50, 20])), 0.2);
  assert.equal(valueOf({ ...funnel, metric_type: 'mean' }, arm('a', 100, 700, null)), 7);
  assert.equal(liftOf(funnel, arm('a', 100, 0, [20]), arm('b', 100, 0, [30]))!.toFixed(6), '0.500000');
  assert.equal(liftOf(funnel, arm('a', 100, 0, [0]), arm('b', 100, 0, [30])), null);
  assert.equal(valueOf(funnel, arm('a', 0, 0, [0])), null);
});

test('stack traces begin with the line that failed', () => {
  const list = [{ type: 'TypeError', value: 'no', stacktrace: { frames: [{ function: 'outer', filename: 'https://x.example/a.js', lineno: 1, colno: 2, in_app: false }, { function: 'inner', filename: 'https://x.example/b.js', lineno: 3 }] } }];
  const want = [{ type: 'TypeError', message: 'no', frames: [{ what: 'inner', where: '/b.js:3', own: true }, { what: 'outer', where: '/a.js:1:2', own: false }] }];
  assert.deepEqual(framesOf(list), want);
  assert.deepEqual(framesOf(JSON.stringify(list)), want);
  for (const odd of [null, undefined, 'x', {}, [null]]) assert.deepEqual(framesOf(odd), []);
  assert.deepEqual(framesOf([{ type: 'E', value: 'm', stacktrace: null }]), [{ type: 'E', message: 'm', frames: [] }]);
});
