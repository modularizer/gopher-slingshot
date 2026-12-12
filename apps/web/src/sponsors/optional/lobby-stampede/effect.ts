/** Silly tabletop rubber stamp and a synchronized squash / paper / spring-back cycle. */
import {
  CylinderGeometry,
  Euler,
  Quaternion,
  Group,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  MeshBasicMaterial,
  RingGeometry,
  type Object3D,
  SphereGeometry,
  TorusGeometry,
} from "three";
import type { GopherModel } from "../../../gopher/gopherModel";
import { disposeTurntableArt } from "../../../gopher/disposeTurntableArt";

import { audioPrefs, entranceCue, warmAudio } from "../../../audio/gameAudio";
import { setCaption } from "../../../audio/gameAudioCaptions";

const ease = MathUtils.smoothstep;
export const stampSeconds = 9.0;

function buildStamp() {
  const root = new Group();
  const rubber = new MeshStandardMaterial({ color: 0x702e42, roughness: 0.72 });
  const lacquer = new MeshStandardMaterial({ color: 0xd04d31, roughness: 0.35 });
  const brass = new MeshStandardMaterial({ color: 0xffba64, roughness: 0.32, metalness: 0.38 });
  function disc(a: number, b: number, h: number, y: number, mat: MeshStandardMaterial) {
    const mesh = new Mesh(new CylinderGeometry(a, b, h, 64), mat);
    mesh.position.y = y;
    root.add(mesh);
  }
  disc(3.15, 3.25, 0.23, 0.115, rubber);
  disc(3.29, 3.15, 0.17, 0.31, lacquer);
  disc(2.96, 3.29, 0.34, 0.55, lacquer);
  disc(0.83, 1.4, 0.38, 0.87, brass);
  disc(0.43, 0.64, 0.73, 1.4, rubber);
  for (const [r, y] of [
    [3.27, 0.375],
    [3.03, 0.67],
    [0.61, 1.1],
    [0.54, 1.3],
    [0.47, 1.54],
  ] as const) {
    const rim = new Mesh(new TorusGeometry(r, 0.038, 8, 64), brass);
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = y;
    root.add(rim);
  }
  const knob = new Mesh(new SphereGeometry(1, 26, 16), lacquer);
  knob.scale.set(1.08, 0.38, 0.68);
  knob.position.y = 1.96;
  root.add(knob);
  root.scale.set(1.12, 1, 1.12);
  return root;
}

function prepare(root: Object3D, index: number, total: number, model?: GopherModel, live = false) {
  const scale = root.scale.clone(),
    rotation = root.quaternion.clone(),
    pos = root.position.clone();
  const world = root.getWorldQuaternion(new Quaternion());
  const yaw = new Euler().setFromQuaternion(world, "YXZ").y;
  const angle = live ? yaw : (index / total) * 2 * Math.PI;
  return {
    draw(t: number): void {
      model?.pose("Idle", (index * 0.13 + t * 0.16) % 1);
      const recoil = ease(t, 1.35 + (index % 4) * 0.04, 1.89) * (1 - ease(t, 1.98, 2.21));
      const press = ease(t, 2.05, 2.23) * (1 - ease(t, 2.48, 2.87));
      const recover = 6.62 + (index % 11) * 0.086;
      const paper = ease(t, 2.2, 2.49) * (1 - ease(t, recover, recover + 0.23));
      const hop = Math.sin(Math.PI * ease(t, recover, recover + 0.49));
      const twist = ease(t, 3.75, 4.5) * Math.PI * 2 * (index === 0 ? 1 : 0);
      root.scale.set(
        scale.x * (1 + 0.32 * press + 0.09 * hop),
        scale.y * (1 - 0.975 * press - 0.16 * recoil + 0.09 * hop),
        scale.z * (1 - 0.982 * paper + 0.19 * hop),
      );
      root.position.copy(pos);
      root.position.y += hop * 0.12;
      root.quaternion.copy(rotation);
      const wave = ease(t, 3.29, 3.75) * (1 - ease(t, 6.0, 6.4));
      root.rotateY(
        paper * (-angle + twist + Math.sin(t * 4.8 + index * 0.31) * (0.17 + wave * 0.37)),
      );
      root.rotateZ(paper * Math.sin(t * 8 + index * 1.2) * 0.064);
    },
    restore(): void {
      root.scale.copy(scale);
      root.position.copy(pos);
      root.quaternion.copy(rotation);
      model?.pose("Idle", 0.15);
    },
  };
}

function stampAudio() {
  warmAudio(["lobby_stampede"]);
  let stopSound: (() => void) | undefined;
  let previousTime = 0;
  let captioned = false;
  return {
    draw(t: number): void {
      if (previousTime < 1.58 && t >= 1.58 && t < 2.9)
        stopSound = entranceCue("lobby_stampede", 0.59, t - 1.58);
      if (audioPrefs().subtitles) {
        const caption =
          previousTime < 4.33 && t >= 4.33
            ? "Help me, I’m flat!"
            : previousTime < 2.75 && t >= 2.75
              ? "Oh no, oh no!"
              : undefined;
        if (caption) {
          setCaption(caption);
          captioned = true;
        }
      }
      previousTime = t;
    },
    dispose(): void {
      stopSound?.();
      if (captioned) setCaption("");
    },
  };
}

export function lobbyStampAct(
  stage: Object3D,
  models: readonly GopherModel[],
  silhouettes?: readonly Object3D[],
) {
  const stamp = buildStamp();
  const actors = models.map((model, i) =>
    prepare(model.root, i, models.length, model, silhouettes !== undefined),
  );
  for (const [i, silhouette] of (silhouettes ?? []).entries())
    actors.push(prepare(silhouette, models.length + i, models.length, undefined, true));
  const ripple = new Mesh(
    new RingGeometry(0.985, 1, 64),
    new MeshBasicMaterial({
      color: 0xffbd63,
      transparent: true,
      depthWrite: false,
    }),
  );
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.y = 0.22;
  stage.add(stamp, ripple);
  const sound = stampAudio();
  return {
    draw(t: number): void {
      sound.draw(t);
      const approach = ease(t, 0.65, 1.88),
        hit = ease(t, 1.96, 2.23);
      const lift = ease(t, 2.36, 3.02),
        exit = ease(t, 2.65, 3.66);
      stamp.visible = t > 0.65 && t < 3.66;
      stamp.position.set(
        0.07 * Math.sin(t * 17) * approach * (1 - hit) + exit * 0.6,
        4.7 - 2.88 * approach - 1.57 * hit + 2.02 * lift + 2.87 * exit,
        0,
      );
      stamp.rotation.z = -0.1 * (1 - approach) + 0.07 * exit;
      const outward = ease(t, 2.225, 2.73);
      ripple.visible = outward > 0 && outward < 1;
      ripple.scale.setScalar(3.2 + 1.3 * outward);
      ripple.material.opacity = (1 - outward) * 0.82;
      for (const actor of actors) actor.draw(t);
    },
    dispose(): void {
      sound.dispose();
      for (const actor of actors) actor.restore();
      stage.remove(stamp, ripple);
      ripple.geometry.dispose();
      ripple.material.dispose();
      disposeTurntableArt(stamp);
    },
  };
}
