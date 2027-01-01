// What people fill in to make a flag, a cohort, an experiment or a survey, and what Bloodstat keeps of it. The forms are
// those of Bloodstat's own pages. Something that came from a program can say more than a form has room for, and then
// there is only its JSON, so that nothing gets lost.

import type { Cohort, Condition, Experiment, Flag, Group, Question, Survey, Variant } from './api.ts';
import { eventName, show } from './format.ts';
import { m, t } from './i18n.ts';
import { nodeOf, stepFrom } from './insights.ts';

/** Something in a form that Bloodstat couldn't keep. The message says what. */
export class Wrong extends Error {}

const typed = (text: string): number | null => (text.trim() !== '' && Number.isFinite(Number(text.trim().replace(',', '.'))) ? Number(text.trim().replace(',', '.')) : null);
const KEY = /^[\w-]+$/;

/** A list that somebody typed, with commas in between. */
const parts = (text: string): string[] => text.split(',').map((x) => x.trim()).filter(Boolean);

// ---------------------------------------------------------------------------------------------------------
// Conditions about people

export interface Trait { key: string; operator: string; value: string }

/** How a property can be compared, in the order of the form. */
export const OPERATORS: Record<string, string> = {
  exact: m('is'), is_not: m("isn't"), icontains: m('contains'), not_icontains: m("doesn't contain"), starts_with: m('starts with'), ends_with: m('ends with'),
  gt: m('is more than'), gte: m('is at least'), lt: m('is less than'), lte: m('is at most'), is_date_after: m('is after'), is_date_before: m('is before'),
  is_set: m('is set'), is_not_set: m("isn't set"), regex: m('matches'), not_regex: m("doesn't match"), is_date_exact: m('is on'),
};
export const ASKS = Object.keys(OPERATORS).filter((id) => id !== 'is_date_exact');

/** These say everything without a value. */
export const isBare = (operator: string): boolean => operator === 'is_set' || operator === 'is_not_set';
const isList = (operator: string): boolean => operator === 'exact' || operator === 'is_not';
const valuesOf = (c: Condition): string[] => (c.value === null || c.value === undefined ? [] : Array.isArray(c.value) ? c.value.map(show) : [typeof c.value === 'object' ? '' : String(c.value)]);
const signOf = (c: Condition): string => c.operator || 'exact';

/** A condition as a row of a form, or null if it wouldn't come back the same. */
export function traitOf(c: Condition): Trait | null {
  const operator = signOf(c);
  if (c.type !== 'person' || c.negation || !ASKS.includes(operator)) return null;
  if (isBare(operator)) return { key: c.key, operator, value: '' };
  const all = valuesOf(c);
  const fits = isList(operator) ? all.length > 0 && !all.some((v) => v.includes(',')) : all.length === 1;
  return fits && !all.some((v) => v === '' || v.trim() !== v) ? { key: c.key, operator, value: all.join(', ') } : null;
}

/** The rows that somebody filled in. Leaving out one that is half empty would make a flag or a cohort for more people. */
export function conditionsIn(rows: Trait[]): Condition[] {
  return rows.filter((r) => r.key.trim() || r.value.trim() || isBare(r.operator)).map((r) => {
    const [key, value] = [r.key.trim(), r.value.trim()];
    if (!key) throw new Wrong(value ? t('Say which property “{value}” is about, or remove that row.', { value }) : t('Say which property that is about, or remove that row.'));
    if (isBare(r.operator)) return { key, type: 'person', operator: r.operator, value: r.operator };
    const list = isList(r.operator) ? parts(value) : [value].filter(Boolean);
    if (!list.length) throw new Wrong(t('Say what {property} should be.', { property: key }));
    return { key, type: 'person', operator: r.operator, value: isList(r.operator) ? list : value };
  });
}

/** A condition in words. `nameOf` knows what a cohort is called. */
export function sayCondition(c: Condition, nameOf: (cohort: string) => string = (id) => id): string {
  if (c.type === 'cohort') {
    const name = nameOf(show(c.value));
    return c.operator === 'not_in' || c.negation ? t('not in cohort {id}', { id: name }) : t('in cohort {id}', { id: name });
  }
  if (c.type === 'behavioral') return sayDeed(c);
  const operator = signOf(c);
  const how = operator in OPERATORS ? t(OPERATORS[operator]!) : operator;
  if (isBare(operator)) return `${c.key} ${how}`;
  return t('{field} {how} {value}', { field: c.key, how, value: Array.isArray(c.value) ? c.value.join(` ${t('or')} `) : show(c.value) });
}

// ---------------------------------------------------------------------------------------------------------
// Cohorts

/** Something that people did, or didn't do. */
export interface Deed { did: boolean; event: string; times: string; days: string }
export interface CohortForm { name: string; every: boolean; deeds: Deed[]; traits: Trait[] }

interface Conditions { type?: string; values?: (Condition & Conditions)[] }

/** The conditions of a cohort, and whether all of them have to be true. Null if there are groups in groups. */
function partsOf(c: Cohort): { all: Condition[]; every: boolean } | null {
  let top: Conditions = c.filters?.properties ?? {};
  // PostHog puts one more group around them.
  if (top.values?.length === 1 && top.values[0]!.values) top = top.values[0]!;
  const all = top.values ?? [];
  if (all.some((x) => x.values)) return null;
  return { all, every: top.type?.toUpperCase() === 'AND' || all.length < 2 };
}

const whole = (n: unknown, from: number, to = Infinity): boolean => typeof n === 'number' && Number.isInteger(n) && n >= from && n <= to;

function deedOf(c: Condition): Deed | null {
  const once = c.value === 'performed_event';
  const often = c.value === 'performed_event_multiple' && c.operator === 'gte' && whole(Number(c.operator_value), 2);
  const more = c.event_filters?.length || c.explicit_datetime || c.explicit_datetime_to || c.event_type === 'actions';
  if (c.type !== 'behavioral' || !(once || often) || more || c.time_interval !== 'day' || !whole(Number(c.time_value), 1, 3650)) return null;
  return { did: !c.negation, event: String(c.key), times: once ? '1' : String(c.operator_value), days: String(c.time_value) };
}

function sayDeed(c: Condition): string {
  const times = Number(c.operator_value ?? 1);
  const values = { event: eventName(String(c.key)), times: show(times), days: show(Number(c.time_value ?? 0)) };
  const simple = deedOf(c);
  // What a form can't show is rare. The name of the event says most of it.
  if (!simple) return c.negation ? t("didn't do {event}", values) : t('did {event}', values);
  if (times > 1) return simple.did ? t('did {event} {times} times or more in {days} days', values) : t("didn't do {event} {times} times in {days} days", values);
  return simple.did ? t('did {event} in {days} days', values) : t("didn't do {event} in {days} days", values);
}

/** Who is in a cohort, in words. */
export function sayCohort(c: Cohort, nameOf?: (cohort: string) => string): string {
  if (c.query) return t('What a question in SQL finds');
  if (c.is_static) return t('A fixed list of people');
  const found = partsOf(c);
  if (!found) return t('Several groups of conditions');
  return found.all.length ? found.all.map((x) => sayCondition(x, nameOf)).join(found.every ? `, ${t('and')} ` : `, ${t('or')} `) : t('Everybody');
}

/** What the form shows for a cohort, or null if it can't show everything. */
export function readCohort(c: Cohort): CohortForm | null {
  const found = c.query || c.is_static ? null : partsOf(c);
  if (!found) return null;
  const out: CohortForm = { name: c.name, every: found.every, deeds: [], traits: [] };
  for (const x of found.all) {
    const [trait, deed] = [traitOf(x), deedOf(x)];
    if (trait) out.traits.push(trait);
    else if (deed) out.deeds.push(deed);
    else return null;
  }
  return out;
}

export function cohortBody(form: CohortForm): { name: string; filters: object } {
  const name = nameIn(form.name);
  const deeds = form.deeds.map((d): Condition => {
    const key = d.event.trim();
    if (!key) throw new Wrong(t('Say which event that is about, or remove that row.'));
    const [times, days] = [typed(d.times), typed(d.days)];
    if (!whole(times, 1) || !whole(days, 1, 3650)) throw new Wrong(t('Say how many times they did {event}, and in how many days: from 1 to 3650.', { event: eventName(key) }));
    return {
      key, type: 'behavioral', event_type: 'events', value: times! > 1 ? 'performed_event_multiple' : 'performed_event',
      ...(times! > 1 ? { operator: 'gte', operator_value: times! } : {}), time_value: days!, time_interval: 'day', negation: !d.did,
    };
  });
  const values = [...deeds, ...conditionsIn(form.traits)];
  if (!values.length) throw new Wrong(t('Say who is in it: something they did, or a property.'));
  const type = form.every ? 'AND' : 'OR';
  return { name, filters: { properties: { type, values: [{ type, values }] } } };
}

function nameIn(text: string): string {
  if (!text.trim()) throw new Wrong(t('Give it a name.'));
  return text.trim();
}

/** JSON that somebody typed. */
export function jsonIn(text: string): Record<string, unknown> {
  let json: unknown;
  try { json = JSON.parse(text); } catch { /* Said below. */ }
  if (!json || typeof json !== 'object' || Array.isArray(json)) throw new Wrong(t("This isn't JSON."));
  return json as Record<string, unknown>;
}

// ---------------------------------------------------------------------------------------------------------
// Flags

export interface VariantForm { key: string; share: string; payload: string }
export interface FlagForm {
  key: string; name: string; share: string; /** The number of a cohort, or nothing for everybody. */ cohort: string;
  traits: Trait[]; variants: VariantForm[]; /** For a flag without variants: a value for the app, as JSON. */ payload: string;
}

export const NEW_FLAG: FlagForm = { key: '', name: '', share: '100', cohort: '', traits: [], variants: [], payload: '' };

const isCohort = (c: Condition): boolean => c.type === 'cohort' && c.operator !== 'not_in' && !c.negation;

/** What the form shows for a flag, or null if it can't show everything that decides who gets it. */
export function readFlag(flag: Flag): FlagForm | null {
  const f = flag.filters;
  const [group, ...others] = f.groups ?? [];
  if (!group || others.length || (f.aggregation_group_type_index ?? null) !== null || f.early_exit || f.feature_enrollment || f.holdout) return null;
  if (group.variant || (group.aggregation_group_type_index ?? null) !== null) return null;
  const cohorts = (group.properties ?? []).filter(isCohort);
  const traits = (group.properties ?? []).filter((c) => !isCohort(c)).map(traitOf);
  if (cohorts.length > 1 || traits.includes(null)) return null;
  const payload = (key: string): string => { const v = f.payloads?.[key]; return v === undefined || v === null ? '' : typeof v === 'string' ? v : JSON.stringify(v); };
  return {
    key: flag.key, name: flag.name, share: String(group.rollout_percentage ?? 100), cohort: cohorts[0] ? show(cohorts[0].value) : '', traits: traits as Trait[],
    variants: (f.multivariate?.variants ?? []).map((v) => ({ key: v.key, share: String(v.rollout_percentage), payload: payload(v.key) })), payload: payload('true'),
  };
}

function keyIn(text: string): string {
  if (!KEY.test(text.trim())) throw new Wrong(t('The name in your code takes letters, digits, - and _ only.'));
  return text.trim();
}

/** The variants of a flag or an experiment. Bloodstat says if they don't make 100 together. */
function variantsIn(rows: { key: string; share: string }[], had: Variant[] = []): Variant[] {
  return rows.filter((r) => r.key.trim() || r.share.trim()).map((r, i) => {
    const key = r.key.trim();
    if (!key) throw new Wrong(t('Give every variant a name, or remove its row.'));
    const share = typed(r.share);
    if (share === null) throw new Wrong(t('Say how many percent get {variant}.', { variant: key }));
    // What the form doesn't show stays, such as a description.
    return { name: '', ...(had.find((v) => v.key === key) ?? had[i]), key, rollout_percentage: share };
  });
}

/** A body for a new flag, or for `was`. Only what the form shows changes. */
export function flagBody(form: FlagForm, was?: Flag): { key: string; name: string; filters: Flag['filters'] } {
  const key = keyIn(form.key);
  const share = typed(form.share);
  if (share === null || share < 0 || share > 100) throw new Wrong(t('Say for how many percent of the people it is, from 0 to 100.'));
  const properties = conditionsIn(form.traits);
  if (form.cohort) properties.push({ key: 'id', type: 'cohort', operator: 'in', value: Number(form.cohort) });
  const variants = variantsIn(form.variants, was?.filters.multivariate?.variants);
  const payloads: Record<string, string> = {};
  for (const [name, text] of variants.length ? form.variants.map((v) => [v.key.trim(), v.payload] as const) : [['true', form.payload] as const]) {
    if (!name || !text.trim()) continue;
    try { JSON.parse(text); } catch { throw new Wrong(t("This value isn't JSON: {value}. Text goes between quotes.", { value: text.trim() })); }
    payloads[name] = text.trim();
  }
  const group: Group = { ...was?.filters.groups?.[0], properties, rollout_percentage: share };
  return { key, name: form.name.trim(), filters: { ...was?.filters, groups: [group], multivariate: variants.length ? { variants } : null, payloads } };
}

// ---------------------------------------------------------------------------------------------------------
// Experiments

/** `of` is the property to add up, for a sum. */
export interface Goal { event: string; how: string; of: string }
export interface ExperimentForm { name: string; key: string; variants: { key: string; share: string }[]; goals: Goal[] }

export const GOALS: { id: string; label: string }[] = [{ id: 'did', label: m('how many do it') }, { id: 'times', label: m('how often they do it') }, { id: 'sum', label: m('the sum of') }];

export const NEW_EXPERIMENT: ExperimentForm = { name: '', key: '', variants: [{ key: 'control', share: '50' }, { key: 'test', share: '50' }], goals: [{ event: '', how: 'did', of: '' }] };

export function experimentBody(form: ExperimentForm): Pick<Experiment, 'name' | 'feature_flag_key' | 'parameters' | 'metrics'> {
  const name = nameIn(form.name);
  const key = keyIn(form.key);
  const variants = variantsIn(form.variants);
  if (variants.length < 2) throw new Wrong(t('An experiment needs two variants to compare.'));
  const metrics = form.goals.filter((g) => g.event.trim() || g.of.trim()).map((g) => {
    const [event, of] = [g.event.trim(), g.of.trim()];
    if (!event) throw new Wrong(t('Say which event that is about, or remove that row.'));
    if (g.how === 'sum' && !of) throw new Wrong(t('Say which property to add up.'));
    const node = { ...nodeOf(stepFrom(event)), name: event };
    if (g.how === 'did') return { kind: 'ExperimentMetric', metric_type: 'funnel', name: event, series: [node] };
    return { kind: 'ExperimentMetric', metric_type: 'mean', name: g.how === 'sum' ? `${of}, ${event}` : event, source: g.how === 'sum' ? { ...node, math: 'sum', math_property: of } : node };
  });
  if (!metrics.length) throw new Wrong(t('Say what people should do more.'));
  return { name, feature_flag_key: key, parameters: { feature_flag_variants: variants }, metrics };
}

// ---------------------------------------------------------------------------------------------------------
// Surveys

/** `id` is there for a question that is kept already. `more` has the choices, or the link. */
export interface QuestionForm { id: string; text: string; kind: string; more: string }
export interface SurveyForm { name: string; questions: QuestionForm[]; url: string; fits: string; /** The number of a flag, or nothing for everybody. */ flag: string }

export const KINDS: { id: string; label: string }[] = [
  { id: 'open', label: m('Their own words') }, { id: 'rating10', label: m('A number from 0 to 10') }, { id: 'rating5', label: m('One of five faces') },
  { id: 'single_choice', label: m('One of these') }, { id: 'multiple_choice', label: m('Some of these') }, { id: 'link', label: m('A link to click') },
];

/** How the address of a page is compared. */
export const FITS: { id: string; label: string }[] = [
  { id: 'icontains', label: m('with this in the address') }, { id: 'not_icontains', label: m('without this in the address') }, { id: 'exact', label: m('with exactly this address') },
  { id: 'is_not', label: m('with any address but this') }, { id: 'regex', label: m('with an address that matches') }, { id: 'not_regex', label: m("with an address that doesn't match") },
];

export const NEW_QUESTION: QuestionForm = { id: '', text: '', kind: 'open', more: '' };
export const NEW_SURVEY: SurveyForm = { name: '', questions: [NEW_QUESTION], url: '', fits: 'icontains', flag: '' };

/** A rating that the form doesn't have stays what it is, and is called `rating`. */
function kindOf(q: Question): string {
  if (q.type !== 'rating') return q.type || 'open';
  return q.scale === 10 && q.display !== 'emoji' ? 'rating10' : q.scale === 5 && q.display !== 'number' ? 'rating5' : 'rating';
}

export const hasChoices = (kind: string): boolean => kind === 'single_choice' || kind === 'multiple_choice';

/** The choices on one line. If there is a comma in one of them, there are lines between them. */
const moreOf = (q: Question): string => q.link || (q.choices ?? []).join(q.choices?.some((c) => c.includes(',')) ? ' | ' : ', ');

export const readSurvey = (s: Survey): SurveyForm => ({
  name: s.name, questions: s.questions.map((q) => ({ id: q.id, text: q.question, kind: kindOf(q), more: moreOf(q) })),
  url: s.conditions?.url ?? '', fits: s.conditions?.urlMatchType || 'icontains', flag: s.linked_flag_id ? String(s.linked_flag_id) : '',
});

// What only fits one kind of answer, and goes when somebody chooses another.
const OF_KIND = ['choices', 'hasOpenChoice', 'shuffleOptions', 'branching', 'link', 'scale', 'display', 'lowerBoundLabel', 'upperBoundLabel'];

function questionIn(q: QuestionForm, was: Question | undefined, n: number): Question {
  const text = q.text.trim();
  if (!text) throw new Wrong(t('Question {n} is empty.', { n }));
  if (was && kindOf(was) === q.kind && moreOf(was) === q.more.trim()) return { ...was, question: text };
  const kept = Object.fromEntries(Object.entries(was ?? {}).filter(([k]) => (was && kindOf(was) === q.kind) || !OF_KIND.includes(k)));
  const out = { ...kept, ...(q.id ? { id: q.id } : {}), type: q.kind.startsWith('rating') ? 'rating' : q.kind, question: text } as Question;
  // These stand on the site, below the numbers and the faces.
  if (q.kind === 'rating10') return { ...out, scale: 10, display: 'number', lowerBoundLabel: t('Not at all'), upperBoundLabel: t('Very') };
  if (q.kind === 'rating5') return { ...out, scale: 5, display: 'emoji', lowerBoundLabel: t('Bad'), upperBoundLabel: t('Good') };
  if (hasChoices(q.kind)) {
    const choices = q.more.split(q.more.includes('|') ? '|' : ',').map((c) => c.trim()).filter(Boolean);
    if (choices.length < 2) throw new Wrong(t('Question {n} needs two choices or more, with commas between them.', { n }));
    return { ...out, choices };
  }
  if (q.kind === 'link') {
    if (!q.more.trim()) throw new Wrong(t('Say where the link of question {n} goes.', { n }));
    return { ...out, link: q.more.trim() };
  }
  return out;
}

/** A body for a new survey, or for `was`, which hasn't started yet. Labels and what comes after which answer stay. */
export function surveyBody(form: SurveyForm, was?: Survey): object {
  const name = nameIn(form.name);
  const questions = form.questions.filter((q) => q.text.trim() || q.more.trim() || q.kind !== 'open').map((q, i) => questionIn(q, was?.questions.find((x) => q.id && x.id === q.id), i + 1));
  if (!questions.length) throw new Wrong(t('A survey needs a question.'));
  const { url: _, urlMatchType: __, linkedFlagVariant, ...when } = was?.conditions ?? {};
  const url = form.url.trim();
  const sameFlag = form.flag === (was?.linked_flag_id ? String(was.linked_flag_id) : '');
  // A variant belongs to one flag, and goes when somebody chooses another.
  const conditions = { ...when, ...(linkedFlagVariant && sameFlag ? { linkedFlagVariant } : {}), ...(url ? { url, urlMatchType: form.fits } : {}) };
  return { name, type: was?.type || 'popover', questions, conditions: Object.keys(conditions).length ? conditions : null, linked_flag_id: form.flag ? Number(form.flag) : null };
}
