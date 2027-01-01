import { Text } from 'panelui-native/primitives/text';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

export interface Bar { id: string; name: string; value: number; shown: string; about?: string; on?: boolean }

/** Names with a bar behind each, longest first. */
export function Bars({ bars, onPress, colour = 'bg-primary/15' }: { bars: Bar[]; onPress?: (b: Bar) => void; colour?: string }) {
  const top = Math.max(0, ...bars.map((b) => b.value));
  return (
    <View className="gap-1">
      {bars.map((b) => {
        const inside = (
          <>
            <View className={`absolute bottom-0 left-0 top-0 rounded-md ${b.on ? 'bg-primary/35' : colour}`} style={{ width: `${top > 0 ? Math.max(0.5, (b.value / top) * 100) : 0}%` }} />
            <Text size="sm" numberOfLines={1} className="shrink" weight={b.on ? 'semibold' : 'normal'}>
              {b.name}{b.about ? <Text size="sm" muted>{`  ${b.about}`}</Text> : null}
            </Text>
            <Text size="sm" weight="semibold" className="tabular-nums">{b.shown}</Text>
          </>
        );
        const look = 'min-h-8 flex-row items-center justify-between gap-3 rounded-md px-2.5';
        return onPress ? (
          <Pressable key={b.id} accessibilityRole="button" aria-selected={!!b.on} accessibilityLabel={`${b.name}, ${b.shown}`} onPress={() => onPress(b)} className={`${look} active:opacity-60 web:hover:bg-muted`}>
            {inside}
          </Pressable>
        ) : <View key={b.id} className={look}>{inside}</View>;
      })}
    </View>
  );
}

interface RowProps {
  title: string; about?: ReactNode; start?: ReactNode; end?: ReactNode; onPress?: () => void; last?: boolean;
  /** Something to press in its own right, next to the part that opens the row. */
  control?: ReactNode;
}

/** A row of a list that opens something. */
export function Row({ title, about, start, end, onPress, control, last }: RowProps) {
  const inside = (
    <>
      {start}
      <View className="min-w-0 flex-1 gap-0.5">
        <Text weight="medium" numberOfLines={1}>{title}</Text>
        {about ? <Text size="sm" muted numberOfLines={2}>{about}</Text> : null}
      </View>
      {end}
    </>
  );
  const look = 'min-h-14 min-w-0 flex-1 flex-row items-center gap-3 py-2.5';
  return (
    <View className={`flex-row items-center gap-3 ${last ? '' : 'border-b border-border'}`}>
      {onPress ? <Pressable accessibilityRole="link" onPress={onPress} className={`${look} -mx-2 rounded-md px-2 active:opacity-60 web:hover:bg-muted`}>{inside}</Pressable> : <View className={look}>{inside}</View>}
      {control}
    </View>
  );
}

/** Names and values, such as the properties of an event. */
export function Facts({ of }: { of: [string, ReactNode][] }) {
  return (
    <View>
      {of.map(([name, value], i) => (
        <View key={`${name}${i}`} className={`flex-row gap-4 py-2 ${i < of.length - 1 ? 'border-b border-border' : ''}`}>
          <Text size="sm" muted className="w-2/5 shrink-0">{name}</Text>
          {typeof value === 'string' || typeof value === 'number'
            ? <Text size="sm" selectable className="min-w-0 flex-1">{value}</Text>
            : <View className="min-w-0 flex-1">{value}</View>}
        </View>
      ))}
    </View>
  );
}

/** One number with its name below. */
export function Figure({ value, name }: { value: string; name: string }) {
  return (
    <View className="min-w-24 gap-0.5">
      <Text size="2xl" weight="bold" className="tabular-nums">{value}</Text>
      <Text size="sm" muted>{name}</Text>
    </View>
  );
}
