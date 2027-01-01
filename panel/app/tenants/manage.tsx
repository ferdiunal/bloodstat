import { useQueryClient } from '@tanstack/react-query';
import * as Clipboard from 'expo-clipboard';
import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Dialog } from 'panelui-native/components/dialog';
import { Input } from 'panelui-native/components/input';
import { Switch } from 'panelui-native/components/switch';
import { useToast } from 'panelui-native/components/toast';
import { Text } from 'panelui-native/primitives/text';
import { useState } from 'react';
import { Platform, View } from 'react-native';
import NotFound from '../+not-found.tsx';
import { useDo } from '@/components/do.tsx';
import { useEscape } from '@/components/escape.ts';
import { useClock } from '@/components/events.tsx';
import { Facts } from '@/components/lists.tsx';
import { Answer, Columns, Page, Section } from '@/components/page.tsx';
import { useOpen } from '@/components/tenant.tsx';
import type { Api, Tenant } from '@/lib/api.ts';
import { useAsk } from '@/lib/data.tsx';
import { t } from '@/lib/i18n.ts';
import { useParams } from '@/lib/params.ts';
import { useBloodstat, useSession } from '@/lib/session.tsx';
import { isName, loginLink } from '@/lib/tenants.ts';

const pathOf = (id: string): string => `/v1/tenants/${encodeURIComponent(id)}`;

function useCopy(): (text: string, done: string) => void {
  const { toast } = useToast();
  return (text, done) => void Clipboard.setStringAsync(text).then(() => toast.show({ variant: 'success', label: done }));
}

function About({ admin, tenant }: { admin: Api; tenant: Tenant }) {
  const { project } = useBloodstat();
  const { renamed } = useSession();
  const { busy, act } = useDo();
  const clock = useClock();
  const [name, setName] = useState(tenant.name);
  const fine = isName(name) && name.trim() !== tenant.name;
  const keep = async () => {
    if (!fine || busy) return;
    const next = name.trim();
    if (!(await act(() => admin.send('PATCH', pathOf(tenant.id), { name: next }), t('The name is changed')))) return;
    setName(next);
    if (project.tenant_id === tenant.id) renamed(next);
  };
  return (
    <Section title={t('Name')}>
      <Input value={name} onChangeText={setName} accessibilityLabel={t('Name')} maxLength={200} onSubmitEditing={() => void keep()} />
      <Button size="sm" className="self-start" loading={busy} disabled={!fine} onPress={() => void keep()}>{t('Save the name')}</Button>
      <Facts of={[[t('Tenant ID'), tenant.id], [t('Made'), clock(Date.parse(tenant.created_at))], [t('Changed'), clock(Date.parse(tenant.updated_at))]]} />
    </Section>
  );
}

function Access({ admin, tenant, address }: { admin: Api; tenant: Tenant; address: string }) {
  const { busy, act } = useDo();
  const copy = useCopy();
  // It is only asked for when somebody wants to see it.
  const [key, setKey] = useState<string | null>(null);
  const show = () => act(async () => setKey((await admin.send<{ key: string }>('GET', `${pathOf(tenant.id)}/key`)).key));
  return (
    <Section title={t('For its panel')} about={t('Whoever has this key sees and changes everything of this tenant, and nothing of another')}>
      {key === null ? <Button size="sm" variant="outline" className="self-start" loading={busy} onPress={() => void show()}>{t('Show the key')}</Button> : (
        <>
          <Facts of={[[t('Address'), `${address}/panel`], [t('Key'), key]]} />
          <View className="flex-row flex-wrap gap-2">
            <Button size="sm" variant="outline" onPress={() => copy(key, t('The key is copied'))}>{t('Copy the key')}</Button>
            <Button size="sm" variant="outline" onPress={() => copy(loginLink(address, key), t('The link is copied. The key is in it'))}>{t('Copy a login link')}</Button>
          </View>
        </>
      )}
    </Section>
  );
}

function Delete({ admin, tenant }: { admin: Api; tenant: Tenant }) {
  const { project } = useBloodstat();
  const session = useSession();
  const router = useRouter();
  const queries = useQueryClient();
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [erase, setErase] = useState(false);
  const [typed, setTyped] = useState('');
  const [busy, setBusy] = useState(false);
  const turn = (on: boolean) => { setOpen(on); setErase(false); setTyped(''); };
  useEscape(open, () => turn(false));
  const fine = !erase || typed.trim() === tenant.name;
  const go = async () => {
    if (!fine || busy) return;
    setBusy(true);
    try {
      await admin.send('DELETE', pathOf(tenant.id) + (erase ? '?erase=true' : ''));
      toast.show({ variant: 'success', label: t('{name} is deleted', { name: tenant.name }) });
      turn(false);
      // Whoever has it open needs another one.
      if (project.tenant_id === tenant.id) return await session.open(null, 'list');
      router.dismissTo('/tenants' as never);
      await queries.invalidateQueries();
    } catch (e) {
      toast.show({ variant: 'destructive', label: t("That didn't work"), description: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };
  return (
    <Section title={t('Delete the tenant')} about={t('Its token and key stop working at once')}>
      <Button size="sm" variant="outline" className="self-start" onPress={() => turn(true)}>{t('Delete the tenant')}</Button>
      <Dialog open={open} onOpenChange={turn}>
        <Dialog.Content closeLabel={t('Close')}>
          <Dialog.Title>{t('Delete {name}?', { name: tenant.name })}</Dialog.Title>
          <Dialog.Description>{erase ? t('Its site and its panel stop working at once. The data is erased, and nobody can bring it back.') : t('Its site and its panel stop working at once. The data is put away on the server.')}</Dialog.Description>
          <View className="gap-4">
            <View className="flex-row items-center justify-between gap-3">
              <Text weight="medium">{t('Erase the data too')}</Text>
              <Switch value={erase} onValueChange={setErase} accessibilityLabel={t('Erase the data too')} />
            </View>
            {erase ? <Input label={t('Type {name} to go on', { name: tenant.name })} value={typed} onChangeText={setTyped} autoCapitalize="none" autoCorrect={false} /> : null}
          </View>
          <Dialog.Footer>
            <Button variant="outline" onPress={() => turn(false)}>{t('Cancel')}</Button>
            <Button variant="destructive" loading={busy} disabled={!fine} onPress={() => void go()}>{erase ? t('Erase it for good') : t('Delete it')}</Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog>
    </Section>
  );
}

function Manage({ admin, id }: { admin: Api; id: string }) {
  const copy = useCopy();
  const { busy, open } = useOpen();
  const tenant = useAsk(['tenants', id], (_, signal) => admin.send<Tenant>('GET', pathOf(id), undefined, signal), { keep: false });
  const address = admin.base || (Platform.OS === 'web' ? window.location.origin : '');
  return (
    <Page
      title={tenant.data?.name ?? t('Manage')} back={{ title: t('Tenants'), href: '/tenants' }}
      actions={tenant.data ? <Button size="sm" loading={busy !== undefined} onPress={() => open(id)}>{t('Open its panel')}</Button> : undefined}
    >
      <Answer of={tenant} height={300}>
        {(x) => (
          <Columns key={x.id} min={400}>
            <About admin={admin} tenant={x} />
            <Section title={t('For its site')} about={t('This token can only send events, so everybody may see it')}>
              <Facts of={[[t('Address'), address], [t('Token'), x.api_token]]} />
              <Button size="sm" variant="outline" className="self-start" onPress={() => copy(x.api_token, t('The token is copied'))}>{t('Copy the token')}</Button>
            </Section>
            <Access admin={admin} tenant={x} address={address} />
            <Delete admin={admin} tenant={x} />
          </Columns>
        )}
      </Answer>
    </Page>
  );
}

/** Only for somebody who signed in with TENANTS_KEY. */
export default function ManagePage() {
  const { admin } = useBloodstat();
  const id = useParams().one('id');
  return admin && id ? <Manage admin={admin} id={id} /> : <NotFound />;
}
