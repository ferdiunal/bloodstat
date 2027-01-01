import { useRouter } from 'expo-router';
import { Input } from 'panelui-native/components/input';
import { useState } from 'react';
import { View } from 'react-native';
import type { Experiment } from '@/lib/api.ts';
import { experimentBody, GOALS, NEW_EXPERIMENT, type ExperimentForm as Form } from '@/lib/forms.ts';
import { said, t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { Cell, CODE, EventChoice, FormEnd, Rows, useKeep } from './form.tsx';
import { Page, Section, useWide } from './page.tsx';
import { Pick } from './picker.tsx';

/** Makes an experiment. What it compares can't change later, or its results would mean nothing. */
export function ExperimentForm() {
  const router = useRouter();
  const wide = useWide();
  const { busy, wrong, keep } = useKeep();
  const [form, setForm] = useState<Form>(NEW_EXPERIMENT);
  const set = (part: Partial<Form>) => setForm((f) => ({ ...f, ...part }));
  const save = () => keep(async (api) => {
    const made = await api.post<Experiment>('experiments/', experimentBody(form));
    router.replace(pageOf('/experiment', made.id) as never);
  });
  return (
    <Page title={t('New experiment')} about={t('Half of the people see the new way, and you see what they do more often.')} back={{ title: t('Experiments'), href: '/experiments' }}>
      <View className="max-w-[900px] gap-4">
        <Section>
          <View className={wide ? 'flex-row gap-4' : 'gap-4'}>
            <View className={wide ? 'flex-1' : ''}><Input label={t('Name')} placeholder={t('A green button to buy')} value={form.name} onChangeText={(name) => set({ name })} /></View>
            <View className={wide ? 'flex-1' : ''}><Input label={t('Flag, the name in your code')} placeholder="green-button" value={form.key} onChangeText={(key) => set({ key })} description={t('It makes this flag, or takes the one that has this name.')} {...CODE} /></View>
          </View>
        </Section>
        <Section title={t('Variants')} about={t('The one called control, or else the first, is how it is now. The others are compared with it.')}>
          <Rows rows={form.variants} onChange={(variants) => set({ variants })} fresh={{ key: '', share: '' }} add={t('Add a variant')} least={2}>
            {(v, change) => (
              <>
                <Cell code value={v.key} onChange={(key) => change({ key })} label={t('Name in your code')} />
                <Cell value={v.share} onChange={(share) => change({ share })} label={t('How many percent')} placeholder="50" width={110} end="%" number />
              </>
            )}
          </Rows>
        </Section>
        <Section title={t('What people should do more')}>
          <Rows rows={form.goals} onChange={(goals) => set({ goals })} fresh={{ event: '', how: 'did', of: '' }} add={t('Add a goal')} least={1} most={10}>
            {(g, change) => (
              <>
                <EventChoice pages value={g.event} onPick={(event) => change({ event })} />
                <Pick of={said(GOALS)} value={g.how} onPick={(how) => change({ how })} label={t('How it counts')} className={wide ? 'w-56' : 'w-full'} />
                {g.how === 'sum' ? <Cell code value={g.of} onChange={(of) => change({ of })} label={t('Property with a number')} placeholder="price" width={180} /> : null}
              </>
            )}
          </Rows>
        </Section>
        <FormEnd wrong={wrong} busy={busy} yes={t('Make it')} onYes={save} onCancel={() => router.dismissTo('/experiments' as never)} />
      </View>
    </Page>
  );
}
