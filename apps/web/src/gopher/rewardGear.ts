/** Physical trophy meshes fitted to the same production skeleton used for gameplay. */
import {
  BoxGeometry,
  CatmullRomCurve3,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  PropertyBinding,
  Shape,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type Object3D,
} from "three";
import { playGear } from "./challengeGear";
import { gearSlot, outfitItems, type Outfit, type RewardId } from "../playerProgress/rewards";
import { disposeTurntableArt } from "./disposeTurntableArt";

const metal = (color: number) =>
  new MeshStandardMaterial({ color, metalness: 0.58, roughness: 0.29 });
const enamel = (color: number) =>
  new MeshStandardMaterial({ color, metalness: 0.13, roughness: 0.35 });

function horizontalRing(
  root: Group,
  radius: number,
  tube: number,
  y: number,
  paint: MeshStandardMaterial,
) {
  const ring = new Mesh(new TorusGeometry(radius, tube, 10, 48), paint);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = y;
  root.add(ring);
}

function crown(jade: boolean): Group {
  const root = new Group();
  const gold = metal(jade ? 0xd2a761 : 0xffcc56);
  const jewel = enamel(jade ? 0x32ab91 : 0x176eae);
  const band = new Mesh(new CylinderGeometry(0.42, 0.39, 0.092, 48, 1, true), gold);
  root.add(band);
  horizontalRing(root, 0.39, 0.021, -0.043, gold);
  horizontalRing(root, 0.42, 0.015, 0.044, gold);
  for (let i = 0; i < (jade ? 6 : 8); i++) {
    const theta = (i * Math.PI * 2) / (jade ? 6 : 8);
    const tip = i === 0 ? 0.223 : i % 2 ? 0.125 : 0.17;
    const point = new Shape();
    point.moveTo(-0.121, 0);
    point.quadraticCurveTo(-0.059, 0.042, 0, tip);
    point.quadraticCurveTo(0.061, 0.052, 0.121, 0);
    point.lineTo(-0.121, 0);
    const set = new Group();
    set.position.set(0.401 * Math.sin(theta), 0.016, 0.401 * Math.cos(theta));
    set.rotation.y = theta;
    const tine = new Mesh(
      new ExtrudeGeometry(point, {
        depth: 0.025,
        bevelSize: 0.01,
        bevelThickness: 0.01,
        bevelSegments: 2,
        steps: 1,
      }),
      gold,
    );
    tine.rotation.x = -0.23;
    const gem = new Mesh(new IcosahedronGeometry(i === 0 ? 0.047 : 0.032, 0), jewel);
    gem.position.set(0, 0.06, 0.049);
    gem.scale.set(0.82, 1.15, 0.53);
    set.add(tine, gem);
    root.add(set);
  }
  root.position.set(0, 0.437, -0.13);
  return root;
}

function medallion(watch: boolean): Group {
  const root = new Group();
  const gold = metal(0xc99244);
  const field = enamel(watch ? 0x203643 : 0x246b56);
  const glow = enamel(0xf7dfac);
  const radius = watch ? 0.137 : 0.087;
  const plate = new Mesh(new CylinderGeometry(radius, radius, 0.041, 32), gold);
  plate.rotation.x = Math.PI / 2;
  const inset = new Mesh(new CylinderGeometry(radius * 0.85, radius * 0.9, 0.018, 32), field);
  inset.rotation.x = Math.PI / 2;
  inset.position.z = 0.026;
  root.add(plate, inset);
  const star = new Shape();
  for (let i = 0; i < 8; i++) {
    const theta = (i * Math.PI) / 4;
    const r = radius * (i % 2 === 0 ? 0.66 : 0.18);
    if (i === 0) star.moveTo(r, 0);
    else star.lineTo(r * Math.cos(theta), r * Math.sin(theta));
  }
  star.closePath();
  const needle = new Mesh(new ExtrudeGeometry(star, { depth: 0.005, bevelEnabled: false }), glow);
  needle.position.z = 0.04;
  needle.rotation.z = watch ? 0.29 : 0;
  root.add(needle);
  if (watch) {
    const strap = new Mesh(
      new TorusGeometry(0.113, 0.034, 10, 28),
      new MeshStandardMaterial({ color: 0x603526, roughness: 0.83 }),
    );
    strap.rotation.x = Math.PI / 2;
    strap.position.z = -0.095;
    strap.scale.set(1.02, 1, 1.4);
    root.add(strap);
    const winder = new Mesh(new BoxGeometry(0.035, 0.049, 0.027), gold);
    winder.position.x = 0.13;
    root.add(winder);
    root.position.set(-0.03, -0.182, 0.291);
    root.rotation.x = 0.38;
  } else {
    root.position.set(0.218, 0.042, 0.551);
    root.rotation.y = 0.18;
  }
  return root;
}

function sash(passport = false): Group {
  const root = new Group();
  const fabric = new MeshStandardMaterial({
    color: passport ? 0x167e55 : 0x3355a6,
    roughness: 0.78,
  });
  const braid = metal(0xe8b653);
  const points = [
    new Vector3(-0.42, 0.31, 0.36),
    new Vector3(-0.28, 0.18, 0.57),
    new Vector3(-0.075, -0.025, 0.656),
    new Vector3(0.18, -0.225, 0.629),
    new Vector3(0.42, -0.408, 0.448),
  ];
  function ribbon(offset: number, radius: number, paint: MeshStandardMaterial) {
    const path = new CatmullRomCurve3(
      points.map((p) => p.clone().add(new Vector3(offset * 0.73, offset * 0.68, 0.001))),
    );
    const geometry = new TubeGeometry(path, 27, radius, 12);
    const pos = geometry.attributes.position;
    if (pos) {
      for (let i = 0; i < pos.count; i++) {
        const center = path.getPointAt(Math.floor(i / 13) / 27);
        pos.setZ(i, center.z + (pos.getZ(i) - center.z) * 0.27);
      }
      geometry.computeVertexNormals();
    }
    root.add(new Mesh(geometry, paint));
  }
  ribbon(0, 0.079, fabric);
  ribbon(0.065, 0.011, braid);
  ribbon(-0.065, 0.011, braid);
  const clasp = medallion(false);
  clasp.position.set(-0.075, -0.026, 0.688);
  clasp.rotation.y = 0;
  root.add(clasp);
  return root;
}

function animatedBone(root: Object3D, name: string): Object3D | undefined {
  return root.getObjectByName(PropertyBinding.sanitizeNodeName(name)) ?? root.getObjectByName(name);
}

/** Create the exact wearable mesh used in the fitting room and on the rig. */
export function rewardMesh(id: RewardId): Group {
  if (id === "distance-crown" || id === "jade-circlet") return crown(id === "jade-circlet");
  if (id === "wayfinder-sash" || id === "passport") return sash(id === "passport");
  if (id === "veteran-watch" || id === "trail-pin") return medallion(id === "veteran-watch");
  return playGear(id);
}

/** Attach to the animated head, paw or chest, without replacing the costume mesh. */
export function attachReward(root: Object3D, id: RewardId): () => void {
  const slot = gearSlot(id);
  const boneName = slot === "head" ? "Head" : slot === "paw" ? "Forearm.L" : "Chest";
  const bone = animatedBone(root, boneName);
  if (!bone) return () => undefined;
  const gear = rewardMesh(id);
  gear.name = id;
  bone.add(gear);
  return () => {
    gear.removeFromParent();
    disposeTurntableArt(gear);
  };
}

export function attachOutfit(root: Object3D, outfit: Outfit): () => void {
  const remove = outfitItems(outfit).map((id) => attachReward(root, id));
  return () => {
    for (const detach of remove) detach();
  };
}
