import { usePathname, useRouter } from 'expo-router';
import { Drawer } from 'panelui-native/components/drawer';
import { Text } from 'panelui-native/primitives/text';
import { useState, type ComponentType, type ReactNode } from 'react';
import { Image, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSql } from '@/lib/data.tsx';
import { pretty } from '@/lib/format.ts';
import { LIVE_SQL } from '@/lib/sql.ts';
import Activity from 'lucide-react-native/icons/activity';
import Bug from 'lucide-react-native/icons/bug';
import CirclePlay from 'lucide-react-native/icons/circle-play';
import Flag from 'lucide-react-native/icons/flag';
import FlaskConical from 'lucide-react-native/icons/flask-conical';
import Filter from 'lucide-react-native/icons/filter';
import LayoutDashboard from 'lucide-react-native/icons/layout-dashboard';
import Menu from 'lucide-react-native/icons/menu';
import MessageSquare from 'lucide-react-native/icons/message-square';
import Repeat from 'lucide-react-native/icons/repeat';
import Settings from 'lucide-react-native/icons/settings';
import Sparkles from 'lucide-react-native/icons/sparkles';
import Terminal from 'lucide-react-native/icons/terminal';
import TrendingUp from 'lucide-react-native/icons/trending-up';
import Users from 'lucide-react-native/icons/users';
import UsersRound from 'lucide-react-native/icons/users-round';
import { useWide } from './page.tsx';
import { useInk } from './theme.ts';

type Icon = ComponentType<{ size?: number; color?: string }>;
interface Place { href: string; title: string; icon: Icon }

const GROUPS: Place[][] = [
  [
    { href: '/', title: 'Overview', icon: LayoutDashboard },
    { href: '/events', title: 'Live events', icon: Activity },
  ],
  [
    { href: '/trends', title: 'Trends', icon: TrendingUp },
    { href: '/funnels', title: 'Funnels', icon: Filter },
    { href: '/retention', title: 'Retention', icon: Repeat },
    { href: '/replays', title: 'Replays', icon: CirclePlay },
  ],
  [
    { href: '/people', title: 'People', icon: Users },
    { href: '/cohorts', title: 'Cohorts', icon: UsersRound },
  ],
  [
    { href: '/flags', title: 'Flags', icon: Flag },
    { href: '/experiments', title: 'Experiments', icon: FlaskConical },
    { href: '/surveys', title: 'Surveys', icon: MessageSquare },
  ],
  [
    { href: '/errors', title: 'Errors', icon: Bug },
    { href: '/ai', title: 'AI costs', icon: Sparkles },
    { href: '/sql', title: 'SQL', icon: Terminal },
    { href: '/settings', title: 'Settings', icon: Settings },
  ],
];

const BOTTOM = ['/', '/events', '/errors', '/flags'];

const isAt = (path: string, href: string): boolean => (href === '/' ? path === '/' : path === href || path.startsWith(`${href}/`));

/** In a browser, going back should lead to the page before. On a phone, pages of the same rank shouldn't pile up. */
function useGo(): (href: string) => void {
  const router = useRouter();
  return (href) => (Platform.OS === 'web' ? router.navigate(href as never) : router.dismissTo(href as never));
}

function Places({ onGo }: { onGo: (href: string) => void }) {
  const path = usePathname();
  const ink = useInk();
  return GROUPS.map((group, i) => (
    <View key={i} className="gap-0.5">
      {group.map(({ href, title, icon: Icon }) => {
        const here = isAt(path, href);
        return (
          <Pressable
            key={href} accessibilityRole="link" aria-current={here ? 'page' : undefined} onPress={() => onGo(href)}
            className={`min-h-10 flex-row items-center gap-3 rounded-lg px-3 active:opacity-70 web:hover:bg-nav-on ${here ? 'bg-nav-on' : ''}`}
          >
            <Icon size={17} color={here ? ink['nav-on-ink'] : ink['nav-ink']} />
            <Text weight="medium" className={here ? 'text-nav-on-ink' : 'text-nav-ink'}>{title}</Text>
          </Pressable>
        );
      })}
    </View>
  ));
}

function Mark() {
  return (
    <View className="flex-row items-center gap-2.5 px-3">
      <Image source={require('../assets/mark.png')} style={{ width: 28, height: 28 }} accessibilityIgnoresInvertColors />
      <Text size="xl" weight="bold" className="text-nav-on-ink">Bloodstat</Text>
    </View>
  );
}

function HereNow() {
  const live = useSql(LIVE_SQL, { every: 15_000 });
  const n = Number(live.data?.rows[0]?.[0] ?? 0);
  return (
    <View className="flex-row items-center gap-2 px-3">
      <View className={`h-2 w-2 rounded-full ${n > 0 ? 'bg-primary' : 'bg-nav-ink opacity-40'}`} />
      <Text size="sm" className="text-nav-ink">{live.data ? `${pretty(n)} here now` : ' '}</Text>
    </View>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const wide = useWide();
  const insets = useSafeAreaInsets();
  const path = usePathname();
  const ink = useInk();
  const go = useGo();
  const [open, setOpen] = useState(false);

  if (wide) {
    return (
      <View className="flex-1 flex-row bg-background">
        <View className="w-56 bg-nav" style={{ paddingTop: insets.top, paddingLeft: insets.left }}>
          <ScrollView contentContainerClassName="grow gap-5 px-3 py-6">
            <Mark />
            <Places onGo={go} />
            <View className="mt-auto pt-4"><HereNow /></View>
          </ScrollView>
        </View>
        <View className="min-w-0 flex-1">{children}</View>
      </View>
    );
  }

  const bottom = GROUPS.flat().filter((p) => BOTTOM.includes(p.href)).sort((a, b) => BOTTOM.indexOf(a.href) - BOTTOM.indexOf(b.href));
  const elsewhere = !bottom.some((p) => isAt(path, p.href));
  const tab = (key: string, title: string, Icon: Icon, here: boolean, onPress: () => void, role: 'link' | 'button') => (
    <Pressable key={key} accessibilityRole={role} aria-current={here ? 'page' : undefined} onPress={onPress} className="min-h-14 flex-1 items-center justify-center gap-1 active:opacity-60">
      <Icon size={20} color={here ? ink['nav-on-ink'] : ink['nav-ink']} />
      <Text size="xs" weight="medium" numberOfLines={1} className={here ? 'text-nav-on-ink' : 'text-nav-ink opacity-80'}>{title}</Text>
      <View className={`absolute top-0 h-0.5 w-8 rounded-full ${here ? 'bg-primary' : ''}`} />
    </Pressable>
  );
  return (
    <View className="flex-1 bg-background">
      <View className="min-h-0 flex-1">{children}</View>
      <View className="flex-row bg-nav" style={{ paddingBottom: insets.bottom }}>
        {bottom.map((p) => tab(p.href, p.title === 'Live events' ? 'Live' : p.title, p.icon, isAt(path, p.href), () => go(p.href), 'link'))}
        {tab('more', 'More', Menu, elsewhere, () => setOpen(true), 'button')}
      </View>
      <Drawer open={open} onOpenChange={setOpen}>
        <Drawer.Content side="start" size="sm" showClose={false} className="bg-nav">
          <ScrollView contentContainerClassName="gap-5 px-3" contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }}>
            <Mark />
            <Places onGo={(href) => { setOpen(false); go(href); }} />
            <HereNow />
          </ScrollView>
        </Drawer.Content>
      </Drawer>
    </View>
  );
}
