import { useCSSVariable } from 'uniwind';

const NAMES = ['foreground', 'muted-foreground', 'primary', 'primary-foreground', 'border', 'card', 'nav', 'nav-ink', 'nav-on-ink', 'destructive-foreground', 'success-foreground'] as const;
const VARIABLES = NAMES.map((n) => `--color-${n}`);

/** Colours for what takes no class names, such as icons and lines. */
export function useInk(): Record<(typeof NAMES)[number], string> {
  const values = useCSSVariable(VARIABLES) as (string | undefined)[];
  return Object.fromEntries(NAMES.map((n, i) => [n, values[i] ?? '#888888'])) as Record<(typeof NAMES)[number], string>;
}
