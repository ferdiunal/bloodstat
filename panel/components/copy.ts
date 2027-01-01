import * as Clipboard from 'expo-clipboard';
import { useToast } from 'panelui-native/components/toast';

/** Puts a text where somebody can paste it from, and says so. */
export function useCopy(): (text: string, done: string) => void {
  const { toast } = useToast();
  return (text, done) => void Clipboard.setStringAsync(text).then(() => toast.show({ variant: 'success', label: done }));
}
