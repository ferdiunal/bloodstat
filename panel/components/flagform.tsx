import { useRouter } from 'expo-router';
import { Input } from 'panelui-native/components/input';
import { Text } from 'panelui-native/primitives/text';
import { useState } from 'react';
import { View } from 'react-native';
import type { Flag } from '@/lib/api.ts';
import { flagBody, jsonIn, NEW_FLAG, readFlag, type FlagForm as Form } from '@/lib/forms.ts';
import { t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { Cell, CODE, FormEnd, JsonBox, Labelled, Rows, TraitRows, useKeep } from './form.tsx';
import { Page, Section, useWide } from './page.tsx';
import { Pick } from './picker.tsx';
import { useCohorts, withEverybody } from './things.ts';

/** Makes a flag, or changes one. */
export function FlagForm({ flag }: { flag?: Flag }) {
  const router = useRouter();
  const wide = useWide();
  const { busy, wrong, keep } = useKeep();
  const cohorts = useCohorts();
  const [form, setForm] = useState<Form | null>(() => (flag ? readFlag(flag) : NEW_FLAG));
  // What somebody had as JSON stays JSON, and then only its name is left of the form.
  const [json, setJson] = useState(() => JSON.stringify(flag?.filters ?? {}, null, 2));
  const [key, setKey] = useState(flag?.key ?? '');
  const [name, setName] = useState(flag?.name ?? '');
  const set = (part: Partial<Form>) => setForm((f) => f && { ...f, ...part });
  const save = () => keep(async (api) => {
    const body = form ? flagBody({ ...form, key, name }, flag) : { key: key.trim(), name: name.trim(), filters: withoutGone(flag!.filters, jsonIn(json)) };
    const kept = flag ? await api.patch<Flag>(`feature_flags/${flag.id}/`, body) : await api.post<Flag>('feature_flags/', { ...body, active: true });
    router.replace(pageOf('/flag', kept.id) as never);
  });
  return (
    <Page title={flag ? flag.key : t('New flag')} about={flag ? t('Change the flag') : t('Your app asks for a flag by its key, and you decide here who gets it.')} back={{ title: t('Flags'), href: '/feature-flags' }}>
      <View className="max-w-[900px] gap-4">
        <Section>
          <View className={wide ? 'flex-row gap-4' : 'gap-4'}>
            <View className={wide ? 'flex-1' : ''}><Input label={t('Key, the name in your code')} placeholder="new-checkout" value={key} onChangeText={setKey} {...CODE} /></View>
            <View className={wide ? 'flex-1' : ''}><Input label={t('What it does')} value={name} onChangeText={setName} /></View>
          </View>
        </Section>
        {form ? (
          <>
            <Section title={t('Who gets it')}>
              <View className={wide ? 'flex-row items-center gap-2' : 'gap-2'}>
                <Cell value={form.share} onChange={(share) => set({ share })} label={t('How many percent')} width={110} end="%" number />
                <Text size="sm">{t('of')}</Text>
                <Pick of={withEverybody(cohorts.map((c) => ({ id: String(c.id), label: c.name })))} value={form.cohort} onPick={(cohort) => set({ cohort })} label={t('Cohort')} className={wide ? 'w-72' : 'w-full'} search={cohorts.length > 8} />
              </View>
              <Labelled label={t('Only people for whom all of this is true')}>
                <TraitRows rows={form.traits} onChange={(traits) => set({ traits })} />
              </Labelled>
            </Section>
            <Section title={t('Variants')} about={t('Only if it is more than on or off. Together they make 100%.')}>
              <Rows rows={form.variants} onChange={(variants) => set({ variants })} fresh={{ key: '', share: '', payload: '' }} add={t('Add a variant')}>
                {(v, change) => (
                  <>
                    <Cell code value={v.key} onChange={(k) => change({ key: k })} label={t('Name in your code')} />
                    <Cell value={v.share} onChange={(share) => change({ share })} label={t('How many percent')} placeholder="50" width={110} end="%" number />
                    <Cell code value={v.payload} onChange={(payload) => change({ payload })} label={t('Value for the app, as JSON')} />
                  </>
                )}
              </Rows>
            </Section>
            {form.variants.length ? null : (
              <Section title={t('Value for the app')} about={t('Whoever has the flag gets this too, such as a text or a colour. Leave it empty if on and off are enough.')}>
                <Input accessibilityLabel={t('Value for the app, as JSON')} placeholder='{"colour": "red"}' value={form.payload} onChangeText={(payload) => set({ payload })} {...CODE} />
              </Section>
            )}
          </>
        ) : <Section title={t('Who gets it')}><JsonBox value={json} onChange={setJson} /></Section>}
        <FormEnd wrong={wrong} busy={busy} yes={flag ? t('Save') : t('Make it')} onYes={save} onCancel={() => (flag ? router.replace(pageOf('/flag', flag.id) as never) : router.dismissTo('/feature-flags' as never))} />
      </View>
    </Page>
  );
}

/** Bloodstat keeps the parts that somebody leaves out, so what was removed has to be said. */
export const withoutGone = (was: object, now: Record<string, unknown>): Record<string, unknown> => ({ ...Object.fromEntries(Object.keys(was).filter((k) => !(k in now)).map((k) => [k, null])), ...now });
