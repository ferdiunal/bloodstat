import type { Flag } from './api.ts';
import { show } from './format.ts';

type Group = NonNullable<Flag['filters']['groups']>[number];

const OPERATORS: Record<string, string> = {
  exact: 'is', is_not: "isn't", icontains: 'contains', not_icontains: "doesn't contain", regex: 'matches', not_regex: "doesn't match",
  gt: 'is more than', gte: 'is at least', lt: 'is less than', lte: 'is at most', is_set: 'is set', is_not_set: "isn't set",
  is_date_before: 'is before', is_date_after: 'is after', is_date_exact: 'is on',
};

/** What somebody has to be for a group of a flag, in words. */
export function conditionsOf(group: Group): string[] {
  return (group.properties ?? []).map((p) => {
    if (p.type === 'cohort') return `${p.operator === 'not_in' ? 'not ' : ''}in cohort ${show(p.value)}`;
    const how = OPERATORS[p.operator ?? 'exact'] ?? String(p.operator);
    const value = p.operator === 'is_set' || p.operator === 'is_not_set' ? '' : ` ${Array.isArray(p.value) ? p.value.join(' or ') : show(p.value)}`;
    return `${p.key} ${how}${value}`;
  });
}

/** Who gets a flag, in a few words. */
export function reachOf(flag: Flag): string {
  const groups = flag.filters.groups ?? [];
  if (!groups.length) return 'Nobody';
  if (groups.length > 1) return `${groups.length} groups of people`;
  const share = groups[0]!.rollout_percentage ?? 100;
  const some = (groups[0]!.properties ?? []).length > 0;
  return some ? `${share}% of some people` : share === 100 ? 'Everybody' : share === 0 ? 'Nobody' : `${share}% of people`;
}

/** A body that changes the part of one group and leaves everything else. */
export const withShare = (flag: Flag, group: number, share: number) => ({
  filters: { ...flag.filters, groups: (flag.filters.groups ?? []).map((g, i) => (i === group ? { ...g, rollout_percentage: share } : g)) },
});
