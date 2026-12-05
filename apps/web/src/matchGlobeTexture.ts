/** A small offline globe texture derived from the game’s NOAA relief grid. */
import { CanvasTexture } from "three";
import { terrainProvider } from "./terrain";

function terrainColor(latitude: number, longitude: number): number[] {
  const at = terrainProvider.elevationMetersAt(latitude, longitude);
  const blend = Math.max(0, Math.min(1, at / (at >= 0 ? 4200 : -6300)));
  const ice = Math.max(0, (Math.abs(latitude) - 64) / 26) * (at >= 0 ? 1 : 0.25);
  const pigment =
    at >= 0
      ? [67 + 56 * blend, 144 + 23 * blend, 112 + 17 * blend]
      : [19 - 6 * blend, 68 - 19 * blend, 90 - 19 * blend];
  return pigment.map((color, channel) => color + ((channel === 2 ? 211 : 220) - color) * ice);
}
const texWidth = 720;
const texHeight = 360;
let basemap: HTMLCanvasElement | undefined;
export function earthTexture(): CanvasTexture {
  if (basemap) return new CanvasTexture(basemap);
  const bitmap = document.createElement("canvas");
  bitmap.width = texWidth;
  bitmap.height = texHeight;
  const ctx = bitmap.getContext("2d");
  if (!ctx) throw new Error("Globe texture is unavailable");
  const image = ctx.createImageData(texWidth, texHeight);
  for (let row = 0; row < texHeight; row++) {
    const latitude = 90 - (row + 0.5) / 2;
    for (let col = 0; col < texWidth; col++) {
      const longitude = (col + 0.5) / 2 - 180;
      const green = terrainColor(latitude, longitude);
      const offset = (row * texWidth + col) * 4;
      for (let channel = 0; channel < 3; channel++) {
        const color = green[channel] ?? 0;
        image.data[offset + channel] = color;
      }
      image.data[offset + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  ctx.strokeStyle = "#c3f0db24";
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x < texWidth; x += 60) {
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, texHeight);
  }
  for (let y = 60; y < texHeight; y += 60) {
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(texWidth, y + 0.5);
  }
  ctx.stroke();
  basemap = bitmap;
  return new CanvasTexture(bitmap);
}
