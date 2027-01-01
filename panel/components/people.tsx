import { useRouter } from 'expo-router';
import { Avatar } from 'panelui-native/components/avatar';
import { Text } from 'panelui-native/primitives/text';
import type { Person } from '@/lib/api.ts';
import { ago } from '@/lib/format.ts';
import { shortId } from './events.tsx';
import { Row } from './lists.tsx';

export const nameOf = (p: Person): string => String(p.properties.name ?? '') || shortId(p.name);

export function PersonRow({ person, last }: { person: Person; last?: boolean }) {
  const router = useRouter();
  const name = nameOf(person);
  const mail = person.properties.email;
  return (
    <Row
      last={last} title={name} about={typeof mail === 'string' && mail !== name ? mail : undefined} onPress={() => router.push(`/people/${person.id}` as never)}
      start={<Avatar size="sm" fallback={name.replace('Visitor ', '').slice(0, 2).toUpperCase()} />}
      end={<Text size="sm" muted>{person.last_seen_at ? ago(Date.parse(person.last_seen_at), Date.now()) : ''}</Text>}
    />
  );
}
