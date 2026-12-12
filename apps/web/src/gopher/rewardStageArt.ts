/** A small museum plinth for the live production avatar, lit as a trophy rather than a swatch. */
import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, RingGeometry } from "three";
import { disposeTurntableArt } from "./disposeTurntableArt";

export function rewardPlinth(accent: number) {
  const root = new Group();
  const base = new MeshStandardMaterial({ color: 0x23392f, roughness: 0.48, metalness: 0.35 });
  const top = new MeshStandardMaterial({ color: 0x456c57, roughness: 0.59, metalness: 0.16 });
  const trim = new MeshStandardMaterial({
    color: accent,
    emissive: accent,
    emissiveIntensity: 0.24,
    roughness: 0.31,
    metalness: 0.55,
  });
  const stack = [
    { r1: 0.41, r2: 0.39, h: 0.045, y: -0.091, paint: base },
    { r1: 0.415, r2: 0.415, h: 0.018, y: -0.062, paint: trim },
    { r1: 0.372, r2: 0.41, h: 0.037, y: -0.033, paint: base },
    { r1: 0.367, r2: 0.37, h: 0.017, y: -0.008, paint: top },
  ];
  for (const { r1, r2, h, y, paint } of stack) {
    const disc = new Mesh(new CylinderGeometry(r1, r2, h, 64), paint);
    disc.position.y = y;
    root.add(disc);
  }
  const engraving = new Mesh(new RingGeometry(0.303, 0.312, 84), trim);
  engraving.rotation.x = -Math.PI / 2;
  engraving.position.y = 0.002;
  root.add(engraving);
  return {
    root,
    tint(color: number): void {
      trim.color.setHex(color);
      trim.emissive.setHex(color);
    },
    dispose: () => {
      disposeTurntableArt(root);
    },
  };
}
