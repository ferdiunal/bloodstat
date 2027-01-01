import { t } from './i18n.ts';

/** An id for a tenant that no other app knows. It can't be one that such an app will use later. */
export const newId = (random: () => number = Math.random): string => `panel-${Array.from({ length: 10 }, () => 'abcdefghijkmnpqrstuvwxyz23456789'[Math.floor(random() * 32)]).join('')}`;

/** What is wrong with an id that somebody typed, or null. The server has the same rules. */
export function wrongId(id: string, known: readonly string[]): string | null {
  if (!/^[A-Za-z0-9._:@-]{0,64}$/.test(id)) return t('At most 64 letters, digits or . _ : @ -, without spaces');
  return known.includes(id) ? t('There is a tenant with this ID already') : null;
}

// eslint-disable-next-line no-control-regex
export const isName = (name: string): boolean => name.trim().length > 0 && name.trim().length <= 200 && !/[\u0000-\u001f\u007f]/.test(name.trim());

/** Opens the panel of a tenant without asking for the key, because that is in it. */
export const loginLink = (base: string, key: string): string => `${base}/login?key=${encodeURIComponent(key)}&next=/panel`;
