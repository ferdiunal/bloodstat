import assert from 'node:assert/strict';
import { test } from 'node:test';
import type { Cohort, Experiment, Flag, Survey } from '../lib/api.ts';
import { cohortBody, experimentBody, flagBody, jsonIn, NEW_EXPERIMENT, NEW_FLAG, NEW_QUESTION, NEW_SURVEY, readCohort, readFlag, readSurvey, sayCohort, surveyBody, Wrong } from '../lib/forms.ts';
import { setLanguage } from '../lib/i18n.ts';
import { listOf, pageOf, readNext } from '../lib/pages.ts';

setLanguage('en');
const trait = { key: 'email', operator: 'icontains', value: '@example.com' };

test('a cohort comes back as it was filled in', () => {
  const form = { name: 'Buyers', every: false, deeds: [{ did: true, event: 'order', times: '3', days: '30' }, { did: false, event: '$pageview', times: '1', days: '7' }], traits: [trait, { key: 'plan', operator: 'exact', value: 'pro, team' }] };
  const body = cohortBody(form);
  const cohort = { ...body, id: 1, is_static: false, query: null } as unknown as Cohort;
  assert.deepEqual(readCohort(cohort), form);
  assert.match(sayCohort(cohort), /did order 3 times or more in 30 days, or didn't do .* in 7 days, or email contains @example.com, or plan is pro or team/);
});

test('a row that is half empty is never left out, because more people would be in it', () => {
  const empty = { key: '', operator: 'exact', value: '' };
  for (const bad of [{ ...trait, key: ' ' }, { ...trait, value: '' }, { key: 'plan', operator: 'exact', value: ' , ' }]) {
    assert.throws(() => cohortBody({ name: 'A', every: true, deeds: [], traits: [trait, bad] }), Wrong);
    assert.throws(() => flagBody({ ...NEW_FLAG, key: 'a', traits: [trait, bad] }), Wrong);
  }
  assert.equal(flagBody({ ...NEW_FLAG, key: 'a', traits: [trait, empty] }).filters.groups![0]!.properties!.length, 1);
  assert.throws(() => cohortBody({ name: 'A', every: true, deeds: [], traits: [empty] }), Wrong);
  assert.throws(() => cohortBody({ name: 'A', every: true, deeds: [{ did: true, event: 'x', times: '0', days: '7' }], traits: [] }), Wrong);
});

test('what a form has no room for stays JSON', () => {
  const cohort = (values: object[]) => ({ id: 1, name: 'A', is_static: false, query: null, filters: { properties: { type: 'AND', values } } }) as unknown as Cohort;
  assert.equal(readCohort(cohort([{ type: 'OR', values: [] }, { type: 'OR', values: [] }])), null);
  assert.equal(readCohort(cohort([{ type: 'behavioral', key: 'x', value: 'performed_event', time_value: 2, time_interval: 'week' }])), null);
  assert.equal(readCohort(cohort([{ type: 'person', key: 'x', operator: 'exact', value: ['a, b'] }])), null);
  const flag = (groups: object[], more = {}) => ({ key: 'a', name: '', filters: { groups, ...more } }) as unknown as Flag;
  assert.equal(readFlag(flag([{}, {}])), null);
  assert.equal(readFlag(flag([{ variant: 'test' }])), null);
  assert.equal(readFlag(flag([{}], { holdout: { id: 1 } })), null);
  assert.equal(readFlag(flag([{ rollout_percentage: null }]))?.share, '100');
  assert.throws(() => jsonIn('[1]'), Wrong);
  assert.throws(() => jsonIn('{a}'), Wrong);
});

test('a flag comes back as it was filled in, and keeps what the form does not show', () => {
  const form = { ...NEW_FLAG, key: 'new-basket', name: 'Basket', share: '12.5', cohort: '4', traits: [trait], variants: [{ key: 'a', share: '50', payload: '{"c":1}' }, { key: 'b', share: '50', payload: '' }] };
  const body = flagBody(form);
  assert.deepEqual(readFlag(body as Flag), form);
  const was = { ...body, filters: { ...body.filters, extra: 1, multivariate: { variants: [{ key: 'a', name: 'First', rollout_percentage: 50 }, { key: 'b', name: 'Second', rollout_percentage: 50 }] } } } as unknown as Flag;
  const next = flagBody({ ...form, variants: [{ key: 'a', share: '40', payload: '' }, { key: 'c', share: '60', payload: '' }] }, was).filters as unknown as { extra: number; multivariate: unknown; payloads: unknown };
  assert.equal(next.extra, 1);
  assert.deepEqual(next.multivariate, { variants: [{ key: 'a', name: 'First', rollout_percentage: 40 }, { key: 'c', name: 'Second', rollout_percentage: 60 }] });
  assert.deepEqual(next.payloads, {});
  for (const bad of [{ key: 'a b' }, { share: '101' }, { share: '' }, { variants: [], payload: 'red' }]) assert.throws(() => flagBody({ ...form, ...bad }), Wrong);
});

test('an experiment counts what somebody chose', () => {
  const form = { ...NEW_EXPERIMENT, name: 'Button', key: 'green', goals: [{ event: 'order', how: 'did', of: '' }, { event: 'order', how: 'sum', of: 'price' }, { event: '', how: 'did', of: '' }] };
  const { metrics } = experimentBody(form) as unknown as { metrics: NonNullable<Experiment['metrics']> & { metric_type: string; source?: { math_property?: string } }[] };
  assert.deepEqual(metrics.map((x) => x.metric_type), ['funnel', 'mean']);
  assert.equal(metrics[1]!.source?.math_property, 'price');
  assert.throws(() => experimentBody({ ...form, variants: form.variants.slice(1) }), Wrong);
  assert.throws(() => experimentBody({ ...form, goals: [{ event: 'order', how: 'sum', of: '' }] }), Wrong);
  assert.throws(() => experimentBody({ ...form, goals: [] }), Wrong);
});

test('a survey keeps the labels of a question, unless it becomes another kind', () => {
  const was = {
    name: 'A', type: 'popover', linked_flag_id: 3, conditions: { url: '/a', urlMatchType: 'exact', linkedFlagVariant: 'x', seenSurveyWaitPeriodInDays: 9 },
    questions: [{ id: 'q1', type: 'rating', question: 'How?', scale: 10, display: 'number', lowerBoundLabel: 'Meh', upperBoundLabel: 'Wow' }, { id: 'q2', type: 'single_choice', question: 'Which?', choices: ['a, b', 'c'] }],
  } as unknown as Survey;
  const form = readSurvey(was);
  assert.deepEqual(form.questions.map((q) => [q.kind, q.more]), [['rating10', ''], ['single_choice', 'a, b | c']]);
  const same = surveyBody(form, was) as Survey & { conditions: Record<string, unknown> };
  assert.deepEqual(same.questions, was.questions);
  assert.deepEqual(same.conditions, was.conditions);
  const next = surveyBody({ ...form, flag: '4', questions: [{ ...form.questions[0]!, kind: 'open' }, { ...NEW_QUESTION, text: 'More?', kind: 'multiple_choice', more: 'x, y' }, NEW_QUESTION] }, was) as typeof same;
  assert.deepEqual(next.questions, [{ id: 'q1', type: 'open', question: 'How?' }, { type: 'multiple_choice', question: 'More?', choices: ['x', 'y'] }]);
  assert.equal('linkedFlagVariant' in next.conditions, false);
  assert.throws(() => surveyBody(NEW_SURVEY), Wrong);
  assert.throws(() => surveyBody({ ...NEW_SURVEY, name: 'A', questions: [{ ...NEW_QUESTION, text: 'Which?', kind: 'single_choice', more: 'one' }] }), Wrong);
});

test('addresses of pages', () => {
  assert.equal(pageOf('/person', 'a&b/c'), '/person?id=a%26b%2Fc');
  assert.equal(listOf('/flag'), '/feature-flags');
  assert.equal(listOf('/sql'), '/sql');
  assert.equal(listOf('/query'), '/queries');
  assert.equal(listOf('/request'), '/queries');
  assert.equal(listOf('/constructor'), '/constructor');
  for (const [next, to] of [['/sql?q=1', '/sql?q=1'], ['/panel/people', '/people'], ['/panel', '/'], ['//evil.example', null], ['/\\evil.example', null], ['https://evil.example', null], ['/panel//evil.example', null], ['', null], [null, null]] as const) assert.equal(readNext(next), to, String(next));
});
