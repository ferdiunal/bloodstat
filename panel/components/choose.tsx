import { Button } from 'panelui-native/components/button';
import { Input } from 'panelui-native/components/input';
import { Popover } from 'panelui-native/components/popover';
import { Spinner } from 'panelui-native/components/spinner';
import { Text } from 'panelui-native/primitives/text';
import { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { pretty } from '@/lib/format.ts';
import { t } from '@/lib/i18n.ts';
import { fold } from '@/lib/table.ts';
import { useEscape } from './escape.ts';
import { useWide } from './page.tsx';
import { useInk } from './theme.ts';
import Check from 'lucide-react-native/icons/check';
import ChevronDown from 'lucide-react-native/icons/chevron-down';

export interface Counted { value: string; label: string; n?: number }

interface ChooseProps {
  of: Counted[]; waiting?: boolean;
  chosen: string[]; onChoose: (values: string[]) => void;
  /** Several at once. */
  many?: boolean;
  /** Also what isn't in the list. */
  free?: boolean;
  label: string; className?: string;
}

/** A long list to search in and tick off, with how often each one came up. */
export function Choose({ of, waiting, chosen, onChoose, many, free, label, className }: ChooseProps) {
  const wide = useWide();
  const ink = useInk();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const turn = (o: boolean) => { setOpen(o); if (!o) setTyped(''); };
  useEscape(open, () => turn(false));
  const find = fold(typed.trim());
  const names = new Map(of.map((c) => [c.value, c.label]));
  // Those that are chosen stay in the list, also when they don't come up any more.
  const all = [...chosen.filter((v) => v !== '' && !names.has(v)).map((v): Counted => ({ value: v, label: v })), ...of];
  const shown = all.filter((c) => !find || fold(c.label).includes(find) || fold(c.value).includes(find)).slice(0, 200);
  const own = free && typed.trim() && !all.some((c) => c.value === typed.trim()) ? typed.trim() : null;
  const given = chosen.filter((v) => v !== '');
  const pick = (v: string) => {
    if (many) onChoose(given.includes(v) ? given.filter((x) => x !== v) : [...given, v]);
    else { onChoose([v]); setOpen(false); }
    setTyped('');
  };
  const row = (key: string, text: string, n: number | undefined, on: boolean, onPress: () => void) => (
    <Pressable key={key} accessibilityRole={many ? 'checkbox' : 'radio'} aria-checked={on} accessibilityLabel={text} onPress={onPress} className="min-h-10 flex-row items-center gap-2.5 rounded-md px-2 active:opacity-60 web:hover:bg-muted">
      <View className={`h-4 w-4 items-center justify-center border ${many ? 'rounded' : 'rounded-full'} ${on ? 'border-primary bg-primary' : 'border-input'}`}>{on ? <Check size={12} strokeWidth={3} color={ink['primary-foreground']} /> : null}</View>
      <Text size="sm" numberOfLines={1} className="min-w-0 flex-1">{text}</Text>
      {n === undefined ? null : <Text size="sm" muted className="tabular-nums">{pretty(n)}</Text>}
    </Pressable>
  );
  return (
    <Popover open={open} onOpenChange={turn} presentation={wide ? 'popover' : 'bottom-sheet'}>
      <Popover.Trigger>
        <Pressable accessibilityRole="button" accessibilityLabel={label} aria-expanded={open} className={`h-10 flex-row items-center gap-2 rounded-lg border border-border bg-background px-3 active:opacity-70 ${className ?? ''}`}>
          <Text size="sm" weight="medium" muted={!given.length} numberOfLines={1} className="min-w-0 flex-1">{given.length ? given.map((v) => names.get(v) ?? v).join(', ') : t('Choose')}</Text>
          {given.length > 1 ? <Text size="xs" weight="semibold" className="rounded bg-muted px-1.5 py-0.5 tabular-nums">{given.length}</Text> : null}
          <ChevronDown size={14} color={ink['muted-foreground']} />
        </Pressable>
      </Popover.Trigger>
      <Popover.Content align="start" width={wide ? 320 : 'full'} className={wide ? 'gap-2 p-2' : undefined}>
        <View className="gap-2">
          <Input size="sm" value={typed} onChangeText={setTyped} placeholder={free ? t('Search or type') : t('Search')} accessibilityLabel={t('Search')} autoCapitalize="none" autoCorrect={false} autoFocus={wide} onSubmitEditing={() => { const first = own ?? shown[0]?.value; if (typed.trim() && first !== undefined) pick(first); }} />
          <ScrollView style={{ maxHeight: 300 }} keyboardShouldPersistTaps="handled">
            {own === null ? null : row('own', t('Use “{text}”', { text: own }), undefined, false, () => pick(own))}
            {shown.map((c) => row(`=${c.value}`, c.label, c.n, given.includes(c.value), () => pick(c.value)))}
            {waiting ? <View className="items-center py-4"><Spinner /></View> : !shown.length && own === null ? <Text size="sm" muted className="px-2 py-3">{t('No matches')}</Text> : null}
          </ScrollView>
          {many && given.length ? <Button size="sm" variant="ghost" onPress={() => onChoose([])}>{t('Clear')}</Button> : null}
        </View>
      </Popover.Content>
    </Popover>
  );
}
