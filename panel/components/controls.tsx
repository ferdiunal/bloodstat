import { Button } from 'panelui-native/components/button';
import { Text } from 'panelui-native/primitives/text';
import { useEffect, useState } from 'react';
import { Platform, View, type GestureResponderEvent } from 'react-native';
import { t } from '@/lib/i18n.ts';
import { playTime } from '@/lib/recording.ts';
import { useInk } from './theme.ts';
import { useWide } from './page.tsx';
import Maximize from 'lucide-react-native/icons/maximize';
import Pause from 'lucide-react-native/icons/pause';
import Play from 'lucide-react-native/icons/play';
import SkipBack from 'lucide-react-native/icons/rewind';
import SkipForward from 'lucide-react-native/icons/fast-forward';

export const SPEEDS = [1, 2, 4, 8];
const STEP = 5000;

interface ControlsProps {
  time: number; total: number; playing: boolean; speed: number; ready: boolean;
  /** Where something happened, in milliseconds from the start. */
  marks: { at: number; bad: boolean }[];
  onPlay: () => void; onSeek: (ms: number) => void; onSpeed: (speed: number) => void; onFull?: () => void;
  /** Whether the keys of a keyboard are for this page. */
  keys: boolean;
}

/** The line that shows how far it is. Somebody can press it anywhere, or drag along it. */
function Track({ time, total, marks, onSeek }: Pick<ControlsProps, 'time' | 'total' | 'marks' | 'onSeek'>) {
  const [width, setWidth] = useState(0);
  const go = (e: GestureResponderEvent) => { if (width > 0) onSeek(Math.max(0, Math.min(1, e.nativeEvent.locationX / width)) * total); };
  const at = (ms: number) => `${Math.max(0, Math.min(100, (ms / total) * 100))}%` as const;
  return (
    <View
      className="h-8 min-w-0 flex-1 justify-center web:cursor-pointer" onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessibilityRole="adjustable" accessibilityLabel={t('Time in the visit')} accessibilityValue={{ min: 0, max: Math.round(total / 1000), now: Math.round(time / 1000), text: playTime(time) }}
      onStartShouldSetResponder={() => true} onMoveShouldSetResponder={() => true} onResponderGrant={go} onResponderMove={go} onResponderTerminationRequest={() => false}
    >
      <View pointerEvents="none" className="h-1.5 overflow-hidden rounded-full bg-muted-foreground/25"><View className="h-full rounded-full bg-primary" style={{ width: at(time) }} /></View>
      {marks.map((k, i) => <View key={i} pointerEvents="none" className={`absolute w-0.5 rounded-full ${k.bad ? 'h-5 bg-destructive' : 'h-3 bg-foreground/45'}`} style={{ left: at(k.at) }} />)}
      <View pointerEvents="none" className="absolute h-4 w-4 rounded-full border-2 border-card bg-primary" style={{ left: at(time), marginLeft: -8 }} />
    </View>
  );
}

/** The buttons below a recording. */
export function Controls({ time, total, playing, speed, ready, marks, onPlay, onSeek, onSpeed, onFull, keys }: ControlsProps) {
  const ink = useInk();
  const wide = useWide();
  useEffect(() => {
    if (Platform.OS !== 'web' || !keys || !ready) return;
    const press = (e: KeyboardEvent) => {
      if (e.ctrlKey || e.metaKey || e.altKey || (e.target as HTMLElement | null)?.closest?.('input, textarea, [contenteditable=true]')) return;
      // A button that has the focus is pressed by the space bar itself.
      if (e.key === ' ' && !(e.target as HTMLElement | null)?.closest?.('button, [role=button]')) { e.preventDefault(); onPlay(); }
      if (e.key === 'ArrowLeft') { e.preventDefault(); onSeek(time - STEP); }
      if (e.key === 'ArrowRight') { e.preventDefault(); onSeek(time + STEP); }
    };
    // After a click the button would keep the focus, and the space bar would press it again. With a keyboard it keeps it.
    const click = (e: MouseEvent) => { if (e.detail > 0) (document.activeElement as HTMLElement | null)?.closest<HTMLElement>('[role=button], button')?.blur(); };
    document.addEventListener('keydown', press);
    document.addEventListener('click', click, true);
    return () => { document.removeEventListener('keydown', press); document.removeEventListener('click', click, true); };
  }, [keys, ready, time, onPlay, onSeek]);
  const buttons = (
    <View className="flex-row items-center gap-1">
      <Button size="icon" variant="ghost" disabled={!ready} accessibilityLabel={t('5 seconds back')} onPress={() => onSeek(time - STEP)}><SkipBack size={18} color={ink.foreground} /></Button>
      <Button size="icon" disabled={!ready} accessibilityLabel={playing ? t('Pause') : t('Play')} onPress={onPlay}>{playing ? <Pause size={18} color={ink['primary-foreground']} /> : <Play size={18} color={ink['primary-foreground']} />}</Button>
      <Button size="icon" variant="ghost" disabled={!ready} accessibilityLabel={t('5 seconds on')} onPress={() => onSeek(time + STEP)}><SkipForward size={18} color={ink.foreground} /></Button>
    </View>
  );
  const rest = (
    <View className="flex-row items-center gap-1">
      <Text size="sm" muted className="min-w-24 text-center tabular-nums">{t('{time} of {total}', { time: playTime(time), total: playTime(total) })}</Text>
      <Button size="sm" variant="ghost" disabled={!ready} accessibilityLabel={t('Speed')} onPress={() => onSpeed(SPEEDS[(SPEEDS.indexOf(speed) + 1) % SPEEDS.length]!)}>{`${speed}×`}</Button>
      {onFull ? <Button size="icon" variant="ghost" accessibilityLabel={t('Full screen')} onPress={onFull}><Maximize size={16} color={ink.foreground} /></Button> : null}
    </View>
  );
  const track = <Track time={Math.min(time, total)} total={total} marks={marks} onSeek={onSeek} />;
  return wide
    ? <View className="flex-row items-center gap-4 bg-card px-4 py-2.5">{buttons}{track}{rest}</View>
    : <View className="gap-1 bg-card px-4 py-2"><View className="flex-row">{track}</View><View className="flex-row items-center justify-between">{buttons}{rest}</View></View>;
}
