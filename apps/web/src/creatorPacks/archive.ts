/** Portable, uncompressed creator-pack envelope. Assets remain byte-for-byte intact. */
const magic = "GOPHERPK1";
const envelopeBytes = magic.length + 4;
const maxIndexBytes = 512 * 1024;
const maxFiles = 1072;
export const archiveLimit = 99 * 1024 * 1024;
export const packFileSuffix = ".gopherpack";
const relativePath = /^(?:[a-z0-9][a-z0-9_-]*\/)*[a-z0-9][a-z0-9_-]*\.[a-z0-9]{3,4}$/u;

function isRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function readIndex(table: unknown): { path: string; bytes: number }[] {
  if (!Array.isArray(table) || !table.length || table.length > maxFiles)
    throw Error("Invalid pack file index.");
  return table.map((row: unknown) => {
    if (
      !isRecord(row) ||
      typeof row.path !== "string" ||
      row.path.length > 512 ||
      !relativePath.test(row.path)
    )
      throw Error("Unsafe path in pack file.");
    if (
      typeof row.bytes !== "number" ||
      !Number.isSafeInteger(row.bytes) ||
      row.bytes < 1 ||
      row.bytes > 8 * 1024 * 1024
    )
      throw Error("Invalid asset size in pack file.");
    return { path: row.path, bytes: row.bytes };
  });
}

export function makePackFile(files: ReadonlyMap<string, Blob>): Blob {
  const ordered = [...files.entries()].sort(([a], [b]) => (a < b ? -1 : a === b ? 0 : 1));
  const list = ordered.map(([path, blob]) => ({ path, bytes: blob.size }));
  readIndex(list);
  const index = new TextEncoder().encode(JSON.stringify(list));
  if (index.byteLength > maxIndexBytes) throw Error("Pack file index is too large.");
  const head = new Uint8Array(envelopeBytes);
  head.set(new TextEncoder().encode(magic));
  new DataView(head.buffer).setUint32(magic.length, index.byteLength, true);
  const file = new Blob([head, index, ...ordered.map(([, blob]) => blob)], {
    type: "application/octet-stream",
  });
  if (file.size > archiveLimit) throw Error("Pack file is too large.");
  return file;
}

export async function unpackPackFile(file: Blob): Promise<Map<string, Blob>> {
  if (file.size <= envelopeBytes || file.size > archiveLimit)
    throw Error("Invalid pack file size.");
  const head = await file.slice(0, envelopeBytes).arrayBuffer();
  if (new TextDecoder().decode(head.slice(0, magic.length)) !== magic)
    throw Error("Expected a Gopher pack file (.gopherpack).");
  const indexLength = new DataView(head).getUint32(magic.length, true);
  if (!indexLength || indexLength > maxIndexBytes || envelopeBytes + indexLength >= file.size)
    throw Error("Invalid pack file index.");
  const end = envelopeBytes + indexLength;
  const table: unknown = JSON.parse(await file.slice(envelopeBytes, end).text());
  return takeFiles(file, readIndex(table), end);
}
function takeFiles(
  file: Blob,
  rows: ReturnType<typeof readIndex>,
  start: number,
): Map<string, Blob> {
  let cursor = start;
  const blobs = new Map<string, Blob>();
  for (const { path, bytes } of rows) {
    if (blobs.has(path) || cursor + bytes > file.size)
      throw Error("Invalid or repeated pack file entry.");
    blobs.set(path, file.slice(cursor, cursor + bytes));
    cursor += bytes;
  }
  if (cursor !== file.size) throw Error("Unexpected bytes after pack file.");
  return blobs;
}
