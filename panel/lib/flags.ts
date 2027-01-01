import type { Flag } from './api.ts';
import { percent, show } from './format.ts';
import { m, t } from './i18n.ts';

type Group = NonNullable<Flag['filters']['groups']>[number];

const OPERATORS: Record<string, string> = {
  exact: m('is'), is_not: m("isn't"), icontains: m('contains'), not_icontains: m("doesn't contain"), regex: m('matches'), not_regex: m("doesn't match"),
  gt: m('is more than'), gte: m('is at least'), lt: m('is less than'), lte: m('is at most'), is_set: m('is set'), is_not_set: m("isn't set"),
  is_date_before: m('is before'), is_date_after: m('is after'), is_date_exact: m('is on'),
};

/** What somebody has to be for a group of a flag, in words. */
export function conditionsOf(group: Group): string[] {
  return (group.properties ?? []).map((p) => {
    if (p.type === 'cohort') return p.operator === 'not_in' ? t('not in cohort {id}', { id: show(p.value) }) : t('in cohort {id}', { id: show(p.value) });
    const how = p.operator === undefined || p.operator in OPERATORS ? t(OPERATORS[p.operator ?? 'exact']!) : String(p.operator);
    if (p.operator === 'is_set' || p.operator === 'is_not_set') return `${p.key} ${how}`;
    return t('{field} {how} {value}', { field: p.key, how, value: Array.isArray(p.value) ? p.value.join(` ${t('or')} `) : show(p.value) });
  });
}

/** Which part of the people gets a flag from its first group. */
export const shareOf = (flag: Flag): number => (flag.filters.groups?.length ? flag.filters.groups[0]!.rollout_percentage ?? 100 : 0);

/** Who gets a flag, in a few words. */
export function reachOf(flag: Flag): string {
  const groups = flag.filters.groups ?? [];
  if (!groups.length) return t('Nobody');
  if (groups.length > 1) return t('{n} groups of people', { n: groups.length });
  const share = shareOf(flag);
  const some = (groups[0]!.properties ?? []).length > 0;
  if (some && share === 100) return t('Some people');
  return some ? t('{share} of some people', { share: percent(share / 100) }) : share === 100 ? t('Everybody') : share === 0 ? t('Nobody') : t('{share} of people', { share: percent(share / 100) });
}

/** A body that changes the part of one group and leaves everything else. */
export const withShare = (flag: Flag, group: number, share: number) => ({
  filters: { ...flag.filters, groups: (flag.filters.groups ?? []).map((g, i) => (i === group ? { ...g, rollout_percentage: share } : g)) },
});
