import { useQueryClient } from '@tanstack/react-query';
import { Button, type ButtonProps } from 'panelui-native/components/button';
import { Dialog } from 'panelui-native/components/dialog';
import { useToast } from 'panelui-native/components/toast';
import * as WebBrowser from 'expo-web-browser';
import { useCallback, useState, type ReactNode } from 'react';
import { Platform } from 'react-native';
import type { Api } from '@/lib/api.ts';
import { t } from '@/lib/i18n.ts';
import { useBloodstat } from '@/lib/session.tsx';
import { useEscape } from './escape.ts';

/** Changes something in Bloodstat, and asks again for everything that it may have changed. Says so if it didn't work. */
export function useDo(): { busy: boolean; act: (what: (api: Api) => Promise<unknown>, done?: string) => Promise<boolean> } {
  const { api } = useBloodstat();
  const queries = useQueryClient();
  const { toast } = useToast();
  const [busy, setBusy] = useState(false);
  const act = useCallback(async (what: (api: Api) => Promise<unknown>, done?: string) => {
    setBusy(true);
    try {
      await what(api);
      await queries.invalidateQueries();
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

/** Opens one of Bloodstat's own pages. On a phone that is a browser inside the app, where somebody signs in once. */
export function useClassic(): (path: string) => void {
  const { api } = useBloodstat();
  return useCallback((path) => {
    if (Platform.OS === 'web') window.open(path, '_blank', 'noopener');
    else void WebBrowser.openBrowserAsync(api.base + path);
  }, [api]);
}
