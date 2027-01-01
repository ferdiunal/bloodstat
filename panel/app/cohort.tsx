import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { CodeBlock } from 'panelui-native/components/code-block';
import { View } from 'react-native';
import { CohortForm } from '@/components/cohortform.tsx';
import { Sure, useDo } from '@/components/do.tsx';
import { Answer, Beside, Gone, isGone, Nothing, Page, Section } from '@/components/page.tsx';
import { PeopleTable } from '@/components/peopletable.tsx';
import { useCohortName } from '@/components/things.ts';
import { Text } from 'panelui-native/primitives/text';
import type { Cohort } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { counted } from '@/lib/format.ts';
import { sayCohort } from '@/lib/forms.ts';
import { m, t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { useParams } from '@/lib/params.ts';
import { quote } from '@/lib/sql.ts';

function Show({ id, edit }: { id: string; edit: boolean }) {
  const router = useRouter();
  const { act } = useDo();
  const nameOf = useCohortName();
  const answer = useAsk(['cohort', id], (api, signal) => api.get<Cohort>(`cohorts/${encodeURIComponent(id)}/`, undefined, signal), { keep: false });
  const back = { title: t('Cohorts'), href: '/cohorts' };
  if (isGone(answer.error)) return <Gone title={t("This cohort isn't here")} back={back} />;
  const c = answer.data;
  if (edit && c) return <CohortForm key={c.id} cohort={c} />;
  return (
    <Page
      title={c?.name ?? t('Cohort')} about={c ? [c.count === null ? '' : counted(c.count, m('{n} person'), m('{n} people')), c.description].filter(Boolean).join('. ') || ' ' : ' '} back={back}
      actions={c ? (
        <View className="flex-row flex-wrap gap-2">
          <Button size="sm" variant="outline" onPress={() => router.push(pageOf('/cohort', c.id, { edit: '1' }) as never)}>{t('Edit')}</Button>
          <Sure
            button={t('Delete')} title={t('Delete {name}?', { name: c.name })} yes={t('Delete it')}
            onYes={async () => { const ok = await act((api) => api.remove(`cohorts/${c.id}/`), t('{name} is deleted', { name: c.name }), c.id); if (ok) router.dismissTo('/cohorts' as never); return ok; }}
          >{t('The people stay. Only this group of them goes.')}</Sure>
        </View>
      ) : null}
    >
      <Answer of={answer} height={400}>
        {(x) => (
          <Beside width={340} side={(
            <>
              <Section title={t('Who is in it')}><Text size="sm">{sayCohort(x, nameOf)}</Text></Section>
              <Section title={t('In SQL')}><CodeBlock language="sql" code={`person_id IN COHORT ${quote(x.name)}`} /></Section>
            </>
          )}>
            <PeopleTable name="cohort" only={`id IN COHORT ${Math.trunc(x.id) || 0}`} empty={<Nothing title={t('Nobody fits')} />} />
          </Beside>
        )}
      </Answer>
    </Page>
  );
}

export default function CohortPage() {
  const { one } = useParams();
  const id = one('id');
  return id ? <Show key={id} id={id} edit={one('edit') === '1'} /> : <CohortForm />;
}
