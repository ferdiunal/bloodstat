import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Input } from 'panelui-native/components/input';
import { Text } from 'panelui-native/primitives/text';
import { useState } from 'react';
import { View } from 'react-native';
import type { Survey } from '@/lib/api.ts';
import { FITS, hasChoices, KINDS, NEW_QUESTION, NEW_SURVEY, readSurvey, surveyBody, type SurveyForm as Form } from '@/lib/forms.ts';
import { m, said, t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { DeleteSurvey } from './deletesurvey.tsx';
import { Cell, CODE, FormEnd, Rows, useKeep } from './form.tsx';
import { Page, Section, useWide } from './page.tsx';
import { Pick } from './picker.tsx';
import { useFlags, withEverybody } from './things.ts';

/** A rating with another scale, which only a program can make. */
const OTHER = { id: 'rating', label: m('A rating') };

/** Makes a survey, or changes one that hasn't started yet. */
export function SurveyForm({ survey }: { survey?: Survey }) {
  const router = useRouter();
  const wide = useWide();
  const flags = useFlags();
  const { busy, wrong, keep } = useKeep();
  const [form, setForm] = useState<Form>(() => (survey ? readSurvey(survey) : NEW_SURVEY));
  const set = (part: Partial<Form>) => setForm((f) => ({ ...f, ...part }));
  const save = (start: boolean) => keep(async (api) => {
    const body = surveyBody(form, survey);
    const kept = survey ? await api.patch<Survey>(`surveys/${survey.id}/`, body) : await api.post<Survey>('surveys/', body);
    // If only the start goes wrong, the survey is there, and its page shows it.
    if (start) await api.post(`surveys/${kept.id}/launch/`);
    router.replace(pageOf('/survey', kept.id) as never);
  });
  const kinds = said(form.questions.some((q) => q.kind === 'rating') ? [...KINDS, OTHER] : KINDS);
  return (
    <Page
      title={survey ? survey.name : t('New survey')} about={survey ? t('Not started') : t('A survey is a few questions in a corner of your site.')} back={{ title: t('Surveys'), href: '/surveys' }}
      actions={survey ? <DeleteSurvey survey={survey} /> : undefined}
    >
      <View className="max-w-[900px] gap-4">
        <Section>
          <Input label={t('Name')} placeholder={t('After the first order')} value={form.name} onChangeText={(name) => set({ name })} description={t('Only for you. Nobody on your site sees it.')} />
        </Section>
        <Section title={t('Questions')} about={t('They come one after another.')}>
          <Rows rows={form.questions} onChange={(questions) => set({ questions })} fresh={NEW_QUESTION} add={t('Add a question')} least={1} most={20}>
            {(q, change) => (
              <View className="min-w-0 flex-1 gap-2">
                <View className={wide ? 'flex-row items-center gap-2' : 'gap-2'}>
                  <Cell value={q.text} onChange={(text) => change({ text })} label={t('Question')} placeholder={t('What is missing here?')} />
                  <Pick of={kinds} value={q.kind} onPick={(kind) => change({ kind })} label={t('Kind of answer')} className={wide ? 'w-60' : 'w-full'} />
                </View>
                {hasChoices(q.kind) ? <Input value={q.more} onChangeText={(more) => change({ more })} accessibilityLabel={t('Choices')} placeholder={t('Choices with commas between them: yes, no, maybe')} /> : null}
                {q.kind === 'link' ? <Input value={q.more} onChangeText={(more) => change({ more })} accessibilityLabel={t('Link')} placeholder="https://…" {...CODE} /> : null}
              </View>
            )}
          </Rows>
        </Section>
        <Section title={t('Who sees it')}>
          <View className={wide ? 'flex-row items-center gap-2' : 'gap-2'}>
            <Text size="sm" className={wide ? 'w-28' : ''}>{t('On pages')}</Text>
            <Pick of={said(FITS)} value={form.fits} onPick={(fits) => set({ fits })} label={t('How the address is compared')} className={wide ? 'w-72' : 'w-full'} />
            <Cell code value={form.url} onChange={(url) => set({ url })} label={t('Address')} placeholder={t('Nothing for all pages')} />
          </View>
          <View className={wide ? 'flex-row items-center gap-2' : 'gap-2'}>
            <Text size="sm" className={wide ? 'w-28' : ''}>{t('For')}</Text>
            <Pick of={withEverybody(flags.map((f) => ({ id: String(f.id), label: t('People with the flag {flag}', { flag: f.key }) })))} value={form.flag} onPick={(flag) => set({ flag })} label={t('Who sees it')} className={wide ? 'min-w-0 flex-1' : 'w-full'} search={flags.length > 8} />
          </View>
        </Section>
        <FormEnd
          wrong={wrong} busy={busy} yes={survey ? t('Save') : t('Make it')} onYes={() => save(false)} onCancel={() => router.dismissTo('/surveys' as never)}
          more={<Button variant="outline" disabled={busy} onPress={() => save(true)}>{survey ? t('Save and start') : t('Make it and start')}</Button>}
        />
      </View>
    </Page>
  );
}
