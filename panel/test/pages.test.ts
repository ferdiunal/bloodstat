import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { gzipSync } from 'node:zlib';
import { depthOf, placesOf, readHeatPages, shareAt, type Heat } from '../lib/heat.ts';
import { consoleOf, isPlayable, momentOf, playTime, readRecording, withoutKnown } from '../lib/recording.ts';
import { readSetup } from '../lib/setup.ts';
import { errorOf, nameIn, stepOf, turnsOf } from '../lib/trace.ts';

test('a recording is unzipped, put in order, and can be of one window only', async () => {
  const zip = (x: unknown) => gzipSync(JSON.stringify(x)).toString('latin1');
  const text = [
    ['b', { type: 3, timestamp: 30, data: { source: 0, texts: zip([{ id: 1 }]), adds: [] }, cv: '2024-10' }], ['a', { type: 2, timestamp: 20, data: zip({ node: 'é' }), cv: '2024-10' }], ['a', { type: 4, timestamp: 10, data: { width: 5 } }],
  ].map((x) => JSON.stringify(x)).join('\n');
  const all = await readRecording(`${text}\n\n`);
  assert.deepEqual(all.map((e) => e.timestamp), [10, 20, 30]);
  assert.deepEqual(all[1]!.data, { node: 'é' });
  assert.deepEqual(all[2]!.data, { source: 0, texts: [{ id: 1 }], adds: [] });
  assert.equal((await readRecording(text, 'a')).length, 2);
  assert.equal(isPlayable(all), true);
  assert.equal(isPlayable(all.filter((e) => e.type !== 2)), false);
});

test('a moment in a recording starts at the last whole picture before it', () => {
  const all = [[4, 1], [2, 2], [3, 3], [4, 4], [2, 5], [3, 6], [3, 9]].map(([type, timestamp]) => ({ type: type!, timestamp: timestamp! }));
  const at = (ms: number) => momentOf(all, ms)!.events.map((e) => [e.type, e.timestamp]);
  assert.deepEqual(at(7), [[4, 5], [2, 5], [3, 6], [5, 8]]);
  assert.deepEqual(at(3), [[4, 2], [2, 2], [3, 3], [5, 4]]);
  // Before the first one there is nothing, so it is that one.
  assert.deepEqual(at(0), [[4, 2], [2, 2], [5, 3]]);
  assert.equal(momentOf(all.slice(2, 3), 3), null);
});

test('what the page wrote to its console', () => {
  const line = (level: string, ...payload: string[]) => ({ type: 6, timestamp: 1, data: { plugin: 'rrweb/console@1', payload: { level, payload } } });
  const lines = consoleOf([line('log', '"a"', '{"b":1}'), line('error', '"Uncaught Error: no money"'), { type: 6, timestamp: 2, data: { plugin: 'x' } }]);
  assert.deepEqual(lines, [{ at: 1, bad: false, text: 'a {"b":1}' }, { at: 1, bad: true, text: 'Uncaught Error: no money' }]);
  assert.equal(withoutKnown(lines, ['no money']).length, 1);
  assert.deepEqual([playTime(-5), playTime(64_400), playTime(3_661_000)], ['0:00', '1:04', '1:01:01']);
});

test('the pages that have heat', () => {
  const html = `<figure data-from="/heatmaps/places?kind=clicks&amp;screen=phone&amp;range=7d&amp;page=https%3A%2F%2Fa.example%2F"></figure><ol class="rows">
    <li><a href="/heatmaps?kind=clicks&amp;page=1" aria-current="true" title="https://a.example/" style="--w:100%"><span><b>/</b></span><b>1.2K</b></a></li><li><a href="/heatmaps?kind=clicks&amp;page=2" title="https://a.example/x?a=&quot;1&amp;2" style="--w:4%"><span>/x?a=&quot;1&amp;2</span><b>42</b></a></li></ol>`;
  assert.deepEqual(readHeatPages(html), { kind: 'clicks', screen: 'phone', page: 'https://a.example/', pages: [{ page: 'https://a.example/', name: '/', n: 1200 }, { page: 'https://a.example/x?a="1&2', name: '/x?a="1&2', n: 42 }] });
  assert.equal(readHeatPages('<p>Nobody has clicked yet</p>'), null);
});

test('how far down people came', () => {
  const heat = { sizes: [[1000, 500]], places: [0, 1, 100, 0, 2, 0, 1, 300, 0, 2, 9, 1, 1, 0, 1, 7] } as unknown as Heat;
  const points = placesOf(heat);
  assert.equal(points.length, 2);
  assert.equal(shareAt(points, 200).part, 0.5);
  assert.deepEqual([depthOf(points, 0.75), depthOf(points, 0.5), depthOf([], 0.5)], [100, 300, 0]);
});

test('the key and the tokens on the page Set up', async () => {
  assert.deepEqual(readSetup('claude --header &quot;Authorization: Bearer key_a1&quot;</code><button name="forget" value="phc_a&amp;b">x</button><button name="forget" value="phc_c">'), { key: 'key_a1', tokens: ['phc_a&b', 'phc_c'] });
  assert.deepEqual(readSetup(''), { key: null, tokens: [] });
  // Bloodstat's own page has to go on writing them like this.
  const pages = await readFile(new URL('../../src/pages.blood', import.meta.url), 'utf8');
  assert.match(pages, /Authorization: Bearer/);
  assert.match(pages, /name=\\?"forget\\?" value=/);
});

test('conversations as each provider writes them', () => {
  assert.deepEqual(turnsOf('[{"role":"system","content":"Be nice"},{"role":"user","content":[{"type":"text","text":"Hi"},{"type":"text","text":"there"}]}]', 'user'), [{ role: 'system', words: 'Be nice' }, { role: 'user', words: 'Hi\nthere' }]);
  assert.deepEqual(turnsOf([{ message: { role: 'assistant', content: null, tool_calls: [{ function: { name: 'find', arguments: '{"a":1}' } }] } }], 'assistant'), [{ role: 'assistant', words: 'find({"a":1})' }]);
  assert.deepEqual(turnsOf('just words', 'user'), [{ role: 'user', words: 'just words' }]);
  assert.deepEqual(turnsOf(null, 'user'), []);
  assert.equal(errorOf('{"message":"too long","stack":"…"}'), 'too long');
  const step = stepOf('$ai_generation', 'u', { $ai_model: 'm', $ai_input_tokens: 5, $ai_is_error: true, $ai_error: 'no', $ai_input: 'a' });
  assert.deepEqual([step?.name, step?.input, step?.output, step?.error, step?.turns.length], ['m', 5, null, 'no', 1]);
  assert.equal(stepOf('$ai_trace', 'u', {}), null);
  assert.equal(nameIn([['$ai_trace', { $ai_span_name: 'Help' }]]), 'Help');
});
