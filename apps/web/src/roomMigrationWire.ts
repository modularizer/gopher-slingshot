/** Transient, bounded lobby migration invitations; these never enter the synced room log. */
import { validRoomCode, readRoute } from "./roomRouting";
import { defaultGame } from "./games";
import { publicRoomId } from "./publicLobby";

export const migrationLifetimeMs = 45_000;
const maxRecipients = 32;
const validId = (value: unknown): value is string =>
  typeof value === "string" && /^[a-z0-9]{8,40}$/i.test(value);

export interface MigrationOffer {
  type: "offer";
  token: string;
  source: string;
  from: string;
  address: string;
  recipients: string[];
  expires: number;
}

export interface MigrationAcceptance {
  type: "accept";
  token: string;
  source: string;
  from: string;
}

export type MigrationFrame = MigrationOffer | MigrationAcceptance;

function allowedMigrationUrl(url: URL, origin: string, base: string): boolean {
  return (
    url.origin === origin &&
    url.pathname.startsWith(base) &&
    !url.hash &&
    !url.searchParams.has("watch")
  );
}

export function migrationDestination(address: string, origin: string, base: string) {
  if (!address.startsWith(base) || address.startsWith("//") || address.length > 4096) return;
  try {
    const url = new URL(address, origin);
    if (!allowedMigrationUrl(url, origin, base)) return;
    const route = readRoute(url, base, () => "PREVIEW");
    if (route.screen !== "room" || route.solo || route.fresh) return;
    return {
      address: url.pathname + url.search,
      code: publicRoomId(route.code, route.game ?? defaultGame),
    };
  } catch {
    return;
  }
}

function isOffer(
  value: Record<string, unknown>,
): value is Record<string, unknown> & MigrationOffer {
  return (
    typeof value.address === "string" &&
    value.address.length <= 4096 &&
    Array.isArray(value.recipients) &&
    value.recipients.length > 0 &&
    value.recipients.length <= maxRecipients &&
    value.recipients.every(validId) &&
    new Set(value.recipients).size === value.recipients.length &&
    typeof value.from === "string" &&
    !value.recipients.includes(value.from) &&
    Number.isSafeInteger(value.expires)
  );
}

export function decodeMigration(value: unknown): MigrationFrame | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  const input: Record<string, unknown> = Object.fromEntries(Object.entries(value));
  if (!validId(input.token) || !validId(input.from) || !validRoomCode(input.source)) return;
  if (input.type === "offer" && isOffer(input))
    return {
      type: "offer",
      token: input.token,
      source: input.source,
      from: input.from,
      address: input.address,
      recipients: input.recipients,
      expires: input.expires,
    };
  if (input.type === "accept")
    return { type: "accept", token: input.token, source: input.source, from: input.from };
  return;
}
