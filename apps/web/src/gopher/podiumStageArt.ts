/** Shared stage, award blocks, materials and lighting for results podium renderers. */
import {
  AmbientLight,
  BoxGeometry,
  CanvasTexture,
  CircleGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type Scene,
  type BufferGeometry,
  type Material,
} from "three";
import { marks, type PodiumEntrant } from "./podiumChoreography";

const metal = [0xc69238, 0x82a5b6, 0xb97556];
const lit = [0xffe08b, 0xc4edff, 0xffc7a3];
function numberTexture(value: number): CanvasTexture | null {
  const canvas = document.createElement("canvas");
  canvas.width = 192;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.fillStyle = "#13272b";
  ctx.beginPath();
  ctx.roundRect(30, 30, 132, 132, 33);
  ctx.fill();
  ctx.lineWidth = 5;
  ctx.strokeStyle = "#fff2c2";
  ctx.stroke();
  ctx.fillStyle = "#fff2c2";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 92px sans-serif";
  ctx.fillText(value.toString(), 96, 102);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}
export function stageArt(scene: Scene, after: readonly PodiumEntrant[]) {
  const staticArt = new Group();
  scene.add(staticArt);
  const cleanups: (() => void)[] = [];
  function piece(
    geometry: BufferGeometry,
    material: Material,
    x: number,
    y: number,
    z: number,
  ): Mesh {
    const result = new Mesh(geometry, material);
    result.position.set(x, y, z);
    staticArt.add(result);
    cleanups.push(() => {
      geometry.dispose();
      material.dispose();
    });
    return result;
  }
  piece(
    new CylinderGeometry(2.5, 2.57, 0.16, 96),
    new MeshStandardMaterial({ color: 0x25474c, roughness: 0.83 }),
    0,
    0,
    0.21,
  );
  piece(
    new CylinderGeometry(2.54, 2.55, 0.034, 96),
    new MeshBasicMaterial({ color: 0x42777c }),
    0,
    -0.045,
    0.21,
  );
  marks.forEach(([x, y, z], slot) => {
    const winner = after[slot];
    if (!winner) return;
    const shine = lit[slot] ?? 0xffdd96;
    const body = metal[slot] ?? 0x999999;
    piece(
      new BoxGeometry(1.13, y - 0.06, 1.07),
      new MeshStandardMaterial({
        color: body,
        roughness: 0.57,
        metalness: 0.34,
      }),
      x,
      y / 2 + 0.03,
      z,
    );
    piece(
      new BoxGeometry(1.19, 0.1, 1.13),
      new MeshStandardMaterial({
        color: body,
        roughness: 0.46,
        metalness: 0.32,
      }),
      x,
      y - 0.05,
      z,
    );
    piece(
      new BoxGeometry(1.16, 0.024, 1.09),
      new MeshBasicMaterial({ color: shine }),
      x,
      y - 0.105,
      z,
    );
    piece(
      new BoxGeometry(1.15, 0.065, 1.1),
      new MeshStandardMaterial({ color: 0x153034, roughness: 0.61 }),
      x,
      0.105,
      z,
    );
    const badge = numberTexture(winner.place);
    if (badge) {
      piece(
        new PlaneGeometry(0.56, 0.56),
        new MeshBasicMaterial({
          map: badge,
          transparent: true,
          depthWrite: false,
        }),
        x,
        y * 0.52 + 0.035,
        z + 0.546,
      );
      cleanups.push(() => {
        badge.dispose();
      });
    }
    const shadow = piece(
      new CircleGeometry(0.31, 24),
      new MeshBasicMaterial({
        color: 0x19261f,
        transparent: true,
        opacity: 0.2,
        depthWrite: false,
      }),
      x,
      y + 0.007,
      z,
    );
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.y = 0.65;
  });
  const key = new DirectionalLight(0xffe2b9, 2.25);
  const rim = new DirectionalLight(0x88e6ff, 2.6);
  key.position.set(-3, 6, 5);
  rim.position.set(1.3, 4, -4);
  scene.add(new AmbientLight(0xffefdc, 1.02), key, rim);
  return () => {
    cleanups.forEach((dispose) => {
      dispose();
    });
  };
}
