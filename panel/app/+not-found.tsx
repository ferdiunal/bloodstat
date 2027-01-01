import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Nothing, Page, Section } from '@/components/page.tsx';
import { t } from '@/lib/i18n.ts';

export default function NotFound() {
  const router = useRouter();
  return <Page title={t('Nothing here')}><Section><Nothing title={t("This page isn't here")} action={<Button onPress={() => router.replace('/')}>{t('To the overview')}</Button>} /></Section></Page>;
}
