import { usePathname, useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Dialog } from 'panelui-native/components/dialog';
import { useToast } from 'panelui-native/components/toast';
import { useEffect, useState } from 'react';
import { t } from '@/lib/i18n.ts';
import { useBloodstat, useSession } from '@/lib/session.tsx';

/** Opens a tenant, or for null the main Bloodstat. `busy` is the one that is being opened. */
export function useOpen(): { busy: string | null | undefined; open: (id: string | null) => void } {
  const session = useSession();
  const { toast } = useToast();
  const [busy, setBusy] = useState<string | null | undefined>();
  const open = (id: string | null) => {
    if (busy !== undefined) return;
    setBusy(id);
    session.open(id)
      .catch((e: unknown) => toast.show({ variant: 'destructive', label: t("That didn't work"), description: e instanceof Error ? e.message : String(e) }))
      .finally(() => setBusy(undefined));
  };
  return { busy, open };
}

/** Goes to the page that somebody should see first. The admin gets the list of tenants, unless a link led somewhere else. */
export function First() {
  const { admin, start, next } = useBloodstat();
  const router = useRouter();
  const path = usePathname();
  useEffect(() => {
    const home = admin && start === 'login' ? '/tenants' : '/';
    const to = start === 'overview' ? '/' : start === 'list' ? '/tenants' : path === '/login' ? (next && next !== '/' ? next : home) : path === '/' ? home : path;
    // What was open belongs to another tenant.
    if ((start === 'overview' || start === 'list') && router.canDismiss()) router.dismissAll();
    if (to !== path) router.replace(to as never);
    // Only once. Afterwards people go where they like.
  }, []);
  return null;
}

/** Another tab has opened another tenant, and a browser can only have one open. What is on this page stays until somebody says. */
export function Moved() {
  const { moved, settle } = useSession();
  const { project, admin } = useBloodstat();
  const { toast } = useToast();
  const [busy, setBusy] = useState<'back' | 'on' | null>(null);
  const go = async (way: 'back' | 'on') => {
    setBusy(way);
    await settle(way === 'back').catch((e: unknown) => toast.show({ variant: 'destructive', label: t("That didn't work"), description: e instanceof Error ? e.message : String(e) }));
    setBusy(null);
  };
  const name = project.tenant_id ? project.name : t('Main Bloodstat');
  return (
    <Dialog open={moved}>
      <Dialog.Content dismissible={false}>
        <Dialog.Title>{t('Another tenant is open now')}</Dialog.Title>
        <Dialog.Description>{t('Somebody opened it in another tab of this browser. This page is still about {name}.', { name })}</Dialog.Description>
        <Dialog.Footer>
          <Button variant={admin ? 'outline' : 'primary'} loading={busy === 'on'} disabled={busy === 'back'} onPress={() => void go('on')}>{t('Go to the other one')}</Button>
          {admin ? <Button loading={busy === 'back'} disabled={busy === 'on'} onPress={() => void go('back')}>{t('Stay with this one')}</Button> : null}
        </Dialog.Footer>
      </Dialog.Content>
    </Dialog>
  );
}
