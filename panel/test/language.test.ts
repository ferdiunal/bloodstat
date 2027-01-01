import assert from 'node:assert/strict';
import { afterEach, test } from 'node:test';
import { m, setLanguage, t, upper } from '../lib/i18n.ts';
import { TR } from '../lib/tr.ts';
import { texts } from './texts.mjs';

afterEach(() => setLanguage('tr'));

const gaps = (text: string): string[] => (text.match(/\{\w+\}/g) ?? []).sort();

test('every text of the panel has a Turkish one, and none is left over', () => {
  const used = texts();
  assert.ok(used.size > 400);
  assert.deepEqual([...used].filter(([text]) => !(text in TR)).map(([text, file]) => `${file}: ${text}`), []);
  assert.deepEqual(Object.keys(TR).filter((text) => !used.has(text)), []);
});

test('a translation has the same gaps to fill in', () => {
  for (const [en, tr] of Object.entries(TR)) assert.deepEqual(gaps(tr), gaps(en), en);
});

test('a text comes in the language that somebody chose', () => {
  assert.equal(t('Visitors'), 'Ziyaretçi');
  assert.equal(t('{n} answers', { n: 4 }), '4 yanıt');
  const unknown = 'something without a translation';
  assert.equal(t(m(unknown)), unknown);
  assert.equal(upper('istanbul'), 'İSTANBUL');
  setLanguage('en');
  assert.equal(t('Visitors'), 'Visitors');
  assert.equal(t('{n} answers', { n: 4 }), '4 answers');
  assert.equal(t('{n} and {who}', { n: 1 }), '1 and {who}');
});
