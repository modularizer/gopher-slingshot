/** Restored four-actor extended Cloudburst staging on actual turntable figures. */
import {
  Group,
  InstancedMesh,
  MathUtils,
  MeshBasicMaterial,
  Object3D,
  SphereGeometry,
  Vector3,
} from "three";
import type { GopherModel } from "../../../gopher/gopherModel";
import { disposeTurntableArt } from "../../../gopher/disposeTurntableArt";
import type { LobbyCast } from "../../lobby/idleLobbyCameos";
import { apexActing } from "../../apex/apexActing";
import { colanderProp, umbrellaProp } from "./rainGagProps";
import { rainCloud, reflectiveStomp, stompAt } from "./rainWeather";

const ease = MathUtils.smoothstep;
export const rainGagSeconds = 12.45;

function dripHeight(p: number, jets: boolean, brim: boolean): number {
  if (brim) return 0.57 - p * p * 0.84;
  return jets ? 0.18 - 0.57 * p : 0.72 - 0.62 * p;
}

function wetDrops(parent: Group, count: number, brim = false) {
  const drops = new InstancedMesh(
    new SphereGeometry(1, 6, 4),
    new MeshBasicMaterial({ color: 0xbbe9ff, transparent: true, opacity: 0.91, depthWrite: false }),
    count,
  );
  const point = new Object3D();
  drops.frustumCulled = false;
  parent.add(drops);
  return (t: number, wet: number, jets: boolean): void => {
    drops.visible = wet > 0.006;
    if (!drops.visible) return;
    for (let i = 0; i < count; i++) {
      const p = (i * 0.233 + t * (jets ? 1.7 : 0.64)) % 1;
      const angle = i * 2.39996;
      const radius = brim ? 0.44 + p * 0.068 : (i % 5) * 0.035 + 0.034;
      const x = Math.cos(angle) * radius + (jets ? p * 0.09 : 0);
      const z = Math.sin(angle) * radius + (brim ? 0 : jets ? 0.085 : 0.205);
      const y = dripHeight(p, jets, brim);
      const size = (0.009 + (i % 3) * 0.003) * wet;
      point.position.set(x, y, z);
      point.scale.set(size, size * (jets ? 5.3 : 2.5), size);
      point.updateMatrix();
      drops.setMatrixAt(i, point.matrix);
    }
    drops.instanceMatrix.needsUpdate = true;
  };
}

function putProps(model: GopherModel, child: Group) {
  model.root.add(child);
  const baseRotation = model.root.quaternion.clone();
  const basePosition = model.root.position.clone();
  return {
    reset(t: number, blink?: number): void {
      model.pose("Idle", (0.13 + t * 0.16) % 1, undefined, blink);
      model.root.quaternion.copy(baseRotation);
      model.root.position.copy(basePosition);
    },
    dispose: (): void => {
      model.root.quaternion.copy(baseRotation);
      model.root.position.copy(basePosition);
      model.pose("Idle", 0.15);
      child.removeFromParent();
      child.traverse((mesh) => {
        if (mesh instanceof InstancedMesh) mesh.dispose();
      });
      disposeTurntableArt(child);
    },
  };
}
function umbrellaActor(model: GopherModel) {
  const cup = umbrellaProp();
  const scene = putProps(model, cup.root);
  const runoff = wetDrops(cup.root, 25, true);
  const acting = apexActing(model.root);
  const aim = new Vector3();
  const head = model.root.getObjectByName("Head");
  return {
    draw(t: number): void {
      scene.reset(t);
      const reach = ease(t, 1.01, 1.9) * (1 - ease(t, 11.02, 12.23));
      cup.root.visible = reach > 0.015;
      if (!cup.root.visible) return;
      const snap = ease(t, 1.53, 1.95) * (1 - ease(t, 11.23, 11.72));
      const bounce = Math.sin(t * 18) * ease(t, 1.63, 1.91) * (1 - ease(t, 1.95, 2.28));
      cup.root.position.set(0.306, 0.43 + 0.16 * reach, 0.21);
      cup.root.rotation.set(0.11, 0.27, 0.26 + bounce * 0.078);
      cup.root.scale.setScalar(reach);
      cup.canopy.scale.set(0.11 + 0.89 * snap, 0.96 + bounce * 0.14, 0.11 + 0.89 * snap);
      acting.right(cup.root.localToWorld(aim.set(0.01, 0.06, -0.012)), reach);
      runoff(t * 1.6, snap * ease(t, 1.86, 3.45) * (1 - ease(t, 9.76, 11.56)), false);
      head?.rotateX(-0.1 * snap);
      acting.mouth(0.045 * snap);
      model.expressSulk(0);
    },
    dispose: scene.dispose,
  };
}
function frankActor(model: GopherModel) {
  const colander = colanderProp();
  const scene = putProps(model, colander);
  const jets = wetDrops(colander, 45);
  const acting = apexActing(model.root);
  const grip = new Vector3();
  const head = model.root.getObjectByName("Head");
  return {
    draw(t: number): void {
      const blink = t > 4.18 && t < 4.48 ? (t - 4.18) / 0.3 : undefined;
      scene.reset(t, blink);
      const show = ease(t, 2.42, 2.94) * (1 - ease(t, 6.14, 6.59));
      const lift = ease(t, 2.71, 3.48) * (1 - ease(t, 4.99, 5.74));
      const fail = ease(t, 4.01, 4.59) * (1 - ease(t, 5.71, 6.72));
      const inspect = ease(t, 4.83, 5.49) * (1 - ease(t, 5.84, 6.29));
      const shake = Math.sin(t * 21) * inspect;
      colander.visible = show > 0.005;
      if (!colander.visible) return;
      colander.scale.setScalar(show);
      colander.position.set(0.26 * (1 - lift), 0.43 + lift * 0.46, 0.16 + 0.035 * fail);
      colander.rotation.set(
        0.15 * fail - inspect * 0.94,
        0.14 + inspect * 0.85,
        0.28 * fail + 0.22 * shake,
      );
      acting.right(colander.localToWorld(grip.set(0.23, -0.01, 0.022)), show);
      acting.left(colander.localToWorld(grip.set(-0.21, -0.016, 0.015)), show * lift);
      model.root.rotateX(-0.12 * fail);
      head?.rotateX(-0.16 * lift - 0.12 * fail + 0.26 * inspect);
      head?.rotateZ(Math.sin(t * 8) * 0.1 * fail);
      acting.mouth(fail * 0.28);
      model.expressSulk(0);
      const streams = ease(t, 3.52, 3.78) * (1 - ease(t, 4.99, 5.63));
      jets(t, streams, true);
    },
    dispose: scene.dispose,
  };
}
function soakedActor(model: GopherModel) {
  const layer = new Group();
  const scene = putProps(model, layer);
  const runoff = wetDrops(layer, 23);
  return {
    draw(t: number): void {
      const droop = ease(t, 5.54, 9.79) * (1 - ease(t, 11.1, 12.32));
      const blink = t > 1.1 && t < 1.36 ? (t - 1.1) / 0.26 : undefined;
      scene.reset(t, blink);
      model.expressSulk(droop * 0.91);
      model.root.rotateZ(-droop * 0.17 - droop * Math.sin(t * 21) * 0.038);
      runoff(t, droop, false);
    },
    dispose: scene.dispose,
  };
}
function hoppingActor(model: GopherModel) {
  const scene = putProps(model, new Group());
  return {
    draw(t: number): void {
      scene.reset(t);
      const jumping = ease(t, 6.64, stompAt);
      const rebound = ease(t, stompAt, 8.37);
      const hop = 0.35 * Math.sin(Math.PI * jumping) + 0.096 * Math.sin(Math.PI * rebound);
      const step = ease(t, 6.84, stompAt) * (1 - ease(t, 9.34, 10.32));
      model.root.position.y += hop;
      model.root.position.z += 0.19 * step;
      model.root.rotateX(0.25 * Math.sin(Math.PI * jumping) - 0.18 * Math.sin(Math.PI * rebound));
      model.root.getObjectByName("Head")?.rotateX(-0.14 * step);
      model.expressSulk(0);
    },
    dispose: scene.dispose,
  };
}
export interface RainActors {
  umbrella: GopherModel;
  frank: GopherModel;
  soaked: GopherModel;
  stomp: GopherModel;
}
export function lobbyRainGag(stage: Group, actors: RainActors, reflection = true) {
  const cloud = rainCloud(stage);
  const center = actors.stomp.root.localToWorld(new Vector3(0.055, 0.008, 0.24));
  stage.worldToLocal(center);
  const puddle = reflectiveStomp(stage, center, reflection);
  const actions = [
    umbrellaActor(actors.umbrella),
    frankActor(actors.frank),
    soakedActor(actors.soaked),
    hoppingActor(actors.stomp),
    cloud,
    puddle,
  ];
  return {
    draw(t: number): void {
      for (const action of actions) action.draw(t);
    },
    dispose(): void {
      for (const action of actions) action.dispose();
    },
  };
}

/** Attach weather only when the wardrobe already has enough room-ready actors. */
export function mountLiveCloudburst(cast: LobbyCast, star: GopherModel) {
  const { pitActor: stomp, pilot: frank } = cast;
  if (!stomp || !frank || !cast.stage.parent) return undefined;
  const spare = cast.actors.filter((model) => model !== stomp && model !== frank && model !== star);
  const soaked = spare.find((model) => model === cast.viking) ?? spare[0];
  if (!soaked) return undefined;
  const stage = new Group();
  cast.stage.parent.add(stage);
  const reflected = !matchMedia("(pointer: coarse)").matches;
  const act = lobbyRainGag(stage, { umbrella: star, frank, soaked, stomp }, reflected);
  return {
    seconds: rainGagSeconds,
    draw(time: number): void {
      act.draw(time);
    },
    dispose(): void {
      act.dispose();
      stage.removeFromParent();
    },
  };
}
