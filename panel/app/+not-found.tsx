import { useRouter } from 'expo-router';
import { Button } from 'panelui-native/components/button';
import { Nothing, Page, Section } from '@/components/page.tsx';

export default function NotFound() {
  const router = useRouter();
  return <Page title="Nothing here"><Section><Nothing title="This page isn't here" action={<Button onPress={() => router.replace('/')}>To the overview</Button>} /></Section></Page>;
}
