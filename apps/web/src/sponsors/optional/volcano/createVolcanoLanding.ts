/** Optional shared-renderer cut: Jerry drops below the rim before a harmless eruption. */
import {
  DirectionalLight,
  FogExp2,
  HemisphereLight,
  InstancedMesh,
  BufferGeometry,
  Material,
  Mesh,
  type PerspectiveCamera,
  PointLight,
  Scene,
  Vector3,
} from "three";
import type { GopherModel } from "../../../gopher/gopherModel";
import { apexActing } from "../../apex/apexActing";
import { buildCaldera } from "./caldera";
import { buildPlume } from "./craterPlume";

const duration = 7.4;
function smooth(a: number, b: number, value: number): number {
  const t = Math.max(0, Math.min(1, (value - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

function borrowActor(actor: GopherModel) {
  let restore: (() => void) | undefined;
  return {
    mount(scene: Scene): void {
      if (restore) return;
      const root = actor.root;
      const parent = root.parent;
      const position = root.position.clone();
      const quaternion = root.quaternion.clone();
      const scale = root.scale.clone();
      const visible = root.visible;
      scene.add(root);
      restore = () => {
        if (parent) parent.add(root);
        else root.removeFromParent();
        root.position.copy(position);
        root.quaternion.copy(quaternion);
        root.scale.copy(scale);
        root.visible = visible;
      };
    },
    restore(): void {
      restore?.();
      restore = undefined;
    },
  };
}

/** Borrows the caller's rig only during update(), and never owns its renderer or assets. */
export function createVolcanoLanding(actor: GopherModel) {
  const scene = new Scene();
  scene.fog = new FogExp2("#8f7283", 0.02);
  const land = buildCaldera();
  const plume = buildPlume();
  const acting = apexActing(actor.root);
  const actorAt = actor.root.position;
  scene.add(land.root, plume.root);
  const borrow = borrowActor(actor);
  scene.add(new HemisphereLight("#c7d3fb", "#65424d", 2.05));
  const dusk = new DirectionalLight("#ffbd91", 2.65);
  dusk.position.set(-12, 8.7, -5.6);
  scene.add(dusk);
  const fill = new DirectionalLight("#9cadfc", 1.32);
  fill.position.set(2, 4.7, 9.3);
  scene.add(fill);
  const heat = new PointLight("#ff6929", 34, 17, 1.38);
  const flare = new PointLight("#ffa246", 6, 18, 1.65);
  heat.position.set(0.25, -3.88, 0.1);
  flare.position.set(0, 0.8, -0.3);
  scene.add(heat, flare);
  const aim = new Vector3(),
    headTarget = new Vector3(),
    grip = new Vector3();

  return {
    scene,
    duration,
    update(seconds: number, camera: PerspectiveCamera): void {
      borrow.mount(scene);
      const t = Math.max(0, Math.min(duration, seconds));
      const approach = smooth(0, 1.79, t);
      const rise = Math.max(0, t - 3.48);
      const puff = smooth(2.35, 3.52, t) * (1 - smooth(3.75, 5.25, t));
      heat.intensity = 52 + 18 * Math.sin(t * 6.3) + 155 * puff;
      flare.intensity = 80 * smooth(3.4, 3.72, t) * (1 - smooth(3.79, 4.85, t));
      land.melt(t, puff);
      plume.update(t, puff);
      actor.root.visible = t < 1.81 || t > 3.56;
      if (t < 2) {
        actorAt.set(
          -3.9 + 4.04 * approach,
          7.1 - 12.5 * (0.34 * approach + 0.66 * approach ** 2),
          0.38 - 0.88 * approach,
        );
        actor.pose("Airplane", 0.19 + 0.55 * approach);
        actor.root.rotation.set(
          0.67 + 0.76 * approach,
          0.48 + 0.51 * approach,
          -0.38 - 1.26 * approach,
        );
        acting.mouth(0.21);
      } else if (t > 3.56) {
        const y = -4.69 + rise * 19.1 - rise * rise * 4.13;
        const stretch = smooth(3.57, 4.14, t) * (1 - smooth(4.28, 4.84, t));
        const drift = smooth(4.35, 6.85, t);
        actorAt.set(0.1 - rise * 0.92, y, 0.27 + 0.5 * rise);
        actor.pose(
          "Idle",
          (0.24 + rise * 0.24) % 1,
          undefined,
          Math.max(0, 1 - Math.abs(t - 5.72) / 0.085),
        );
        actor.root.rotation.set(
          -0.67 * stretch + 0.12 * drift,
          0.2 + 0.26 * drift,
          -0.39 * stretch + 0.11 * Math.sin(rise * 4),
        );
        actor.root.scale.set(1 - stretch * 0.05, 1 + stretch * 0.11, 1 - stretch * 0.05);
        acting.left(
          grip.copy(actorAt).add(new Vector3(-0.62, 0.93 + 0.21 * stretch, 0.12)),
          0.74 * stretch,
        );
        acting.right(
          grip.copy(actorAt).add(new Vector3(0.58, 0.86 + 0.2 * stretch, 0.18)),
          0.8 * stretch + 0.48 * drift,
        );
        const compose = smooth(4.8, 5.75, t);
        const wave = smooth(5.65, 5.99, t) * (1 - smooth(6.54, 7.11, t));
        acting.left(
          grip.copy(actorAt).add(new Vector3(-0.61, 0.91 + 0.12 * Math.sin(t * 17), 0.17)),
          wave * 0.71,
        );
        acting.look(headTarget.copy(camera.position), 0.51 * compose);
        acting.mouth(0.28 * stretch + 0.08 * drift);
      }
      if (t < 3.57) actor.root.scale.setScalar(1);

      const dive = smooth(0.02, 2.1, t),
        peek = smooth(2.02, 3.4, t);
      const kick = smooth(3.61, 4.72, t),
        focus = smooth(4.8, 6.1, t);
      if (t < 3.68) {
        camera.position.set(
          9.5 - 4.9 * dive - 0.7 * peek,
          11.5 - 1.7 * dive - 0.45 * peek,
          15.8 - 7.8 * dive - 0.7 * peek,
        );
        aim.set(-0.94 + dive * 0.94, 2.8 - 4.68 * dive - 0.43 * peek, -0.25);
      } else {
        const close = smooth(4.43, 5.77, t);
        camera.position.set(3.9 - kick * 2.4, 9.35 + kick * 1.4, 7.3 + kick * 2.3);
        const flightCamera = new Vector3(actorAt.x + 0.87, actorAt.y + 1.7, actorAt.z + 3.8);
        camera.position.lerp(flightCamera, close);
        aim.set(-0.2 - 1.35 * kick, -2.31 + 14.1 * kick, -0.25);
        aim.lerp(actorAt.clone().add(new Vector3(0, 0.58, 0)), close * 0.99);
      }
      const snap = smooth(3.51, 3.64, t) * (1 - smooth(3.67, 4.07, t));
      camera.position.y += snap * 0.13 * Math.sin(t * 63);
      camera.position.x += snap * 0.13 * Math.cos(t * 48);
      camera.near = 0.07;
      camera.far = 138;
      camera.fov = 44 - 4.6 * dive + 3.1 * kick + focus * 2.1;
      camera.lookAt(aim);
      camera.updateProjectionMatrix();
    },
    dispose(): void {
      borrow.restore();
      plume.dispose();
      land.root.traverse((o) => {
        if (!(o instanceof Mesh)) return;
        if (o.geometry instanceof BufferGeometry) o.geometry.dispose();
        for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
          if (m instanceof Material) m.dispose();
        }
        if (o instanceof InstancedMesh) o.dispose();
      });
    },
  };
}
