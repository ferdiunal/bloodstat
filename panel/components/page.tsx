import type { UseQueryResult } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { Alert } from 'panelui-native/components/alert';
import { Button } from 'panelui-native/components/button';
import { Card } from 'panelui-native/components/card';
import { EmptyState } from 'panelui-native/components/empty-state';
import { Skeleton } from 'panelui-native/components/skeleton';
import { Text } from 'panelui-native/primitives/text';
import { useState, type ReactNode } from 'react';
import { RefreshControl, ScrollView, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '@/lib/api.ts';
import { PageFocus, useView } from '@/lib/data.tsx';
import { t } from '@/lib/i18n.ts';
import { useBloodstat } from '@/lib/session.tsx';
import { RANGES } from '@/lib/time.ts';
import { Segments } from './segments.tsx';
import { useInk } from './theme.ts';
import ArrowLeft from 'lucide-react-native/icons/arrow-left';

/** From here on there is room for the side and for things next to each other. */
export const WIDE = 900;
export const useWide = (): boolean => useWindowDimensions().width >= WIDE;

interface PageProps {
  title: string;
  about?: string;
  /** What stands next to the title, or below it on a phone. */
  actions?: ReactNode;
  /** The page to go back to, for one that is opened from a list. */
  back?: { title: string; href: string };
  children: ReactNode;
}

export function Page({ title, about, actions, back, children }: PageProps) {
  const { refresh } = useView();
  const [pulled, setPulled] = useState(false);
  const insets = useSafeAreaInsets();
  const wide = useWide();
  const router = useRouter();
  const ink = useInk();
  return (
    <PageFocus>
      <ScrollView
        className="flex-1 bg-background"
        contentContainerStyle={{ paddingTop: wide ? 24 : insets.top + 12, paddingBottom: 40, paddingHorizontal: wide ? 28 : 16 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={pulled} onRefresh={() => { setPulled(true); void refresh().finally(() => setPulled(false)); }} />}
      >
        <View className="w-full max-w-[1320px] gap-5 self-center">
          <View className={wide ? 'min-h-11 flex-row items-center justify-between gap-6' : 'gap-3'}>
            <View className="shrink gap-0.5">
              {back ? (
                <Button
                  variant="ghost" size="sm" className="-ml-3 self-start" startContent={<ArrowLeft size={16} color={ink['muted-foreground']} />}
                  labelClassName="text-muted-foreground"
                  onPress={() => router.dismissTo(back.href as never)}
                >
                  {back.title}
                </Button>
              ) : null}
              <Text size="2xl" weight="bold" accessibilityRole="header">{title}</Text>
              {about ? <Text size="sm" muted>{about}</Text> : null}
            </View>
            {wide || !actions ? actions : <View className="items-start">{actions}</View>}
          </View>
          {children}
        </View>
      </ScrollView>
    </PageFocus>
  );
}

/** What stands next to the title of a page, or below it where there is little room. */
export function Actions({ children }: { children: ReactNode }) {
  return <View className={useWide() ? 'flex-row items-center gap-3' : 'w-full flex-row flex-wrap items-center gap-3'}>{children}</View>;
}

export function RangeTabs() {
  const { range, setRange } = useView();
  return <Segments of={RANGES.map((r) => ({ id: r.id, label: t(r.short) }))} value={range} onPick={setRange} label={t('Time')} width={340} />;
}

interface SectionProps { title?: string; about?: string; action?: ReactNode; children: ReactNode; className?: string }

/** A card with a title. */
export function Section({ title, about, action, children, className }: SectionProps) {
  return (
    <Card className={`grow ${className ?? ''}`}>
      <View className="gap-4 p-5">
        {title || action ? (
          <View className="min-h-9 flex-row items-center justify-between gap-3">
            <View className="shrink gap-0.5">
              {title ? <Text weight="semibold" accessibilityRole="header">{title}</Text> : null}
              {about ? <Text size="sm" muted>{about}</Text> : null}
            </View>
            {action}
          </View>
        ) : null}
        {children}
      </View>
    </Card>
  );
}

export function Trouble({ error, retry }: { error: Error; retry?: () => void }) {
  return (
    <Alert variant="destructive">
      <Alert.Indicator />
      <Alert.Content>
        <Alert.Title>{t("That didn't work")}</Alert.Title>
        <Alert.Description>{error.message}</Alert.Description>
        {retry ? <Button size="sm" variant="outline" className="mt-2 self-start" onPress={retry}>{t('Try again')}</Button> : null}
      </Alert.Content>
    </Alert>
  );
}

export function Nothing({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <EmptyState size="sm">
      <EmptyState.Header>
        <EmptyState.Title>{title}</EmptyState.Title>
        {children ? <EmptyState.Description>{children}</EmptyState.Description> : null}
      </EmptyState.Header>
      {action ? <EmptyState.Content>{action}</EmptyState.Content> : null}
    </EmptyState>
  );
}

/** Whether Bloodstat answered that it doesn't have that. */
export const isGone = (error: unknown): boolean => error instanceof ApiError && error.status === 404;

/** A page for something that isn't there. Most often that is an old link, or one from another tenant. `shared` is for what belongs to none. */
export function Gone({ title, back, shared }: { title: string; back: { title: string; href: string }; shared?: boolean }) {
  const { project } = useBloodstat();
  const router = useRouter();
  const tenant = shared || project.tenant_id === undefined ? null : project.tenant_id ? project.name : t('Main Bloodstat');
  return (
    <Page title={title} back={back}>
      <Section>
        <Nothing title={title} action={<Button size="sm" onPress={() => router.dismissTo(back.href as never)}>{t('See all')}</Button>}>
          {tenant === null ? t('Somebody has deleted it, or the link is wrong.') : t('Somebody has deleted it, or it belongs to another tenant. {tenant} is open now.', { tenant })}
        </Nothing>
      </Section>
    </Page>
  );
}

interface AnswerProps<T> {
  of: UseQueryResult<T>;
  /** How high the answer will be, so that the page doesn't jump. */
  height?: number;
  isEmpty?: (data: T) => boolean;
  empty?: ReactNode;
  children: (data: T) => ReactNode;
}

/** An answer, or what there is to say until it is there. */
export function Answer<T>({ of, height = 160, isEmpty, empty, children }: AnswerProps<T>) {
  if (of.error) return <Trouble error={of.error} retry={() => void of.refetch()} />;
  if (of.data === undefined) return <Skeleton label={t('Loading')} className="w-full rounded-lg" style={{ height }} />;
  if (isEmpty?.(of.data)) return <>{empty ?? <Nothing title={t('Nothing in this period')} />}</>;
  // The answer to the question before this one is still better than a grey box.
  return <View style={{ opacity: of.isPlaceholderData ? 0.55 : 1 }}>{children(of.data)}</View>;
}

/** The main part of a page with something narrow at its side, or above it on a phone. */
export function Beside({ side, width, children }: { side: ReactNode; width: number; children: ReactNode }) {
  const wide = useWide();
  // A phone lays a column out by what is in it, where `flex-1` would come to nothing.
  return (
    <View className={wide ? 'flex-row items-start gap-4' : 'gap-4'}>
      <View className="gap-4" style={{ width: wide ? width : '100%' }}>{side}</View>
      <View className={wide ? 'min-w-0 flex-1 gap-4' : 'gap-4'}>{children}</View>
    </View>
  );
}

/** Things next to each other where there is room, and below each other where there isn't. */
export function Columns({ children, min = 300 }: { children: ReactNode; min?: number }) {
  const items = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean) as ReactNode[];
  const [width, setWidth] = useState(0);
  const gap = 16;
  const count = Math.max(1, Math.min(items.length, Math.floor((width + gap) / (min + gap))));
  const each = width > 0 ? Math.floor((width - gap * (count - 1)) / count) : undefined;
  return (
    <View className="flex-row flex-wrap" style={{ gap }} onLayout={(e) => setWidth(Math.floor(e.nativeEvent.layout.width))}>
      {items.map((item, i) => <View key={i} style={{ width: each ?? '100%' }}>{item}</View>)}
    </View>
  );
}
