/** Small, rig-scale physical props for play achievements. */
import {
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector3,
} from "three";
import { extraChallenge, medalStrokes } from "../playerProgress/achievementExtras";
import type { AchievementId, OriginalAchievementId } from "../playerProgress/achievements";

const paint = (color: number, metalness = 0.12) =>
  new MeshStandardMaterial({ color, metalness, roughness: 0.35 });

function disk(size: number, color: number, z: number, facets = 32) {
  const mesh = new Mesh(new CylinderGeometry(size, size, 0.023, facets), paint(color, 0.28));
  mesh.rotation.x = Math.PI / 2;
  mesh.position.z = z;
  return mesh;
}

function pin(id: "quiz" | "crew" | "bullseye") {
  const root = new Group();
  root.position.set(0.22, 0.085, 0.59);
  root.rotation.y = 0.19;
  const base = id === "quiz" ? 0x8c336b : id === "crew" ? 0x137179 : 0x98184a;
  const brass = 0xffcf78;
  root.add(
    disk(0.127, brass, 0, id === "crew" ? 6 : 32),
    disk(0.106, base, 0.018, id === "crew" ? 6 : 32),
  );
  if (id === "bullseye") {
    root.add(
      disk(0.079, 0xffd8a5, 0.031),
      disk(0.059, base, 0.045),
      disk(0.033, 0xffd8a5, 0.06),
      disk(0.017, base, 0.075),
    );
  } else if (id === "quiz") {
    const trace = [
      [-0.032, 0.043],
      [-0.015, 0.068],
      [0.034, 0.06],
      [0.042, 0.028],
      [0.007, 0.006],
      [0, -0.019],
    ];
    root.add(
      new Mesh(
        new TubeGeometry(
          new CatmullRomCurve3(trace.map(([x, y]) => new Vector3(x, y, 0.04))),
          20,
          0.011,
          7,
        ),
        paint(brass),
      ),
    );
    const dot = disk(0.012, brass, 0.042);
    dot.position.y = -0.05;
    root.add(dot);
  } else {
    for (const [x, y] of [
      [-0.046, 0.024],
      [0.046, 0.024],
      [0, -0.039],
    ] as const) {
      const rivet = disk(0.023, brass, 0.041, 8);
      rivet.position.set(x, y, 0.041);
      root.add(rivet);
    }
  }
  return root;
}

function gauntlet(precision: boolean) {
  const root = new Group();
  root.position.set(-0.14, -0.225, 0.355);
  root.rotation.z = -0.16;
  const band = paint(precision ? 0x9e3559 : 0x147f97);
  const edge = paint(precision ? 0xffca8c : 0xb5f0f1, 0.42);
  const strap = new Mesh(new TorusGeometry(0.126, 0.044, 10, 26), band);
  strap.rotation.x = Math.PI / 2;
  strap.scale.y = 1.25;
  root.add(strap);
  const plate = new Mesh(new BoxGeometry(0.24, 0.16, 0.057), edge);
  plate.position.z = 0.156;
  root.add(plate);
  if (precision) {
    root.add(
      disk(0.069, 0x173b43, 0.191),
      disk(0.044, 0x7de1c4, 0.201),
      disk(0.015, 0x173b43, 0.213),
    );
  } else {
    for (const x of [-0.056, 0.056]) {
      const tab = disk(0.039, 0x11637e, 0.198, 3);
      tab.position.x = x;
      tab.rotation.y = x > 0 ? Math.PI : 0;
      root.add(tab);
    }
  }
  return root;
}

function headset(radio: boolean) {
  const root = new Group();
  const frame = paint(radio ? 0x39265d : 0x9b3f75, 0.32);
  const gold = paint(radio ? 0xc0a6ff : 0xffc69b, 0.48);
  if (radio) {
    const arc = new Mesh(new TorusGeometry(0.47, 0.029, 9, 36, Math.PI), frame);
    arc.position.set(0, 0.17, -0.075);
    root.add(arc);
    for (const x of [-0.465, 0.465]) {
      const cup = disk(0.136, 0x51436b, -0.06);
      cup.position.set(x, 0.105, -0.06);
      cup.rotation.set(0, 0, Math.PI / 2);
      const shield = disk(0.081, 0xc0a6ff, -0.06);
      shield.position.set(x + Math.sign(x) * 0.02, 0.105, -0.06);
      shield.rotation.copy(cup.rotation);
      root.add(cup, shield);
    }
  } else {
    // Bone-local frames sit in front of the eyes, not over the muzzle.
    const face = new Group();
    face.position.set(0, 0.175, 0.365);
    for (const x of [-0.187, 0.187]) {
      const rim = new Mesh(new TorusGeometry(0.145, 0.022, 9, 32), frame);
      rim.position.x = x;
      rim.scale.y = 0.83;
      face.add(rim);
      const arm = new Mesh(new BoxGeometry(0.038, 0.027, 0.31), frame);
      arm.position.set(Math.sign(x) * 0.33, 0.025, -0.148);
      face.add(arm);
    }
    face.add(new Mesh(new BoxGeometry(0.11, 0.028, 0.031), gold));
    root.add(face);
  }
  return root;
}

function enamelPin(extra: NonNullable<ReturnType<typeof extraChallenge>>) {
  const root = new Group();
  root.position.set(0.22, 0.085, 0.59);
  root.rotation.y = 0.19;
  root.add(disk(0.128, 0xd5a75b, 0, 8), disk(0.106, 0x234737, 0.018, 8));
  if (typeof document === "undefined") return root;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 140;
  const ctx = canvas.getContext("2d");
  if (!ctx) return root;
  ctx.scale(2, 2);
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  ctx.lineWidth = 4;
  ctx.strokeStyle = extra[7];
  ctx.stroke(new Path2D(medalStrokes[extra[6]]));
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const art = new Mesh(
    new PlaneGeometry(0.19, 0.19),
    new MeshStandardMaterial({
      map,
      transparent: true,
      depthWrite: false,
      roughness: 0.4,
      alphaTest: 0.05,
    }),
  );
  art.position.z = 0.032;
  root.add(art);
  return root;
}

export function playGear(id: Exclude<AchievementId, "passport">): Group {
  const extra = extraChallenge(id);
  if (extra) return enamelPin(extra);
  return legacyPlayGear(id as Exclude<OriginalAchievementId, "passport">);
}

function legacyPlayGear(id: Exclude<OriginalAchievementId, "passport">): Group {
  if (id === "radio" || id === "quiz-five") return headset(id === "radio");
  if (id === "both" || id === "precision") return gauntlet(id === "precision");
  return pin(id);
}
