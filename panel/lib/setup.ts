// What only the page "Set up" of Bloodstat knows, and not its API: the key, and the tokens of other apps that it takes too.
// Both are in the HTML of that page, in ../../src/pages.blood.

const LETTERS: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" };
/** HTML writes some letters in another way. */
export const plain = (html: string): string => html.replace(/&(amp|lt|gt|quot|#39);/g, (_, name: string) => LETTERS[name]!);

export function readSetup(html: string): { key: string | null; tokens: string[] } {
  const key = /Authorization: Bearer ([^"&<\s]+)/.exec(html);
  return { key: key ? plain(key[1]!) : null, tokens: [...html.matchAll(/name="forget" value="([^"]*)"/g)].map((m) => plain(m[1]!)) };
}

/** Two lines to change in an app that has PostHog's library. */
export const changeCode = (token: string, address: string): string => `posthog.init('${token}', {
  api_host: '${address}',
  defaults: '2025-11-30',
})`;

/** For a website without it. */
export const tagCode = (token: string, address: string): string => `<script src="${address}/static/array.js"></script>
<script>
  posthog.init('${token}', { api_host: '${address}', defaults: '2025-11-30' })
</script>`;

export const agentCode = (address: string, key: string): string => `claude mcp add --transport http bloodstat ${address}/mcp --header "Authorization: Bearer ${key}"`;
