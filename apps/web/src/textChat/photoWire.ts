/** Ordered room-photo chunks with hard limits before reconstructing any JPEG. */
import { maxPhotoBase64, photoHeader, verifiedChatPhoto } from "./chatPhoto";
import { cleanChatText, maxChatLength, type ChatLine } from "./textWire";

export const photoPrefix = "GSI1:";
const chunkSize = 8_000;
const maxChunks = Math.ceil(maxPhotoBase64 / chunkSize);
const maxPending = 4;
const receiveTimeoutMs = 15_000;

interface PhotoChunk {
  id: string;
  index: number;
  total: number;
  data: string;
  text: string;
}

function validIndex(index: unknown, total: unknown): index is number {
  return (
    typeof index === "number" &&
    typeof total === "number" &&
    Number.isInteger(index) &&
    Number.isInteger(total) &&
    index >= 0 &&
    total <= maxChunks &&
    index < total
  );
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return;
  return Object.fromEntries(Object.entries(value));
}
function isBase64Chunk(value: unknown): value is string {
  return (
    typeof value === "string" && value.length <= chunkSize && /^[a-z0-9+/]+={0,2}$/iu.test(value)
  );
}
function parsePhoto(value: unknown): PhotoChunk | undefined {
  const record = asRecord(value);
  if (!record) return;
  const { id, index, total, data, text } = record;
  if (typeof id !== "string" || !/^[a-f0-9]{24}$/u.test(id)) return;
  if (!validIndex(index, total) || typeof total !== "number") return;
  if (!isBase64Chunk(data)) return;
  if (typeof text !== "string" || text.length > maxChatLength) return;
  return { id, index, total, data, text: cleanChatText(text) };
}

export function readPhotoChunk(frame: string): PhotoChunk | undefined {
  if (frame.length > chunkSize + 1700 || !frame.startsWith(photoPrefix)) return;
  try {
    return parsePhoto(JSON.parse(frame.slice(photoPrefix.length)));
  } catch {
    return undefined;
  }
}

export function encodePhotoChunks(line: ChatLine): string[] {
  if (!line.photo?.startsWith(photoHeader)) return [];
  const data = line.photo.slice(photoHeader.length);
  if (data.length > maxPhotoBase64 || !data.length) return [];
  const total = Math.ceil(data.length / chunkSize);
  return Array.from(
    { length: total },
    (_, index) =>
      photoPrefix +
      JSON.stringify({
        id: line.id,
        index,
        total,
        data: data.slice(index * chunkSize, (index + 1) * chunkSize),
        text: index === 0 ? line.text : "",
      }),
  );
}

interface PartialPhoto {
  first: PhotoChunk;
  chunks: string[];
  expires: number;
}

export class PendingChatPhotos {
  private readonly pending = new Map<string, PartialPhoto>();

  receive(peer: string, frame: string, now: number): ChatLine | undefined {
    const chunk = readPhotoChunk(frame);
    if (!chunk) return;
    this.expire(now);
    if (chunk.index === 0) this.begin(peer, chunk, now);
    const current = this.pending.get(peer);
    if (
      !current ||
      chunk.id !== current.first.id ||
      chunk.total !== current.first.total ||
      chunk.index !== current.chunks.length
    )
      return;
    current.chunks.push(chunk.data);
    if (current.chunks.length !== chunk.total) return;
    this.pending.delete(peer);
    const photo = verifiedChatPhoto(current.chunks.join(""));
    return photo ? { id: chunk.id, text: current.first.text, photo } : undefined;
  }

  private expire(now: number): void {
    for (const [key, partial] of this.pending) if (partial.expires <= now) this.pending.delete(key);
  }

  private begin(peer: string, first: PhotoChunk, now: number): void {
    if (this.pending.has(peer) || this.pending.size >= maxPending) return;
    this.pending.set(peer, { first, chunks: [], expires: now + receiveTimeoutMs });
  }
}
