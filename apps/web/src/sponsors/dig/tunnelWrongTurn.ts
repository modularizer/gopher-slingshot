/** A roadside sign in the tunnel flips in Jerry's wake, giving advice far too late. */
import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  type BufferGeometry,
  type Material,
  type Vector3,
} from "three";

function signFace(first: string, second: string, background: string): CanvasTexture | undefined {
  if (typeof document === "undefined") return;
  const canvas = document.createElement("canvas");
  canvas.width = 384;
  canvas.height = 192;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, 384, 192);
  ctx.strokeStyle = "#fff0c2";
  ctx.lineWidth = 7;
  ctx.strokeRect(11, 11, 362, 170);
  ctx.fillStyle = "#fff0c2";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "900 69px system-ui, sans-serif";
  ctx.fillText(first, 192, 66);
  ctx.fillText(second, 192, 129);
  const texture = new CanvasTexture(canvas);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

export function createTunnelWrongTurn(parent: Group) {
  const root = new Group();
  root.name = "Tunnel wrong-turn sign";
  root.visible = false;
  const spinner = new Group();
  spinner.name = "Tunnel sign swivel";
  spinner.position.y = 1.03;
  const allocated: Array<BufferGeometry | Material | CanvasTexture> = [];
  function add(
    group: Group,
    geometry: BufferGeometry,
    material: Material,
    x: number,
    y: number,
    z: number,
  ) {
    allocated.push(geometry, material);
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    group.add(mesh);
    return mesh;
  }
  const timber = (color: number) => new MeshStandardMaterial({ color, roughness: 0.89 });
  add(root, new BoxGeometry(0.77, 0.13, 0.55), timber(0x503224), 0, 0.05, 0);
  add(root, new BoxGeometry(0.15, 1.57, 0.16), timber(0x845436), 0, 0.72, 0);
  add(root, new CylinderGeometry(0.14, 0.14, 0.12, 10), timber(0x303d43), 0, 1.23, 0);
  add(spinner, new BoxGeometry(1.4, 0.71, 0.09), timber(0x403227), 0, 0, 0);

  function addPlate(front: boolean): void {
    const color = front ? "#17786a" : "#b94a28";
    const map = front ? signFace("FAST", "LANE", color) : signFace("WRONG", "TURN", color);
    if (map) allocated.push(map);
    const material = new MeshBasicMaterial({
      color: map ? 0xffffff : color,
      map: map ?? null,
      toneMapped: false,
    });
    const face = add(
      spinner,
      new PlaneGeometry(1.33, 0.65),
      material,
      0,
      0,
      front ? 0.049 : -0.049,
    );
    if (!front) face.rotation.y = Math.PI;
  }
  addPlate(true);
  addPlate(false);
  root.add(spinner);
  parent.add(root);
  let disposed = false;

  return {
    update(relativeSeconds: number, anchor: Vector3, direction: Vector3): void {
      root.visible = !disposed && relativeSeconds >= -0.87 && relativeSeconds <= 1.19;
      if (!root.visible) return;
      // Tuck the sign beyond the rider on the visible wall side of the cutaway.
      root.position.set(anchor.x - 0.72, anchor.y - 0.48, anchor.z + 0.05);
      const progress = Math.max(0, Math.min(1, (relativeSeconds - 0.04) / 0.38));
      const flip = progress * progress * (3 - 2 * progress);
      const ring = Math.max(0, relativeSeconds - 0.41);
      const spring = 0.3 * Math.sin(ring * 23) * Math.exp(-ring * 5);
      spinner.rotation.y = Math.PI * (0.5 + flip) + Math.atan2(direction.x, -direction.z) + spring;
      spinner.rotation.z = Math.sin(progress * Math.PI) * 0.13;
    },
    dispose(): void {
      if (disposed) return;
      disposed = true;
      root.removeFromParent();
      for (const resource of allocated) resource.dispose();
    },
  };
}
