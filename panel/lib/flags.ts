import type { Flag, Group } from './api.ts';
import { percent } from './format.ts';
import { sayCondition } from './forms.ts';
import { t } from './i18n.ts';

/** What somebody has to be for a group of a flag, in words. `nameOf` knows what a cohort is called. */
export const conditionsOf = (group: Group, nameOf?: (cohort: string) => string): string[] => (group.properties ?? []).map((c) => sayCondition(c, nameOf));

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
