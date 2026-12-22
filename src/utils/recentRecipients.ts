export interface RecentRecipientItem {
  address: string;
  name?: string;
}

const SECRET_KEY_PATTERN = /^S[A-Z2-7]{50,}$/i;

export function isSecretKeyLike(value: string): boolean {
  return SECRET_KEY_PATTERN.test(value.trim());
}

export function normalizeRecentRecipient(address: string): string | null {
  const trimmed = address.trim();
  if (!trimmed || isSecretKeyLike(trimmed)) return null;
  return trimmed;
}

export function buildRecentRecipients(
  addresses: readonly string[],
  resolveName?: (address: string) => string | undefined
): RecentRecipientItem[] {
  const seen = new Set<string>();
  const items: RecentRecipientItem[] = [];

  for (const raw of addresses) {
    const address = normalizeRecentRecipient(raw);
    if (!address) continue;

    const normalized = address.toUpperCase();
    if (seen.has(normalized)) continue;
    seen.add(normalized);

    const name = resolveName?.(address)?.trim();
    items.push(name ? { address, name } : { address });
  }

  return items;
}
