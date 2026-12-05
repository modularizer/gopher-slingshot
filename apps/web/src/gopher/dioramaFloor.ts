/** Small repeatable surface grains and a cheap feathered contact shadow. */
import {
  CanvasTexture,
  CircleGeometry,
  type Group,
  Mesh,
  MeshBasicMaterial,
  RepeatWrapping,
  SRGBColorSpace,
} from "three";

function surfaceCanvas(size: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("Could not create the diorama surface");
  return [canvas, context];
}

export function floorGrain(): CanvasTexture {
  const [canvas, ctx] = surfaceCanvas(256);
  let seed = 343211;
  function unit(): number {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  ctx.fillStyle = "#d6d6d6";
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2400; i++) {
    const light = i % 2 === 0;
    const x = unit() * 256;
    const y = unit() * 256;
    const span = unit() * (i % 5 ? 4 : 12) + 0.45;
    ctx.fillStyle = light ? "rgba(255,255,255,.17)" : "rgba(30,28,25,.14)";
    ctx.beginPath();
    ctx.ellipse(x, y, span, span * 0.45, i * 0.57, 0, Math.PI * 2);
    ctx.fill();
  }
  const tex = new CanvasTexture(canvas);
  tex.colorSpace = SRGBColorSpace;
  tex.wrapS = tex.wrapT = RepeatWrapping;
  tex.repeat.set(3, 3);
  return tex;
}
export function contactShadow(root: Group): () => void {
  const [canvas, ctx] = surfaceCanvas(128);
  const gradient = ctx.createRadialGradient(64, 64, 7, 64, 64, 64);
  gradient.addColorStop(0, "rgba(23,24,28,0.51)");
  gradient.addColorStop(0.38, "rgba(23,24,28,0.37)");
  gradient.addColorStop(1, "rgba(23,24,28,0)");
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 128, 128);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const pad = new Mesh(
    new CircleGeometry(0.85, 36),
    new MeshBasicMaterial({
      map,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  pad.rotation.x = -Math.PI / 2;
  pad.position.set(0, 0.012, 0.05);
  pad.scale.set(1.2, 0.6, 1);
  pad.renderOrder = 2;
  root.add(pad);
  return () => {
    map.dispose();
  };
}
