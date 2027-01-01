import { useRouter } from 'expo-router';
import { Badge } from 'panelui-native/components/badge';
import { Button } from 'panelui-native/components/button';
import { Dialog } from 'panelui-native/components/dialog';
import { Input } from 'panelui-native/components/input';
import { Spinner } from 'panelui-native/components/spinner';
import { Text } from 'panelui-native/primitives/text';
import { useMemo, useState } from 'react';
import { View } from 'react-native';
import NotFound from '../+not-found.tsx';
import { useDo } from '@/components/do.tsx';
import { useEscape } from '@/components/escape.ts';
import { Row } from '@/components/lists.tsx';
import { Actions, Nothing, Page } from '@/components/page.tsx';
import { DataTable, type Col } from '@/components/table.tsx';
import { useOpen } from '@/components/tenant.tsx';
import type { Api, Page as Answers, Tenant } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { t } from '@/lib/i18n.ts';
import { pageOf } from '@/lib/pages.ts';
import { useTable } from '@/lib/params.ts';
import { useBloodstat } from '@/lib/session.tsx';
import { isName, newId, wrongId } from '@/lib/tenants.ts';

function NewTenant({ admin, known, onMade }: { admin: Api; known: readonly string[]; onMade: (id: string) => void }) {
  const { busy, act } = useDo();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  const [id, setId] = useState('');
  useEscape(open, () => setOpen(false));
  const wrong = wrongId(id.trim(), known);
  const fine = isName(name) && !wrong;
  const make = async () => {
    if (!fine || busy) return;
    const body = { id: id.trim() || newId(), name: name.trim() };
    // Only a new one, and never one that somebody else made in the meantime.
    if (!(await act(() => admin.send('POST', '/v1/tenants', body, undefined, { 'If-None-Match': '*' }), t('{name} is there', { name: body.name })))) return;
    setOpen(false); setName(''); setId('');
    onMade(body.id);
  };
  return (
    <>
      <Button size="sm" onPress={() => setOpen(true)}>{t('New tenant')}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <Dialog.Content closeLabel={t('Close')}>
          <Dialog.Title>{t('New tenant')}</Dialog.Title>
          <View className="gap-4">
            <Input label={t('Name')} value={name} onChangeText={setName} maxLength={200} onSubmitEditing={() => void make()} />
            <Input
              label={t('Tenant ID')} value={id} onChangeText={setId} autoCapitalize="none" autoCorrect={false} onSubmitEditing={() => void make()}
              description={t('The one from your app, if it has one for this tenant. Leave it empty to get a new one.')} errorMessage={wrong ?? undefined}
            />
          </View>
          <Dialog.Footer>
            <Button variant="outline" onPress={() => setOpen(false)}>{t('Cancel')}</Button>
            <Button loading={busy} disabled={!fine} onPress={() => void make()}>{t('Make it')}</Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog>
    </>
  );
}

function Tenants({ admin }: { admin: Api }) {
  const { project } = useBloodstat();
  const state = useTable();
  const router = useRouter();
  const { busy, open } = useOpen();
  const tenants = useAsk(['tenants'], (_, signal) => admin.send<Answers<Tenant>>('GET', '/v1/tenants', undefined, signal));
  const here = project.tenant_id ?? null;
  const manage = (id: string) => router.push(pageOf('/tenants/manage', id) as never);
  const cols = useMemo<Col<Tenant>[]>(() => {
    const mark = (x: Tenant) => (x.id === busy ? <Spinner size="sm" /> : x.id === here ? <Badge variant="secondary">{t('Open now')}</Badge> : null);
    return [
      { id: 'name', title: t('Name'), kind: 'text', first: 'has', main: true, value: (x) => x.name, cell: (x) => <View className="min-w-0 flex-row items-center gap-2"><Text size="sm" weight="medium" numberOfLines={1} className="shrink">{x.name}</Text>{mark(x)}</View> },
      { id: 'id', title: t('Tenant ID'), kind: 'text', first: 'has', value: (x) => x.id },
      { id: 'made', title: t('Made'), kind: 'date', width: 160, value: (x) => x.created_at },
      {
        id: 'do', title: t('Actions'), kind: 'text', plain: true, control: true, right: true, width: 230,
        cell: (x) => <View className="flex-row gap-1"><Button size="sm" variant="ghost" onPress={() => open(x.id)}>{t('Open its panel')}</Button><Button size="sm" variant="outline" onPress={() => manage(x.id)}>{t('Manage')}</Button></View>,
      },
    ];
  }, [busy, here]);
  return (
    <Page
      title={t('Tenants')} about={t('Open one to see its panel, or manage it')}
      actions={
        <Actions>
          {here === null ? null : <Button size="sm" variant="outline" loading={busy === null} onPress={() => open(null)}>{t('Open the main Bloodstat')}</Button>}
          <NewTenant admin={admin} known={(tenants.data?.results ?? []).map((x) => x.id)} onMade={manage} />
        </Actions>
      }
    >
      <DataTable<Tenant>
        name="tenants" state={state} cols={cols} of={tenants} rows={tenants.data?.results} keyOf={(x) => x.id} onOpen={(x) => open(x.id)} search={t('Search tenants')}
        empty={<Nothing title={t('No tenants yet')}>{t('Make one here, or let your app do it with a POST to /v1/tenants.')}</Nothing>}
        card={(x, last) => <Row title={x.name} about={x.id} last={last} onPress={() => open(x.id)} control={<Button size="sm" variant="outline" onPress={() => manage(x.id)}>{t('Manage')}</Button>} end={x.id === busy ? <Spinner size="sm" /> : x.id === here ? <Badge variant="secondary">{t('Open now')}</Badge> : null} />}
      />
    </Page>
  );
}

/** Only for somebody who signed in with TENANTS_KEY. */
export default function TenantsPage() {
  const { admin } = useBloodstat();
  return admin ? <Tenants admin={admin} /> : <NotFound />;
}
