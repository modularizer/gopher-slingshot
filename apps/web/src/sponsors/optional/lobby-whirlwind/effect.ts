/** Reconstructed tiny wardrobe funnel, pinwheel and one stranded straw hat. */
import {
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  InstancedMesh,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Object3D,
  SphereGeometry,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import type { GopherModel } from "../../../gopher/gopherModel";
import { disposeTurntableArt } from "../../../gopher/disposeTurntableArt";

const ease = MathUtils.smoothstep;
export const tornadoSeconds = 6.15;

function funnelProp() {
  const root = new Group();
  const fog = new MeshBasicMaterial({
    color: 0xc1e3e9,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
  });
  const geometry = new SphereGeometry(1, 7, 4);
  const dustMat = new MeshBasicMaterial({
    color: 0xe6c476,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
  });
  for (const band of [0, 1, 2]) {
    const knots = Array.from({ length: 95 }, (_, i) => {
      const p = i / 94;
      const a = band * 2.1 + p * 43.5;
      const radius = 0.025 + p ** 1.4 * 0.62;
      return new Vector3(Math.cos(a) * radius, 0.03 + p * 1.86, Math.sin(a) * radius);
    });
    const mesh = new Mesh(
      new TubeGeometry(new CatmullRomCurve3(knots), 104, 0.012 + band * 0.002, 5, false),
      fog,
    );
    root.add(mesh);
  }
  const bits = new InstancedMesh(geometry, dustMat, 32);
  const pose = new Object3D();
  bits.frustumCulled = false;
  root.add(bits);
  return {
    root,
    draw(t: number, flow: number): void {
      fog.opacity = 0.79 * flow;
      dustMat.opacity = 0.86 * flow;
      for (let i = 0; i < bits.count; i++) {
        const p = (i / 31 + t * 0.59) % 1;
        const a = i * 2.39996 + t * (5.8 + 3.5 * (1 - p));
        const r = 0.14 + p * 0.61 + 0.09 * Math.sin(i);
        pose.position.set(r * Math.cos(a), p * 1.93, r * Math.sin(a));
        pose.scale.setScalar((0.009 + (i % 4) * 0.0045) * flow);
        pose.updateMatrix();
        bits.setMatrixAt(i, pose.matrix);
      }
      bits.instanceMatrix.needsUpdate = true;
    },
    release(): void {
      bits.dispose();
      root.removeFromParent();
      disposeTurntableArt(root);
    },
  };
}
function strawHat() {
  const hat = new Group();
  const straw = new MeshStandardMaterial({ color: 0xeed088, roughness: 0.82 });
  const ribbon = new MeshStandardMaterial({ color: 0xdf6b5c, roughness: 0.65 });
  const brim = new Mesh(new CylinderGeometry(0.255, 0.27, 0.027, 38), straw);
  const crown = new Mesh(new CylinderGeometry(0.131, 0.164, 0.106, 30), straw);
  crown.position.y = 0.062;
  const ribbonBand = new Mesh(new TorusGeometry(0.161, 0.014, 8, 28), ribbon);
  ribbonBand.rotation.x = -Math.PI / 2;
  ribbonBand.position.y = 0.031;
  hat.add(brim, crown, ribbonBand);
  return hat;
}

export function lobbyTornadoAct(model: GopherModel, table: Object3D, stage: Object3D) {
  const funnel = funnelProp(),
    hat = strawHat();
  const cameraBase = table.rotation.y;
  const pose = model.root.quaternion.clone();
  const location = model.root.position.clone();
  stage.add(funnel.root);
  model.root.add(hat);
  return {
    draw(t: number): void {
      const path = ease(t, 0.25, 2.93);
      const flow = ease(t, 0.03, 0.93) * (1 - ease(t, 2.06, 2.96));
      funnel.root.visible = flow > 0.005;
      funnel.root.position.set(-5.2 + 10.4 * path, 0.12, 2.8 + 0.4 * Math.sin(path * Math.PI));
      funnel.root.rotation.y = t * 10.3;
      funnel.root.scale.setScalar(0.27 + flow * 0.73);
      if (funnel.root.visible) funnel.draw(t, flow);
      const rotations = 2 * Math.PI * 2 * ease(t, 0.68, 2.59);
      const snap = ease(t, 2.43, 2.92) * (1 - ease(t, 2.92, 3.42));
      table.rotation.y = cameraBase + rotations + snap * 0.23;
      const h = ease(t, 2.4, 2.92) * (1 - ease(t, 5.53, 6.13));
      const whirl = Math.sin(Math.PI * ease(t, 2.75, 6.07));
      model.pose("Idle", (t * 0.16 + 0.15) % 1);
      model.root.quaternion.copy(pose);
      model.root.position.copy(location);
      model.root.rotateZ(Math.sin(t * 5.75) * whirl * 0.91);
      model.root.position.y += Math.sin(t * 7.9) * whirl * 0.041;
      hat.visible = h > 0.005;
      hat.scale.setScalar(h);
      hat.position.set(
        Math.sin(t * 9.5) * 0.11 * whirl,
        0.83 + 0.15 * whirl + Math.sin(t * 10.1) * 0.045,
        0.067,
      );
      hat.rotation.set(whirl * 0.92, t * 14.1, Math.sin(t * 7) * 0.24 * whirl);
    },
    dispose(): void {
      table.rotation.y = cameraBase;
      model.root.quaternion.copy(pose);
      model.root.position.copy(location);
      model.pose("Idle", 0.15);
      hat.removeFromParent();
      disposeTurntableArt(hat);
      funnel.release();
    },
  };
}
