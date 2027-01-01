import { useMemo } from 'react';
import type { Page as Answers, Person, PropertyName } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { keyName } from '@/lib/format.ts';
import { t } from '@/lib/i18n.ts';
import type { Field } from '@/lib/table.ts';
import { eventFields, GROUPS, personFields } from '@/lib/where.ts';

const NONE: never[] = [];

/** The people who were here last. Their properties say what there is to filter by. */
const useSomePeople = () => useAsk(['some people'], (api, signal) => api.get<Answers<Person>>('persons/', { limit: 200 }, signal)).data?.results ?? NONE;

/** Everything that events can be filtered by. `askable`: only what Bloodstat's own questions can filter by too. */
export function useEventFields(askable = false): Field[] {
  const names = useAsk(['properties'], (api, signal) => api.get<Answers<PropertyName>>('property_definitions/', { limit: 1000 }, signal)).data?.results ?? NONE;
  const people = useSomePeople();
  return useMemo(
    () => eventFields(names, people, keyName, { usual: t(GROUPS.usual), event: t(GROUPS.event), person: t(GROUPS.person) }, askable ? ['event', 'timestamp', 'distinct_id'] : []),
    [names, people, askable]);
}

/** The properties that people have. */
export function usePersonFields(): Field[] {
  const people = useSomePeople();
  return useMemo(() => personFields(people, keyName, t(GROUPS.person)), [people]);
}
