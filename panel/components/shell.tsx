import { usePathname, useRouter } from 'expo-router';
import { Drawer } from 'panelui-native/components/drawer';
import { Text } from 'panelui-native/primitives/text';
import { useState, type ComponentType, type ReactNode } from 'react';
import { Image, Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSql, useView } from '@/lib/data.tsx';
import { pretty } from '@/lib/format.ts';
import { m, t } from '@/lib/i18n.ts';
import { linkOf } from '@/lib/insights.ts';
import { listOf } from '@/lib/pages.ts';
import { useBloodstat } from '@/lib/session.tsx';
import { ANY_SQL } from '@/lib/queries.ts';
import { LIVE_SQL } from '@/lib/sql.ts';
import Activity from 'lucide-react-native/icons/activity';
import Building2 from 'lucide-react-native/icons/building-2';
import Database from 'lucide-react-native/icons/database';
import Bug from 'lucide-react-native/icons/bug';
import ChevronsUpDown from 'lucide-react-native/icons/chevrons-up-down';
import CirclePlay from 'lucide-react-native/icons/circle-play';
import Flag from 'lucide-react-native/icons/flag';
import FlaskConical from 'lucide-react-native/icons/flask-conical';
import Filter from 'lucide-react-native/icons/filter';
import LayoutDashboard from 'lucide-react-native/icons/layout-dashboard';
import Flame from 'lucide-react-native/icons/flame';
import Menu from 'lucide-react-native/icons/menu';
import Plug from 'lucide-react-native/icons/plug';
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
interface Place { href: string; title: string; icon: Icon; /** Only there if a server sends its queries. */ queries?: boolean }

const GROUPS: Place[][] = [
  [
    { href: '/', title: m('Overview'), icon: LayoutDashboard },
    { href: '/events', title: m('Live events'), icon: Activity },
  ],
  [
    { href: '/trends', title: m('Trends'), icon: TrendingUp },
    { href: '/funnels', title: m('Funnels'), icon: Filter },
    { href: '/retention', title: m('Retention'), icon: Repeat },
    { href: '/heatmaps', title: m('Heatmaps'), icon: Flame },
    { href: '/replays', title: m('Replays'), icon: CirclePlay },
  ],
  [
    { href: '/people', title: m('People'), icon: Users },
    { href: '/cohorts', title: m('Cohorts'), icon: UsersRound },
  ],
  [
    { href: '/feature-flags', title: m('Flags'), icon: Flag },
    { href: '/experiments', title: m('Experiments'), icon: FlaskConical },
    { href: '/surveys', title: m('Surveys'), icon: MessageSquare },
  ],
  [
    { href: '/errors', title: m('Errors'), icon: Bug },
    { href: '/queries', title: m('Queries'), icon: Database, queries: true },
    { href: '/ai', title: m('AI costs'), icon: Sparkles },
    { href: '/sql', title: m('SQL'), icon: Terminal },
    { href: '/setup', title: m('Set up'), icon: Plug },
    { href: '/settings', title: m('Settings'), icon: Settings },
  ],
];

/** For whoever may open all tenants. */
const ADMIN: Place[] = [{ href: '/tenants', title: m('Tenants'), icon: Building2 }];

const BOTTOM = ['/', '/events', '/errors', '/feature-flags'];

const isAt = (path: string, href: string): boolean => listOf(path) === href;

/** These pages are all about events, so the filters of one make sense on the next. */
const FILTERED = ['/', '/events', '/trends', '/funnels', '/retention', '/ai'];

/** In a browser, going back should lead to the page before. On a phone, pages of the same rank shouldn't pile up. */
function useGo(): (href: string) => void {
  const router = useRouter();
  const { kept } = useView();
  return (href) => {
    const to = FILTERED.includes(href) ? linkOf(href, kept()) : href;
    if (Platform.OS === 'web') router.navigate(to as never);
    else router.dismissTo(to as never);
  };
}

function Places({ onGo }: { onGo: (href: string) => void }) {
  const path = usePathname();
  const ink = useInk();
  const wide = useWide();
  const { admin } = useBloodstat();
  const queries = Number(useSql(ANY_SQL).data?.rows[0]?.[0] ?? 0) > 0;
  return (admin ? [ADMIN, ...GROUPS] : GROUPS).map((group, i) => (
    <View key={i} className="gap-0.5">
      {group.filter((p) => !p.queries || queries || isAt(path, p.href)).map(({ href, title, icon: Icon }) => {
        const here = isAt(path, href);
        return (
          <Pressable
            key={href} accessibilityRole="link" aria-current={here ? 'page' : undefined} onPress={() => onGo(href)}
            className={`${wide ? 'min-h-9' : 'min-h-11'} flex-row items-center gap-3 rounded-lg px-3 active:opacity-70 web:hover:bg-nav-on ${here ? 'bg-nav-on' : ''}`}
          >
            <Icon size={17} color={here ? ink['nav-on-ink'] : ink['nav-ink']} />
            <Text weight="medium" className={here ? 'text-nav-on-ink' : 'text-nav-ink'}>{t(title)}</Text>
          </Pressable>
        );
      })}
    </View>
  ));
}

function Mark({ onGo }: { onGo: (href: string) => void }) {
  const { project, admin } = useBloodstat();
  const ink = useInk();
  const name = project.tenant_id ? project.name : admin ? t('Main Bloodstat') : null;
  const inside = (
    <>
      <Image source={require('../assets/mark.png')} style={{ width: 28, height: 28 }} accessibilityIgnoresInvertColors />
      <View className="min-w-0 flex-1">
        <Text size="xl" weight="bold" className="text-nav-on-ink">Bloodstat</Text>
        {name ? <Text size="sm" numberOfLines={1} className="text-nav-ink">{name}</Text> : null}
      </View>
    </>
  );
  const look = 'flex-row items-center gap-2.5 px-3';
  if (!admin) return <View className={look}>{inside}</View>;
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={t('{name}, open another tenant', { name: name ?? '' })} onPress={() => onGo('/tenants')} className={`${look} -my-1.5 rounded-lg py-1.5 active:opacity-70 web:hover:bg-nav-on`}>
      {inside}
      <ChevronsUpDown size={16} color={ink['nav-ink']} />
    </Pressable>
  );
}

function HereNow() {
  const live = useSql(LIVE_SQL, { every: 15_000 });
  const n = Number(live.data?.rows[0]?.[0] ?? 0);
  return (
    <View className="flex-row items-center gap-2 px-3">
      <View className={`h-2 w-2 rounded-full ${n > 0 ? 'bg-primary' : 'bg-nav-ink opacity-40'}`} />
      <Text size="sm" className="text-nav-ink">{live.data ? t('{n} here now', { n: pretty(n) }) : ' '}</Text>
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
          <ScrollView contentContainerClassName="grow gap-4 px-3 py-5">
            <Mark onGo={go} />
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
        {bottom.map((p) => tab(p.href, p.href === '/events' ? t('Live') : t(p.title), p.icon, isAt(path, p.href), () => go(p.href), 'link'))}
        {tab('more', t('Menu'), Menu, elsewhere, () => setOpen(true), 'button')}
      </View>
      <Drawer open={open} onOpenChange={setOpen}>
        <Drawer.Content side="start" size="sm" showClose={false} className="bg-nav">
          <ScrollView contentContainerClassName="gap-5 px-3" contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }}>
            <Mark onGo={(href) => { setOpen(false); go(href); }} />
            <Places onGo={(href) => { setOpen(false); go(href); }} />
            <HereNow />
          </ScrollView>
        </Drawer.Content>
      </Drawer>
    </View>
  );
}
