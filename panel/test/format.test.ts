import assert from 'node:assert/strict';
import test from 'node:test';
import { ago, dollars, length, percent, pointName, pretty, short, show, valueName } from '../lib/format.ts';
import { DAY, HOUR } from '../lib/time.ts';
import { setLanguage } from '../lib/i18n.ts';

setLanguage('en');

test('numbers', () => {
  assert.deepEqual([0, 999, 1000, 1234567, -1234].map((n) => pretty(n)), ['0', '999', '1,000', '1,234,567', '-1,234']);
  assert.equal(pretty(1234.5, 2), '1,234.50');
  assert.deepEqual([9999, 12_345, 122_400, 3_400_000, 2e9].map(short), ['9,999', '12.3K', '122K', '3.4M', '2B']);
  assert.deepEqual([0, 0.054, 0.5, 1].map(percent), ['0%', '5.4%', '50%', '100%']);
});

test('amounts have as many decimals as they need', () => {
  assert.deepEqual([0, 0.0000003, 0.00072, 0.0123, 9.26, 1234.5].map(dollars), ['$0.00', '<$0.0001', '$0.0007', '$0.012', '$9.26', '$1,235']);
});

test('lengths of time', () => {
  assert.deepEqual([4, 64, 120, 3700, 200_000].map(length), ['4 s', '1 m 4 s', '2 m', '1 h 1 m', '2 d']);
  assert.deepEqual([1, 30, 90, 7200, 3 * 86_400].map((s) => ago(0, s * 1000)), ['now', '30 s ago', '1 min ago', '2 h ago', '3 d ago']);
});

test('points of a chart', () => {
  const t = Date.parse('2026-11-04T15:00:00Z');
  assert.equal(pointName(t, HOUR), '4 Nov, 15:00');
  assert.equal(pointName(t, 3 * HOUR), '4 Nov, 15:00 to 18:00');
  assert.equal(pointName(t, DAY), '4 Nov');
  assert.equal(pointName(t, 7 * DAY), 'Week of 4 Nov');
});

test('values from events', () => {
  assert.equal(valueName('$referring_domain', '$direct'), 'Direct');
  assert.equal(valueName('$timezone', 'America/New_York'), 'New York');
  assert.equal(valueName('$browser', null), '(none)');
  assert.equal(show({ a: 1 }), '{"a":1}');
  assert.equal(show(0.123456), '0.1235');
});

test('the same in Turkish', () => {
  setLanguage('tr');
  assert.deepEqual([pretty(1234567), pretty(12.5, 1), percent(0.5), percent(-0.034), short(122_400), short(2_500_000)], ['1.234.567', '12,5', '%50', '-%3,4', '122 B', '2,5 Mn']);
  assert.equal(length(3661), '1 sa 1 dk');
  assert.equal(ago(0, 90_000), '1 dk önce');
  assert.equal(pointName(Date.parse('2026-02-09T00:00:00Z'), DAY), '9 Şub');
  assert.equal(valueName('$device_type', 'Mobile'), 'Telefon');
  assert.equal(show(true), 'Evet');
  setLanguage('en');
});
