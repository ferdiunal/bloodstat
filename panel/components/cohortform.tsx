import { useRouter } from 'expo-router';
import { Input } from 'panelui-native/components/input';
import { Text } from 'panelui-native/primitives/text';
import { useState } from 'react';
import { View } from 'react-native';
import type { Cohort } from '@/lib/api.ts';
import { cohortBody, jsonIn, readCohort, Wrong, type CohortForm as Form } from '@/lib/forms.ts';
import { t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { Cell, EventChoice, FormEnd, JsonBox, Rows, TraitRows, useKeep } from './form.tsx';
import { Page, Section, useWide } from './page.tsx';
import { Pick } from './picker.tsx';
import { Segments } from './segments.tsx';

const DEED = { did: true, event: '', times: '1', days: '30' };
const NEW: Form = { name: '', every: true, deeds: [DEED], traits: [] };

/** Makes a cohort, or changes one. */
export function CohortForm({ cohort }: { cohort?: Cohort }) {
  const router = useRouter();
  const wide = useWide();
  const { busy, wrong, keep } = useKeep();
  const fixed = !!cohort?.is_static;
  const [name, setName] = useState(cohort?.name ?? '');
  const [form, setForm] = useState<Form | null>(() => (cohort ? readCohort(cohort) : NEW));
  const [json, setJson] = useState(() => JSON.stringify(cohort?.query ?? cohort?.filters ?? {}, null, 2));
  const set = (part: Partial<Form>) => setForm((f) => f && { ...f, ...part });
  const bodyOf = (): object => {
    if (form && !fixed) return cohortBody({ ...form, name });
    if (!name.trim()) throw new Wrong(t('Give it a name.'));
    if (fixed) return { name: name.trim() };
    const given = jsonIn(json);
    return { name: name.trim(), ...('kind' in given ? { query: given } : { filters: given }) };
  };
  const save = () => keep(async (api) => {
    const body = bodyOf();
    const kept = cohort ? await api.patch<Cohort>(`cohorts/${cohort.id}/`, body) : await api.post<Cohort>('cohorts/', body);
    router.replace(pageOf('/cohort', kept.id) as never);
  });
  return (
    <Page title={cohort ? cohort.name : t('New cohort')} about={cohort ? t('Change the cohort') : t('Groups of people who have something in common')} back={{ title: t('Cohorts'), href: '/cohorts' }}>
      <View className="max-w-[900px] gap-4">
        <Section>
          <Input label={t('Name')} placeholder={t('People who bought something')} value={name} onChangeText={setName} />
        </Section>
        {fixed ? <Section title={t('Who is in it')}><Text size="sm" muted>{t('This is a fixed list of people, so only its name can change.')}</Text></Section> : form ? (
          <>
            <Section title={t('Who is in it')} about={t('People for whom this is true')}>
              <Segments of={[{ id: 'AND', label: t('All of this') }, { id: 'OR', label: t('Any of this') }]} value={form.every ? 'AND' : 'OR'} onPick={(v) => set({ every: v === 'AND' })} label={t('How it goes together')} width={280} />
            </Section>
            <Section title={t('What they did')}>
              <Rows rows={form.deeds} onChange={(deeds) => set({ deeds })} fresh={DEED} add={t('Add something they did')}>
                {(d, change) => (
                  <>
                    <Pick of={[{ id: 'yes', label: t('Did') }, { id: 'no', label: t("Didn't do") }]} value={d.did ? 'yes' : 'no'} onPick={(v) => change({ did: v === 'yes' })} label={t('Did they?')} className={wide ? 'w-32' : 'w-full'} />
                    <EventChoice value={d.event} onPick={(event) => change({ event })} />
                    <Cell value={d.times} onChange={(times) => change({ times })} label={t('How many times')} width={190} end={t('times or more')} number />
                    <Cell value={d.days} onChange={(days) => change({ days })} label={t('In how many days')} width={130} end={t('days')} number />
                  </>
                )}
              </Rows>
            </Section>
            <Section title={t('Who they are')}><TraitRows rows={form.traits} onChange={(traits) => set({ traits })} /></Section>
          </>
        ) : <Section title={t('Who is in it')}><JsonBox value={json} onChange={setJson} /></Section>}
        <FormEnd wrong={wrong} busy={busy} yes={cohort ? t('Save') : t('Make it')} onYes={save} onCancel={() => (cohort ? router.replace(pageOf('/cohort', cohort.id) as never) : router.dismissTo('/cohorts' as never))} />
      </View>
    </Page>
  );
}
