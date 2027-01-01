// The parts that all forms have: rows to fill in, conditions about people, and the buttons at the end.
import { useQueryClient } from '@tanstack/react-query';
import { Alert } from 'panelui-native/components/alert';
import { Button } from 'panelui-native/components/button';
import { Input } from 'panelui-native/components/input';
import { Textarea } from 'panelui-native/components/textarea';
import { Text } from 'panelui-native/primitives/text';
import { useState, type ReactNode } from 'react';
import { Platform, View } from 'react-native';
import type { Api } from '@/lib/api.ts';
import { ASKS, isBare, OPERATORS, type Trait } from '@/lib/forms.ts';
import { t } from '@/lib/i18n.ts';
import { useBloodstat } from '@/lib/session.tsx';
import { Choose } from './choose.tsx';
import { usePersonFields } from './fields.ts';
import { useWide } from './page.tsx';
import { Pick, useEvents } from './picker.tsx';
import { useInk } from './theme.ts';
import Plus from 'lucide-react-native/icons/plus';
import X from 'lucide-react-native/icons/x';

/** Keeps what somebody filled in. If that doesn't work, the form stays as it is and says why. */
export function useKeep(): { busy: boolean; wrong: string | null; keep: (what: (api: Api) => Promise<void>) => void } {
  const { api } = useBloodstat();
  const queries = useQueryClient();
  const [busy, setBusy] = useState(false);
  const [wrong, setWrong] = useState<string | null>(null);
  const keep = (what: (api: Api) => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    setWrong(null);
    // What is wrong with the form itself is thrown before there is anything to wait for.
    void (async () => what(api))()
      .then(() => queries.invalidateQueries(), (e: unknown) => setWrong(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false));
  };
  return { busy, wrong, keep };
}

/** The end of a form: what is wrong, and the buttons. */
export function FormEnd({ wrong, busy, yes, onYes, onCancel, more }: { wrong: string | null; busy: boolean; yes: string; onYes: () => void; onCancel?: () => void; more?: ReactNode }) {
  return (
    <View className="gap-4">
      {wrong ? <Alert variant="destructive"><Alert.Indicator /><Alert.Content><Alert.Title>{wrong}</Alert.Title></Alert.Content></Alert> : null}
      <View className="flex-row flex-wrap items-center gap-2">
        <Button loading={busy} onPress={onYes}>{yes}</Button>
        {more}
        {onCancel ? <Button variant="ghost" disabled={busy} onPress={onCancel}>{t('Cancel')}</Button> : null}
      </View>
    </View>
  );
}

interface RowsProps<T> {
  rows: T[]; onChange: (rows: T[]) => void;
  /** An empty row. */
  fresh: T; add: string;
  /** So many rows always stay. */
  least?: number; most?: number;
  children: (row: T, set: (part: Partial<T>) => void, at: number) => ReactNode;
}

/** Rows to fill in, with a button for one more. */
export function Rows<T extends object>({ rows, onChange, fresh, add, least = 0, most = 50, children }: RowsProps<T>) {
  const wide = useWide();
  const ink = useInk();
  return (
    <View className="gap-3">
      {rows.map((row, i) => (
        // They have nothing else that tells them apart, and everything in them comes from `rows`.
        <View key={i} className={`flex-row gap-2 ${wide ? 'items-center' : 'items-start rounded-lg border border-border p-3'}`}>
          <View className={wide ? 'min-w-0 flex-1 flex-row items-center gap-2' : 'min-w-0 flex-1 gap-2'}>
            {children(row, (part) => onChange(rows.map((r, k) => (k === i ? { ...r, ...part } : r))), i)}
          </View>
          {rows.length > least ? <Button size="icon" variant="ghost" accessibilityLabel={t('Remove row {n}', { n: i + 1 })} onPress={() => onChange(rows.filter((_, k) => k !== i))}><X size={16} color={ink['muted-foreground']} /></Button> : null}
        </View>
      ))}
      {rows.length < most ? <Button size="sm" variant="outline" className="self-start" startContent={<Plus size={14} color={ink.foreground} />} onPress={() => onChange([...rows, fresh])}>{add}</Button> : null}
    </View>
  );
}

/** A label above something that has none itself. */
export function Labelled({ label, about, children }: { label: string; about?: string; children: ReactNode }) {
  return (
    <View className="gap-1.5">
      <Text size="sm" weight="medium">{label}</Text>
      {children}
      {about ? <Text size="sm" muted>{about}</Text> : null}
    </View>
  );
}

/** What is for a program and not for people, such as the key of a flag. */
export const CODE = { autoCapitalize: 'none', autoCorrect: false, spellCheck: false } as const;

/** A small field in a row. */
export function Cell({ value, onChange, label, placeholder = label, width, end, code, number }: { value: string; onChange: (text: string) => void; label: string; placeholder?: string; width?: number; end?: string; code?: boolean; number?: boolean }) {
  const wide = useWide();
  return (
    <View className={wide && !width ? 'min-w-0 flex-1' : ''} style={wide && width ? { width } : undefined}>
      <Input
        value={value} onChangeText={onChange} accessibilityLabel={label} placeholder={placeholder} {...(code ? CODE : {})} keyboardType={number ? 'decimal-pad' : undefined}
        endContent={end ? <Text size="sm" muted>{end}</Text> : undefined}
      />
    </View>
  );
}

/** One of the events that came in, or the name of one that will. */
export function EventChoice({ value, onPick, pages }: { value: string; onPick: (event: string) => void; pages?: boolean }) {
  const events = useEvents(pages);
  const wide = useWide();
  return <Choose free of={events.map((e) => ({ value: e.id, label: e.label }))} chosen={[value]} onChoose={([v]) => onPick(v ?? '')} label={pages ? t('Event or page') : t('Event')} className={wide ? 'min-w-0 flex-1' : 'w-full'} />;
}

/** Conditions about properties of people. */
export function TraitRows({ rows, onChange }: { rows: Trait[]; onChange: (rows: Trait[]) => void }) {
  const wide = useWide();
  const fields = usePersonFields();
  const known = fields.filter((f) => f.id.startsWith('person.')).map((f) => ({ value: f.id.slice(7), label: f.title }));
  return (
    <Rows rows={rows} onChange={onChange} fresh={{ key: '', operator: 'exact', value: '' }} add={t('Add a property')}>
      {(r, set) => (
        <>
          <Choose free of={known} chosen={[r.key]} onChoose={([key]) => set({ key: key ?? '' })} label={t('Property')} className={wide ? 'w-56' : 'w-full'} />
          <Pick of={ASKS.map((id) => ({ id, label: t(OPERATORS[id]!) }))} value={r.operator} onPick={(operator) => set({ operator })} label={t('How to compare')} className={wide ? 'w-44' : 'w-full'} />
          {isBare(r.operator) ? (wide ? <View className="flex-1" /> : null) : (
            <Cell code value={r.value} onChange={(value) => set({ value })} label={t('Value')} placeholder={r.operator.startsWith('is_date') ? '2027-01-31' : r.operator === 'exact' || r.operator === 'is_not' ? t('One or more, with commas') : t('Value')} />
          )}
        </>
      )}
    </Rows>
  );
}

/** For something that the form has no room for. */
export function JsonBox({ value, onChange }: { value: string; onChange: (text: string) => void }) {
  return (
    <Textarea
      value={value} onChangeText={onChange} rows={12} autoGrow maxRows={40} accessibilityLabel="JSON" {...CODE}
      style={{ fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'ui-monospace, monospace' }) }}
      description={t('This came from a program and says more than the form has room for, so here it is as JSON.')}
    />
  );
}
