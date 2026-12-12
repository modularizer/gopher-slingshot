/** Bounded part admission and local pack availability for room transport. */
import { packEnabled, savedPacks } from "./library";
import { packChunk, type PackFrame, type PackOffer } from "./roomWire";

type Part = Extract<PackFrame, { t: "part" }>;
export function acceptedPart(
  t: { job: { peer: string; offer: PackOffer }; offset: number },
  frame: Part,
  peer: string,
) {
  const { offer } = t.job;
  if (
    t.job.peer !== peer ||
    offer.token !== frame.token ||
    t.offset !== frame.at ||
    !("bytes" in offer.source)
  )
    return;
  const data = atob(frame.data);
  if (data.length !== Math.min(packChunk, offer.source.bytes - t.offset)) return;
  return { bytes: Uint8Array.from(data, (c) => c.charCodeAt(0)), total: offer.source.bytes };
}

export async function pruneDisabledPacks<T extends { original?: string }>(
  outgoing: Map<string, T>,
): Promise<void> {
  try {
    const available = new Set((await savedPacks()).filter(packEnabled).map(({ hash }) => hash));
    for (const [token, row] of outgoing)
      if (row.original && !available.has(row.original)) outgoing.delete(token);
  } catch {
    /* A transient storage failure needn't cancel the room. */
  }
}
