/** Bound the uncompressed size of a 360° texture, not just its downloaded bytes. */
export async function panoramaBitmap(input: Blob | HTMLCanvasElement): Promise<ImageBitmap> {
  const image = await createImageBitmap(input, { imageOrientation: "flipY" });
  const width = matchMedia("(pointer: coarse)").matches ? 2048 : 4096;
  if (image.width <= width) return image;
  try {
    return await createImageBitmap(image, { resizeWidth: width, resizeQuality: "medium" });
  } finally {
    image.close();
  }
}
