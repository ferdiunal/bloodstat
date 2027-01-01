import { Nothing, Page } from '@/components/page.tsx';
import { PeopleTable } from '@/components/peopletable.tsx';
import { t } from '@/lib/i18n.ts';

export default function People() {
  return (
    <Page title={t('People')} about={t('Everybody who visited, the latest first')}>
      <PeopleTable name="people" empty={<Nothing title={t('Nobody yet')} />} />
    </Page>
  );
}
