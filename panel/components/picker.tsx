import { Select } from 'panelui-native/components/select';
import { useMemo } from 'react';
import { useSql } from '@/lib/data.tsx';
import { eventName } from '@/lib/format.ts';
import { useWide } from './page.tsx';

export interface Choice { id: string; label: string }

const EVENTS = 'SELECT event, count() AS n FROM events WHERE timestamp > now() - INTERVAL 90 DAY GROUP BY event ORDER BY n DESC LIMIT 200';
const PAGES = "SELECT properties.$pathname AS page, count() AS n FROM events WHERE event = '$pageview' AND timestamp > now() - INTERVAL 30 DAY GROUP BY page ORDER BY n DESC LIMIT 100";

/** One of a few things. A value that is no longer among them stays one. */
export function Pick({ of, value, onPick, label, search, className }: { of: Choice[]; value: string; onPick: (id: string) => void; label: string; search?: boolean; className?: string }) {
  const wide = useWide();
  const all = !value || of.some((c) => c.id === value) ? of : [{ id: value, label: value }, ...of];
  return (
    // PanelUI takes an empty value as none at all, and here it is one like the others.
    <Select
      className={className} value={`=${value}`} onValueChange={(v) => onPick(v.slice(1))} title={label} accessibilityLabel={label} size="sm"
      searchable={search} presentation={wide ? 'overlay' : 'sheet'} placeholder={label}
    >
      {all.map((c) => <Select.Item key={c.id} value={`=${c.id}`} label={c.label} />)}
    </Select>
  );
}

/** The events that came in, and the pages too if somebody asks about those. */
export function useEvents(pages = false): Choice[] {
  const events = useSql(EVENTS);
  const paths = useSql(PAGES, { enabled: pages });
  return useMemo(() => [
    ...(events.data?.rows ?? []).map((r) => ({ id: String(r[0]), label: eventName(String(r[0])) })),
    ...(pages ? paths.data?.rows ?? [] : []).filter((r) => String(r[0]).startsWith('/')).map((r) => ({ id: String(r[0]), label: String(r[0]) })),
  ], [events.data, paths.data, pages]);
}
