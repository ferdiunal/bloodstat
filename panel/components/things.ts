import { useMemo } from 'react';
import type { Cohort, Flag, Page as Answers } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { t } from '@/lib/i18n.ts';
import type { Choice } from './picker.tsx';

const NONE: never[] = [];

export const useFlags = (): Flag[] => useAsk(['flags'], (api, signal) => api.get<Answers<Flag>>('feature_flags/', { limit: 1000 }, signal)).data?.results ?? NONE;
export const useCohorts = (): Cohort[] => useAsk(['cohorts'], (api, signal) => api.get<Answers<Cohort>>('cohorts/', { limit: 1000 }, signal)).data?.results ?? NONE;

/** What a cohort is called, for conditions that only have its number. */
export function useCohortName(): (id: string) => string {
  const cohorts = useCohorts();
  return useMemo(() => {
    const names = new Map(cohorts.map((c) => [String(c.id), c.name]));
    return (id) => names.get(id) ?? id;
  }, [cohorts]);
}

/** Everybody, or some of them. */
export const withEverybody = (of: Choice[]): Choice[] => [{ id: '', label: t('Everybody') }, ...of];
