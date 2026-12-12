/** Handmade Robin Hood costume and stamped point coins, fitted to the shared Classic gopher rig. */
import {
  ConeGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
} from "three";
import { robinHoodWardrobe } from "./robinHoodWardrobe";

const color = (value: number, roughness = 0.82, metalness = 0) =>
  new MeshStandardMaterial({ color: value, roughness, metalness });

export function robinHoodSet(coinCount: number) {
  const root = new Group();
  const { costume, hat } = robinHoodWardrobe();
  const copper = color(0xd3842e, 0.45, 0.24);
  const crimson = color(0xa22b24);
  const gold = color(0xffb839, 0.28, 0.62);
  const visibleGold = new TorusGeometry(0.095, 0.013, 8, 22);

  const purse = new Group();
  const canvas = color(0xaa763a);
  const bag = new Mesh(new SphereGeometry(1, 22, 16), canvas);
  bag.scale.set(0.2, 0.21, 0.144);
  const neck = new Mesh(new ConeGeometry(0.116, 0.17, 16), canvas);
  neck.rotation.z = Math.PI;
  neck.position.y = 0.17;
  const cord = new Mesh(new TorusGeometry(0.065, 0.018, 8, 20), crimson);
  cord.rotation.x = Math.PI / 2;
  cord.position.y = 0.131;
  purse.add(bag, neck, cord);
  root.add(purse);

  const coins = Array.from({ length: coinCount }, () => {
    const coin = new Group();
    const disk = new Mesh(new CylinderGeometry(0.099, 0.099, 0.026, 24), gold);
    disk.rotation.x = Math.PI / 2;
    const rim = new Mesh(visibleGold, copper);
    rim.position.z = 0.014;
    const acorn = new Mesh(new SphereGeometry(0.038, 12, 8), copper);
    acorn.scale.y = 1.25;
    acorn.position.z = 0.012;
    coin.add(disk, rim, acorn);
    root.add(coin);
    return coin;
  });
  return { root, costume, hat, purse, coins };
}
