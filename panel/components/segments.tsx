import { Tabs } from 'panelui-native/components/tabs';
import { useEffect, useRef, type ComponentRef } from 'react';
import { Platform, View } from 'react-native';

interface SegmentsProps<T extends string> { of: readonly { id: T; label: string }[]; value: T; onPick: (id: T) => void; label: string; width: number }

/** One of a few, next to each other. */
export function Segments<T extends string>({ of, value, onPick, label, width }: SegmentsProps<T>) {
  const box = useRef<ComponentRef<typeof View>>(null);
  const at = of.findIndex((o) => o.id === value);
  // PanelUI says which one is chosen in a way that only phones understand, so a browser has to be told.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    (box.current as unknown as HTMLElement | null)?.querySelectorAll('[role=tab]').forEach((tab, i) => tab.setAttribute('aria-selected', String(i === at)));
  }, [at, of.length]);
  return (
    <View ref={box} className="w-full" style={{ maxWidth: width }}>
      <Tabs value={value} defaultValue={value} onValueChange={(v) => onPick(v as T)} size="sm" className="w-full">
        <Tabs.List accessibilityLabel={label}>
          {of.map((o) => <Tabs.Trigger key={o.id} value={o.id}>{o.label}</Tabs.Trigger>)}
        </Tabs.List>
      </Tabs>
    </View>
  );
}
