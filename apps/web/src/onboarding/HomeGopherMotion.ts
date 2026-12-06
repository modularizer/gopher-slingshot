/** Finite tap reactions and cursor tracking for the homepage's small mascot stage. */
import { Box3, Mesh, MeshStandardMaterial, SphereGeometry, Vector3 } from "three";
import type { GopherModel } from "../gopher/gopherModel";

const acts = ["shuffle", "lick", "twirl"] as const;
const durations = { shuffle: 1_050, lick: 675, twirl: 880 };
const TAU = 2 * Math.PI;

type Point = { x: number; y: number };

function follow(from: number, to: number): number {
  return Math.abs(from - to) < 0.01 ? to : from + (to - from) * 0.35;
}

export function mountHomePlay(host: HTMLElement, wake: () => void) {
  let next = 0;
  let act: (typeof acts)[number] | undefined;
  let began: number | undefined;
  let look: Point = { x: 0, y: 0 };
  let target: Point = look;

  let tap: Point | undefined;
  let recenter = false;

  function point(event: PointerEvent): Point {
    const bounds = host.getBoundingClientRect();
    const clamp = (value: number) => Math.max(-1, Math.min(1, value));
    return {
      x: clamp(((event.clientX - bounds.left) / Math.max(1, bounds.width)) * 2 - 1),
      y: clamp(1 - ((event.clientY - bounds.top) / Math.max(1, bounds.height)) * 2),
    };
  }

  function track(event: PointerEvent): void {
    if (event.pointerType !== "mouse") return;
    target = point(event);
    wake();
  }

  function touch(event: PointerEvent): void {
    if (event.pointerType !== "mouse") tap = point(event);
  }

  function center(): void {
    target = { x: 0, y: 0 };
    wake();
  }

  function leave(event: PointerEvent): void {
    if (event.pointerType === "mouse") center();
  }

  function play(): void {
    act = acts[next++ % acts.length];
    began = undefined;
    recenter = tap !== undefined;
    if (tap) target = tap;
    tap = undefined;
    wake();
  }

  function publish(): void {
    const reaction = act ?? "idle";
    if (host.dataset.reaction !== reaction) host.dataset.reaction = reaction;
  }

  function finish(): void {
    act = undefined;
    if (recenter) center();
  }

  host.addEventListener("pointermove", track);
  host.addEventListener("pointerdown", touch);
  host.addEventListener("pointerleave", leave);
  host.addEventListener("click", play);

  return {
    pose(
      model: GopherModel,
      now: number,
      tongue: ReturnType<typeof landingTongue> | undefined,
    ): boolean {
      look = { x: follow(look.x, target.x), y: follow(look.y, target.y) };
      model.root.position.set(0, 0, 0);
      model.root.rotation.set(look.y * -0.085, look.x * 0.21, 0);
      model.root.scale.setScalar(1);
      tongue?.show(0, 0);
      if (act) {
        began ??= now;
        const progress = Math.min(1, (now - began) / durations[act]);
        const beat = Math.sin(Math.PI * progress);
        if (act === "shuffle") shuffle(model, progress, beat);
        else if (act === "twirl") twirl(model, progress, beat);
        else lick(model, tongue, look, progress, beat);
        if (progress >= 1) finish();
      }
      publish();
      return act !== undefined || look.x !== target.x || look.y !== target.y;
    },
    dispose(): void {
      host.removeEventListener("pointermove", track);
      host.removeEventListener("pointerdown", touch);
      host.removeEventListener("pointerleave", leave);
      host.removeEventListener("click", play);
      delete host.dataset.reaction;
    },
  };
}

function shuffle(model: GopherModel, progress: number, beat: number): void {
  const step = Math.sin(progress * TAU * 3);
  model.root.position.x = step * beat * 0.095;
  model.root.position.y = Math.abs(step) * beat * 0.08;
  model.root.rotation.z = -step * beat * 0.24;
  model.root.rotation.y += step * beat * 0.32;
}

function twirl(model: GopherModel, progress: number, beat: number): void {
  const smooth = progress ** 2 * (3 - 2 * progress);
  model.root.position.y = beat * 0.12;
  model.root.rotation.y += smooth * TAU;
  model.root.rotation.z = beat * 0.12;
}

function lick(
  model: GopherModel,
  tongue: ReturnType<typeof landingTongue> | undefined,
  look: Point,
  progress: number,
  beat: number,
): void {
  model.root.position.z = beat * 0.12;
  model.root.scale.setScalar(1 + beat * 0.12);
  model.root.rotation.x -= beat * 0.08;
  tongue?.show(Math.pow(Math.sin(Math.PI * progress), 1.9), look.x);
}

export function landingTongue(model: GopherModel) {
  const teeth = model.root.getObjectByName("Soft ivory on the paired incisors");
  if (!teeth) return undefined;
  model.root.updateMatrixWorld(true);
  const bounds = new Box3().setFromObject(teeth);
  const lip = model.root.worldToLocal(bounds.getCenter(new Vector3()));
  const front = model.root.worldToLocal(new Vector3(0, bounds.min.y, bounds.max.z));
  const mesh = new Mesh(
    new SphereGeometry(1, 16, 10),
    new MeshStandardMaterial({ color: 0xf36582, roughness: 0.38 }),
  );
  mesh.visible = false;
  model.root.add(mesh);
  return {
    show(extension: number, side: number): void {
      mesh.visible = extension > 0.06;
      mesh.position.set(
        lip.x + side * 0.026 * extension,
        front.y - 0.012 * extension,
        front.z + 0.014 + extension * 0.049,
      );
      mesh.scale.set(0.032 * extension, 0.053 * extension, 0.025);
      mesh.rotation.set(-0.36, 0, side * 0.38);
    },
    dispose(): void {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      mesh.material.dispose();
    },
  };
}
