import { Badge } from 'panelui-native/components/badge';
import { Button } from 'panelui-native/components/button';
import { Spinner } from 'panelui-native/components/spinner';
import { Text } from 'panelui-native/primitives/text';
import { useMemo } from 'react';
import { View } from 'react-native';
import NotFound from './+not-found.tsx';
import { Row } from '@/components/lists.tsx';
import { Nothing, Page } from '@/components/page.tsx';
import { DataTable, type Col } from '@/components/table.tsx';
import { useOpen } from '@/components/tenant.tsx';
import type { Api, Page as Answers, Tenant } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { t } from '@/lib/i18n.ts';
import { useTable } from '@/lib/params.ts';
import { useBloodstat } from '@/lib/session.tsx';

function Tenants({ admin }: { admin: Api }) {
  const { project } = useBloodstat();
  const state = useTable();
  const { busy, open } = useOpen();
  const tenants = useAsk(['tenants'], (_, signal) => admin.send<Answers<Tenant>>('GET', '/v1/tenants', undefined, signal));
  const here = project.tenant_id ?? null;
  const cols = useMemo<Col<Tenant>[]>(() => {
    const mark = (x: Tenant) => (x.id === busy ? <Spinner size="sm" /> : x.id === here ? <Badge variant="secondary">{t('Open now')}</Badge> : null);
    return [
      { id: 'name', title: t('Name'), kind: 'text', first: 'has', main: true, value: (x) => x.name, cell: (x) => <View className="min-w-0 flex-row items-center gap-2"><Text size="sm" weight="medium" numberOfLines={1} className="shrink">{x.name}</Text>{mark(x)}</View> },
      { id: 'id', title: t('Tenant ID'), kind: 'text', first: 'has', value: (x) => x.id },
      { id: 'made', title: t('Made'), kind: 'date', width: 180, value: (x) => x.created_at },
    ];
  }, [busy, here]);
  return (
    <Page
      title={t('Tenants')} about={t('Open one to see its panel')}
      actions={here === null ? undefined : <Button size="sm" variant="outline" loading={busy === null} onPress={() => open(null)}>{t('Open the main Bloodstat')}</Button>}
    >
      <DataTable<Tenant>
        name="tenants" state={state} cols={cols} of={tenants} rows={tenants.data?.results} keyOf={(x) => x.id} onOpen={(x) => open(x.id)} search={t('Search tenants')}
        empty={<Nothing title={t('No tenants yet')}>{t('Your app makes them with a POST to /v1/tenants.')}</Nothing>}
        card={(x, last) => <Row title={x.name} about={x.id} last={last} onPress={() => open(x.id)} end={x.id === busy ? <Spinner size="sm" /> : x.id === here ? <Badge variant="secondary">{t('Open now')}</Badge> : null} />}
      />
    </Page>
  );
}

/** Only for somebody who signed in with TENANTS_KEY. */
export default function TenantsPage() {
  const { admin } = useBloodstat();
  return admin ? <Tenants admin={admin} /> : <NotFound />;
}
