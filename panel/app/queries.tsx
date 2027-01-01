import { Actions, Page } from '@/components/page.tsx';
import { useQueryScope, useSince } from '@/components/queryscope.tsx';
import { JobsTab, QueriesTab, RequestsTab } from '@/components/querytabs.tsx';
import { Segments } from '@/components/segments.tsx';
import { m, t } from '@/lib/i18n.ts';
import { useParams } from '@/lib/params.ts';
import type { Side } from '@/lib/queries.ts';

const TABS: { id: Side; label: string }[] = [{ id: 'queries', label: m('Queries') }, { id: 'requests', label: m('Requests') }, { id: 'jobs', label: m('Background jobs') }];

/** What a server asked its database, in which request or job, and where in the code that stands. */
export default function Queries() {
  const { one, set } = useParams();
  const { since, span, tabs } = useSince();
  const { rules, any, only, button, box } = useQueryScope();
  const tab = TABS.find((x) => x.id === one('tab'))?.id ?? 'queries';
  const props = { span, since, rules, any, only };
  return (
    <Page title={t('Queries')} about={t('What your server asks its database, how long that takes, and where it stands in the code')} actions={<Actions>{button}{tabs}</Actions>}>
      <Segments
        of={TABS.map((x) => ({ id: x.id, label: t(x.label) }))} value={tab} label={t('Which list')} width={460}
        // The order and the page are those of another list.
        onPick={(id) => set({ tab: id === 'queries' ? undefined : id, sort: undefined, page: undefined, q: undefined })}
      />
      {box}
      {tab === 'requests' ? <RequestsTab {...props} /> : tab === 'jobs' ? <JobsTab {...props} /> : <QueriesTab {...props} />}
    </Page>
  );
}
