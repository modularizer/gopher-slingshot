/** The built-in flight fallback: Jerry gets out his map only to find he's holding it upside down. */
import {
  CanvasTexture,
  DoubleSide,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
  type PerspectiveCamera,
  type Scene,
} from "three";
import { fade } from "../../gopher/cinematicFlight";
import type { GopherModel } from "../../gopher/gopherModel";
import { apexActing } from "./apexActing";

function sketchMap(): CanvasTexture | undefined {
  if (typeof document === "undefined") return;
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 288;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = "#fff5cc";
  ctx.fillRect(0, 0, 384, 288);
  ctx.fillStyle = "#82c7b2";
  ctx.fillRect(20, 20, 344, 248);
  ctx.fillStyle = "#e4e7a6";
  ctx.beginPath();
  ctx.moveTo(32, 124);
  for (const [x, y] of [
    [83, 55],
    [152, 63],
    [170, 107],
    [249, 84],
    [312, 117],
    [332, 207],
    [260, 232],
    [206, 190],
    [153, 222],
    [90, 184],
  ])
    ctx.lineTo(x ?? 0, y ?? 0);
  ctx.fill();
  ctx.strokeStyle = "#8c3729";
  ctx.lineWidth = 8;
  ctx.setLineDash([14, 9]);
  ctx.beginPath();
  ctx.moveTo(90, 151);
  ctx.bezierCurveTo(154, 218, 173, 80, 267, 166);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.font = "bold 44px sans-serif";
  ctx.fillStyle = "#742921";
  ctx.fillText("✕", 261, 181);
  ctx.font = "bold 25px sans-serif";
  ctx.fillStyle = "#24453c";
  ctx.fillText("THIS WAY UP", 104, 253);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createPocketMap(gopher: GopherModel, scene: Scene, at: Vector3) {
  const map = sketchMap();
  const geom = new PlaneGeometry(0.46, 0.345);
  const paint = new MeshBasicMaterial({ map: map ?? null, color: "#fff8da", side: DoubleSide });
  const sheet = new Mesh(geom, paint);
  sheet.name = "Jerry’s upside-down pocket map";
  scene.add(sheet);
  const acting = apexActing(gopher.root);
  const left = new Vector3(),
    right = new Vector3(),
    focus = new Vector3();
  return {
    hide(): void {
      sheet.visible = false;
    },
    update(t: number, camera: PerspectiveCamera, weight: number): void {
      const unfold = fade(0.1, 0.48, t);
      const flip = fade(0.85, 1.36, t);
      const escaped = fade(1.77, 2.51, t);
      const reach = (1 - escaped) * unfold * weight;
      gopher.pose("Idle", 0.28 + 0.04 * Math.sin(t * 4), undefined, 0.21 * unfold);
      gopher.root.position.copy(at);
      gopher.root.rotation.set(-0.09, -0.06, -0.1 * Math.sin(t * 2.7));
      sheet.visible = unfold > 0.015 && escaped < 0.96;
      sheet.position.copy(at);
      sheet.position.x += 0.36 + 0.59 * escaped;
      sheet.position.y += 0.41 + 0.1 * unfold + 0.77 * escaped;
      sheet.position.z += 0.33 + 0.21 * escaped;
      sheet.rotation.set(
        -0.25 + escaped,
        0.06 + escaped * 1.43,
        Math.PI * (1 - flip) + 2.1 * escaped,
      );
      sheet.scale.setScalar(0.4 + 0.6 * unfold);
      left.set(-0.21, -0.03, -0.02).applyQuaternion(sheet.quaternion).add(sheet.position);
      right.set(0.21, -0.03, -0.02).applyQuaternion(sheet.quaternion).add(sheet.position);
      acting.left(left, reach);
      acting.right(right, reach);
      acting.look(sheet.position, 0.72 * unfold);
      acting.mouth(0.34 * escaped);
      focus.copy(at);
      focus.x += 0.14 + 0.24 * escaped;
      focus.y += 0.57 + 0.17 * escaped;
      camera.position.copy(at);
      camera.position.x += 0.12;
      camera.position.y += 1.0 + 0.22 * escaped;
      camera.position.z += camera.aspect < 0.85 ? 2.64 : 2.15;
      camera.fov = 37;
      camera.lookAt(focus);
    },
    dispose(): void {
      sheet.removeFromParent();
      geom.dispose();
      paint.dispose();
      map?.dispose();
    },
  };
}
