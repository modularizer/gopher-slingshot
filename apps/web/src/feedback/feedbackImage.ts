/** Re-encode an explicitly chosen screenshot as a small, new JPEG with no source metadata. */
import type { FeedbackScreenshot } from "./feedbackReceiver";

const sourceLimit = 15 * 1024 * 1024;
const imageTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
const encodes = [
  [1440, 0.86],
  [1150, 0.72],
  [800, 0.6],
  [540, 0.48],
] as const;

function jpeg(canvas: HTMLCanvasElement, quality: number): Promise<Blob | undefined> {
  return new Promise((resolve) => {
    canvas.toBlob(
      (blob) => {
        resolve(blob?.type === "image/jpeg" ? blob : undefined);
      },
      "image/jpeg",
      quality,
    );
  });
}

async function encode(img: HTMLImageElement, maximum: number): Promise<Blob | undefined> {
  const canvas = document.createElement("canvas");
  const graphics = canvas.getContext("2d", { alpha: false });
  if (!graphics) return;
  for (const [bound, quality] of encodes) {
    const ratio = Math.min(1, bound / Math.max(img.naturalWidth, img.naturalHeight));
    canvas.width = Math.max(1, Math.round(img.naturalWidth * ratio));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * ratio));
    graphics.fillStyle = "#ffffff";
    graphics.fillRect(0, 0, canvas.width, canvas.height);
    graphics.drawImage(img, 0, 0, canvas.width, canvas.height);
    const blob = await jpeg(canvas, quality);
    if (blob && blob.size <= maximum) return blob;
  }
  return undefined;
}

async function base64(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let binary = "";
  // Bound arguments so the largest permitted attachment cannot overflow the stack.
  for (let offset = 0; offset < bytes.length; offset += 16_384)
    binary += String.fromCharCode(...bytes.subarray(offset, offset + 16_384));
  return btoa(binary);
}

export async function prepareFeedbackImage(
  file: File,
  maximum: number,
): Promise<FeedbackScreenshot> {
  if (!imageTypes.has(file.type) || file.size > sourceLimit || file.size === 0)
    throw new Error("Choose a PNG, JPEG, or WebP screenshot under 15 MB.");
  const objectUrl = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = objectUrl;
    try {
      await image.decode();
    } catch {
      throw new Error("Couldn’t open that screenshot. Try a different image.");
    }
    if (image.naturalWidth * image.naturalHeight > 40_000_000)
      throw new Error("That screenshot is too large to preview. Crop it and try again.");
    const cleaned = await encode(image, maximum);
    if (!cleaned) throw new Error("That screenshot won’t fit. Crop it and try again.");
    return { mime: "image/jpeg", data: await base64(cleaned) };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
