import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

/** In a browser Escape closes what lies on top of the page. PanelUI leaves that to us. */
export function useEscape(open: boolean, close: () => void): void {
  const last = useRef(close);
  last.current = close;
  useEffect(() => {
    if (Platform.OS !== 'web' || !open) return;
    const press = (e: KeyboardEvent) => { if (e.key === 'Escape') last.current(); };
    document.addEventListener('keydown', press);
    return () => document.removeEventListener('keydown', press);
  }, [open]);
}
