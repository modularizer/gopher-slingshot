/** On-demand fitting-room prop and short poses on the production animation rig. */
import {
  CylinderGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  TorusGeometry,
  type Scene,
} from "three";
import { disposeTurntableArt } from "./disposeTurntableArt";
import type { GopherModel } from "./gopherModel";
import { wardrobeFrame, type WardrobeMove, type WardrobeSlot } from "./wardrobeChoreography";

function wardrobeProps(scene: Scene) {
  const art = new Group();
  const token = new Group();
  const brass = new MeshStandardMaterial({ color: 0xffdc83, metalness: 0.57, roughness: 0.26 });
  const enamel = new MeshStandardMaterial({
    color: 0xb8ec88,
    emissive: 0x456e3c,
    emissiveIntensity: 0.3,
    roughness: 0.25,
  });
  const medal = new Mesh(new CylinderGeometry(0.084, 0.084, 0.023, 8), brass);
  medal.rotation.x = Math.PI / 2;
  const face = new Mesh(new CylinderGeometry(0.067, 0.067, 0.025, 8), enamel);
  face.rotation.x = Math.PI / 2;
  const insignia = new Mesh(new TorusGeometry(0.036, 0.005, 7, 24), brass);
  insignia.position.z = 0.016;
  token.add(medal, face, insignia);
  token.visible = false;
  art.add(token);
  const sparks = Array.from({ length: 7 }, (_, i) => {
    const spark = new Mesh(new IcosahedronGeometry(0.025, 0), brass);
    spark.rotation.z = i * 2;
    spark.scale.y = 1.65;
    spark.visible = false;
    art.add(spark);
    return spark;
  });
  scene.add(art);
  return { art, token, sparks, enamel };
}

export function mountWardrobeTricks({
  scene,
  model,
  target,
  paint,
  accent,
  slot,
  cue,
}: {
  scene: Scene;
  model: GopherModel;
  target: HTMLCanvasElement;
  paint: () => void;
  accent: () => number;
  slot: () => WardrobeSlot;
  cue: () => void;
}) {
  const { art, token, sparks, enamel } = wardrobeProps(scene);
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  let raf = 0;
  let turn = 0;
  let touch: { id: number; x: number; y: number } | undefined;
  function rest() {
    model.pose("Idle", 0);
    model.root.rotation.y = 0;
    model.root.position.y = 0;
    token.visible = false;
    sparks.forEach((spark) => {
      spark.visible = false;
    });
    paint();
  }
  function run(move: WardrobeMove) {
    cancelAnimationFrame(raf);
    target.dataset.wardrobeMove = move;
    if (reduced.matches || document.hidden) {
      if (move === "toss") cue();
      rest();
      target.dataset.wardrobeMotion = "still";
      return;
    }
    const start = performance.now();
    const chosenSlot = slot();
    let prior = -Infinity;
    let rang = false;
    enamel.color.setHex(accent());
    enamel.emissive.setHex(accent());
    target.dataset.wardrobeMotion = "moving";
    const render = (now: number): void => {
      if (document.hidden) {
        rest();
        target.dataset.wardrobeMotion = "still";
        return;
      }
      const pose = wardrobeFrame(move, now - start, chosenSlot);
      if (now - prior >= 31 || pose.done) {
        prior = now;
        model.pose(pose.clip, pose.progress);
        model.root.position.y = pose.y;
        model.root.rotation.y = pose.yaw;
        token.visible = pose.token.visible;
        token.position.set(pose.token.x, pose.token.y, 0.27);
        token.rotation.y = pose.token.spin;
        token.scale.setScalar(pose.token.size);
        sparks.forEach((spark, i) => {
          const orbit = i * ((Math.PI * 2) / sparks.length);
          const flare = pose.sparkle;
          spark.visible = flare > 0.01;
          spark.position.set(
            Math.cos(orbit) * (0.22 + flare * 0.28),
            0.34 + i * 0.07 + flare * 0.18,
            Math.sin(orbit) * 0.4,
          );
          spark.scale.set(flare, flare * 2, flare);
        });
        if (pose.caught && !rang) {
          rang = true;
          cue();
        }
        if (pose.done) {
          rest();
          target.dataset.wardrobeMotion = "still";
        } else paint();
      }
      if (!pose.done) raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);
  }
  function trick() {
    run(++turn % 2 ? "toss" : "twirl");
  }
  function pointerDown(event: PointerEvent) {
    if (event.isPrimary && event.button === 0)
      touch = { id: event.pointerId, x: event.clientX, y: event.clientY };
  }
  function pointerUp(event: PointerEvent) {
    const point = touch;
    touch = undefined;
    if (
      point?.id === event.pointerId &&
      Math.hypot(event.clientX - point.x, event.clientY - point.y) < 8
    )
      trick();
  }
  function cancelPointer(): void {
    touch = undefined;
  }
  function key(event: KeyboardEvent) {
    if (event.repeat || (event.key !== "Enter" && event.key !== " ")) return;
    event.preventDefault();
    trick();
  }
  target.addEventListener("pointerdown", pointerDown);
  target.addEventListener("pointerup", pointerUp);
  target.addEventListener("pointercancel", cancelPointer);
  target.addEventListener("keydown", key);
  return {
    run,
    dispose() {
      cancelAnimationFrame(raf);
      target.removeEventListener("pointerdown", pointerDown);
      target.removeEventListener("pointerup", pointerUp);
      target.removeEventListener("pointercancel", cancelPointer);
      target.removeEventListener("keydown", key);
      scene.remove(art);
      disposeTurntableArt(art);
    },
  };
}
