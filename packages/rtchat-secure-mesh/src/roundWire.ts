/** Short inventory requests and application events for the signed-origin score round. */
const requestPrefix = "rtchat-score-fetch/1:";
const pageSize = 32;
export const scorePageSize = pageSize;

export function encodeFetch(
  epoch: string,
  kind: "score" | "receipt",
  missing: readonly string[],
): string {
  return requestPrefix + JSON.stringify([epoch, kind, missing]);
}

export function decodeFetch(
  raw: unknown,
  epoch: string,
): { kind: "score" | "receipt"; seats: string[] } | undefined {
  if (typeof raw !== "string" || raw.length > 1700 || !raw.startsWith(requestPrefix)) return;
  try {
    const row: unknown = JSON.parse(raw.slice(requestPrefix.length));
    return fetchPayload(row, epoch);
  } catch {
    return;
  }
}

function fetchPayload(
  row: unknown,
  epoch: string,
): { kind: "score" | "receipt"; seats: string[] } | undefined {
  if (!Array.isArray(row) || row.length !== 3 || row[0] !== epoch) return;
  const kind: unknown = row[1];
  if (kind !== "score" && kind !== "receipt") return;
  const names: unknown = row[2];
  if (!Array.isArray(names) || names.length < 1 || names.length > pageSize) return;
  return names.every(
    (name): name is string => typeof name === "string" && /^[a-zA-Z0-9_-]{1,32}$/u.test(name),
  )
    ? { kind, seats: [...new Set(names)] }
    : undefined;
}

export function unpackScore(payload: string): readonly ["score" | "receipt", string] | undefined {
  try {
    const pair: unknown = JSON.parse(payload);
    if (!Array.isArray(pair) || pair.length !== 2) return;
    const kind: unknown = pair[0];
    const content: unknown = pair[1];
    if ((kind === "score" || kind === "receipt") && typeof content === "string")
      return [kind, content];
    return;
  } catch {
    return;
  }
}
