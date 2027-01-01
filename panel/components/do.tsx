import { useQueryClient } from '@tanstack/react-query';
import { Button, type ButtonProps } from 'panelui-native/components/button';
import { Dialog } from 'panelui-native/components/dialog';
import { useToast } from 'panelui-native/components/toast';
import { useCallback, useState, type ReactNode } from 'react';
import type { Api } from '@/lib/api.ts';
import { t } from '@/lib/i18n.ts';
import { useBloodstat } from '@/lib/session.tsx';
import { useEscape } from './escape.ts';

type Act = (what: (api: Api) => Promise<unknown>, done?: string, gone?: string | number) => Promise<boolean>;

/** Changes something in Bloodstat, and asks again for everything that it may have changed. Says so if it didn't work.
 *  `gone` is the id of something that it deletes, which nobody should ask for again. */
export function useDo(): { busy: boolean; act: Act } {
  const { api } = useBloodstat();
  const queries = useQueryClient();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const act = useCallback<Act>(async (what, done, gone) => {
    setBusy(true);
    try {
      await what(api);
      // The first two are the address and the tenant, which has an id too.
      const old = (q: { queryKey: readonly unknown[] }) => gone !== undefined && q.queryKey.slice(2).some((k) => String(k) === String(gone));
      void queries.invalidateQueries({ predicate: old, refetchType: 'none' });
      await queries.invalidateQueries({ predicate: (q) => !old(q) });
      if (done) toast.show({ variant: 'success', label: done });
      return true;
    } catch (e) {
      toast.show({ variant: 'destructive', label: t("That didn't work"), description: e instanceof Error ? e.message : String(e) });
      return false;
    } finally {
      setBusy(false);
    }
  }, [api, queries, toast]);
  return { busy, act };
}

interface SureProps { title: string; children: ReactNode; yes: string; onYes: () => Promise<boolean>; button: string; variant?: ButtonProps['variant']; harmless?: boolean }

/** A button that asks first. */
export function Sure({ title, children, yes, onYes, button, variant = 'outline', harmless }: SureProps) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  useEscape(open, () => setOpen(false));
  const go = async () => {
    setBusy(true);
    if (await onYes()) setOpen(false);
    setBusy(false);
  };
  return (
    <>
      <Button size="sm" variant={variant} onPress={() => setOpen(true)}>{button}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <Dialog.Content closeLabel={t('Close')}>
          <Dialog.Title>{title}</Dialog.Title>
          <Dialog.Description>{children}</Dialog.Description>
          <Dialog.Footer>
            <Button variant="outline" onPress={() => setOpen(false)}>{t('Cancel')}</Button>
            <Button variant={harmless ? 'primary' : 'destructive'} loading={busy} onPress={() => void go()}>{yes}</Button>
          </Dialog.Footer>
        </Dialog.Content>
      </Dialog>
    </>
  );
}
