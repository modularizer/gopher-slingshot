/** The little 3D beach set: folding canvas chair, parasol, sand, and sunglasses. */
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  TorusGeometry,
  type BufferGeometry,
} from "three";

function put(
  root: Group,
  geometry: BufferGeometry,
  color: number,
  x: number,
  y: number,
  z: number,
) {
  const part = new Mesh(geometry, new MeshStandardMaterial({ color, roughness: 0.72 }));
  part.position.set(x, y, z);
  root.add(part);
  return part;
}

function chair() {
  const root = new Group();
  const canvas = new Group();
  const back = new Group();
  for (const side of [-1, 1]) {
    for (const angle of [-0.54, 0.54]) {
      put(root, new BoxGeometry(0.035, 0.5, 0.039), 0xad692f, side * 0.29, 0.24, 0).rotation.x =
        angle;
    }
    put(root, new BoxGeometry(0.053, 0.032, 0.52), 0xc68343, side * 0.3, 0.45, 0.015);
  }
  for (let i = 0; i < 7; i++) {
    const color = i % 2 ? 0xf8e7a7 : 0x72bca4;
    put(canvas, new BoxGeometry(0.08, 0.025, 0.52), color, (i - 3) * 0.074, 0.31, -0.025);
    put(back, new BoxGeometry(0.08, 0.65, 0.024), color, (i - 3) * 0.074, 0.325, 0);
  }
  back.position.set(0, 0.29, -0.283);
  root.add(canvas, back);
  return { root, back };
}

function umbrella(root: Group) {
  const prop = new Group();
  const top = new Group();
  prop.position.set(-0.65, 0, -0.21);
  prop.rotation.z = -0.12;
  put(prop, new CylinderGeometry(0.021, 0.023, 1.38, 9), 0xb98241, 0, 0.7, 0);
  for (let i = 0; i < 8; i++) {
    const wedge = new CylinderGeometry(
      0.033,
      0.59,
      0.258,
      5,
      1,
      true,
      (i * Math.PI) / 4,
      Math.PI / 4,
    );
    put(top, wedge, i % 2 ? 0xfdf0bb : 0xe87456, 0, 0, 0);
  }
  put(top, new SphereGeometry(0.042, 9, 6), 0xe6ba6b, 0, 0.13, 0);
  top.position.y = 1.4;
  prop.add(top);
  root.add(prop);
  return top;
}

function glasses() {
  const prop = new Group();
  for (const side of [-1, 1]) {
    const x = side * 0.104;
    const lens = put(prop, new SphereGeometry(0.081, 18, 9), 0x172b38, x, 0, 0.003);
    lens.scale.set(1.22, 0.78, 0.25);
    const trim = put(prop, new TorusGeometry(0.079, 0.014, 9, 24), 0x5bcdb7, x, 0, 0.018);
    trim.scale.set(1.22, 0.78, 1);
    put(prop, new BoxGeometry(0.025, 0.022, 0.108), 0x5bcdb7, side * 0.19, 0.016, -0.042);
  }
  put(prop, new BoxGeometry(0.085, 0.018, 0.022), 0x5bcdb7, 0, 0.018, 0.024);
  return prop;
}

/** A compact transparent vignette on a small island of sand. */
export function vacationProps() {
  const props = new Group();
  const furniture = chair();
  props.add(furniture.root);
  const shade = umbrella(props);
  const shades = glasses();
  props.add(shades);
  const cup = new Group();
  put(cup, new CylinderGeometry(0.064, 0.045, 0.13, 14), 0xef9d56, 0, 0.08, 0);
  const straw = put(cup, new CylinderGeometry(0.009, 0.009, 0.154, 8), 0x68adc4, 0.021, 0.17, 0);
  straw.rotation.z = -0.21;
  cup.position.set(0.56, 0, 0.29);
  props.add(cup);
  return { root: props, furniture, shade, shades };
}
