import type { Person } from '@/lib/api.ts';
import { upper } from '@/lib/i18n.ts';
import { shortId } from './events.tsx';

export const nameOf = (p: Person): string => String(p.properties.name ?? '') || shortId(p.name);

/** Two letters for a picture. Somebody without a name gets the end of their ID, which is the last word. */
export const initials = (name: string): string => upper((/ [0-9a-f]{4}$/.test(name) ? name.slice(-4) : name).slice(0, 2));
