/** Normalize local photos into bounded, metadata-free JPEGs and check incoming JPEG dimensions. */
export const photoHeader = "data:image/jpeg;base64,";
export const maxPhotoSide = 640;
export const maxPhotoBase64 = 64_000;
const sourceLimitBytes = 12 * 1024 * 1024;
const sourcePixelLimit = 40_000_000;
const sourceJpegHeaderBytes = 256 * 1024;

function isJpeg(bytes: Uint8Array): boolean {
  return bytes[0] === 0xff && bytes[1] === 0xd8;
}

function isFrameMarker(marker: number | undefined): boolean {
  return marker === 0xc0 || marker === 0xc1 || marker === 0xc2;
}

function jpegSize(bytes: Uint8Array): { width: number; height: number } | undefined {
  if (!isJpeg(bytes)) return;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;
  while (offset + 9 <= bytes.length && bytes[offset] === 0xff) {
    const marker = bytes[offset + 1];
    const length = view.getUint16(offset + 2);
    if (length < 2 || marker === 0xda || marker === 0xd9) return;
    if (isFrameMarker(marker)) {
      if (length < 8) return;
      return { width: view.getUint16(offset + 7), height: view.getUint16(offset + 5) };
    }
    offset += length + 2;
  }
  return undefined;
}

function sourceSize(bytes: Uint8Array): { width: number; height: number } | undefined {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (bytes.length >= 24 && view.getUint32(0) === 0x89504e47 && view.getUint32(4) === 0x0d0a1a0a)
    return { width: view.getUint32(16), height: view.getUint32(20) };
  return jpegSize(bytes);
}

function validDimensions(
  size: { width: number; height: number } | undefined,
  limit: number,
): boolean {
  return Boolean(size && size.width > 0 && size.height > 0 && size.width * size.height <= limit);
}

export function verifiedChatPhoto(base64: string): string | undefined {
  if (base64.length > maxPhotoBase64 || !/^[a-z0-9+/]+={0,2}$/iu.test(base64)) return;
  try {
    const decoded = atob(base64);
    const size = jpegSize(Uint8Array.from(decoded.slice(0, 4096), (char) => char.charCodeAt(0)));
    if (
      size &&
      validDimensions(size, maxPhotoSide ** 2) &&
      Math.max(size.width, size.height) <= maxPhotoSide &&
      decoded.endsWith("\xff\xd9")
    ) {
      return photoHeader + base64;
    }
  } catch {
    return undefined;
  }
  return undefined;
}

export async function prepareChatPhoto(file: File): Promise<string> {
  if (file.size > sourceLimitBytes) throw new Error("Choose a photo under 12 MB.");
  const header = new Uint8Array(await file.slice(0, sourceJpegHeaderBytes).arrayBuffer());
  if (!validDimensions(sourceSize(header), sourcePixelLimit))
    throw new Error("Choose a JPEG or PNG photo under 40 megapixels.");
  const bitmap = await createImageBitmap(file);
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d", { alpha: false });
    if (!context) throw new Error("This browser can’t prepare chat photos.");
    return compressPhoto(bitmap, canvas, context);
  } finally {
    bitmap.close();
  }
}

function compressPhoto(
  bitmap: ImageBitmap,
  canvas: HTMLCanvasElement,
  context: CanvasRenderingContext2D,
): string {
  for (const side of [maxPhotoSide, 512, 384, 272]) {
    const ratio = Math.min(1, side / Math.max(bitmap.width, bitmap.height));
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    context.fillStyle = "#f0f6ec";
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const candidate = canvas.toDataURL("image/jpeg", 0.73);
    if (
      candidate.startsWith(photoHeader) &&
      candidate.length <= maxPhotoBase64 + photoHeader.length
    )
      return candidate;
  }
  throw new Error("That photo couldn’t be made small enough to send.");
}
