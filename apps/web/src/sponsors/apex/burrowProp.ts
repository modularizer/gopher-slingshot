/** Real 3D flow-wrap, metallic crimp, curling foil mouth, and scored dark chocolate. */
import {
  BoxGeometry,
  DoubleSide,
  Group,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  PlaneGeometry,
  type BufferAttribute,
  type Material,
} from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { burrowBrand } from "./burrowBrand";

export const wrapperWidth = 0.302;
const height = 0.129;

function caramel(): MeshStandardMaterial {
  return new MeshStandardMaterial({ color: "#c18a44", metalness: 0.34, roughness: 0.35 });
}

function foilEnd(coat: Material): Group {
  const seal = new Group();
  const geo = new BoxGeometry(0.029, height * 0.94, 0.025, 1, 32, 3);
  const p = geo.getAttribute("position") as BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const y = p.getY(i);
    const serration = Math.sin((y / height) * 61);
    const side = Math.sign(p.getX(i));
    p.setX(i, p.getX(i) + 0.0035 * serration * side);
    p.setZ(i, p.getZ(i) + 0.0019 * Math.cos((y / height) * 55));
  }
  geo.computeVertexNormals();
  seal.add(new Mesh(geo, coat));
  return seal;
}

function chocolate(): Group {
  const cocoa = new MeshPhysicalMaterial({
    color: "#3f190d",
    roughness: 0.37,
    clearcoat: 0.2,
    clearcoatRoughness: 0.45,
  });
  const shard = new MeshStandardMaterial({ color: "#6c3318", roughness: 0.61 });
  const bar = new Group();
  bar.name = "Burrow chocolate · eight scored squares";
  const base = new RoundedBoxGeometry(0.233, 0.083, 0.027, 3, 0.006);
  bar.add(new Mesh(base, cocoa));
  const chunk = new RoundedBoxGeometry(0.052, 0.037, 0.018, 3, 0.004);
  const stamp = new RoundedBoxGeometry(0.02, 0.003, 0.003, 2, 0.0009);
  for (let col = 0; col < 4; col++) {
    for (const y of [-0.021, 0.021]) {
      const x = (col - 1.5) * 0.058;
      const square = new Mesh(chunk, cocoa);
      square.position.set(x, y, 0.018);
      bar.add(square);
      for (const angle of [-0.3, 0.3]) {
        const dash = new Mesh(stamp, shard);
        dash.rotation.z = angle + 0.17 * (y > 0 ? -1 : 1);
        dash.position.set(x, y + angle * 0.012, 0.0275);
        bar.add(dash);
      }
    }
  }
  return bar;
}

function tearLip(coat: MeshStandardMaterial, side: number) {
  const geo = new PlaneGeometry(0.066, height * 0.9, 13, 20);
  const lip = new Mesh(geo, coat);
  lip.name = "Thin torn foil curl";
  const p = geo.getAttribute("position") as BufferAttribute;
  const rest = Float32Array.from(p.array);
  return {
    lip,
    fold(open: number, crumple: number): void {
      const fold = open * (1.06 + side * 0.18) + crumple * 0.5;
      for (let i = 0; i < p.count; i++) {
        const y = rest[i * 3 + 1] ?? 0;
        const u = (rest[i * 3] ?? 0) / 0.066 + 0.5;
        const tear = Math.sin(y * 190) * 0.0028 + Math.cos(y * 99) * 0.0023;
        p.setXYZ(
          i,
          0.072 + u * (0.061 + tear) * (1 - 0.38 * fold),
          y * (1 + 0.6 * open * u),
          side * (0.031 + fold * 0.065 * Math.sin(u * 1.22)) +
            Math.sin(y * 64 + u * 19) * 0.0038 * u,
        );
      }
      p.needsUpdate = true;
      geo.computeVertexNormals();
    },
  };
}

/** The film animates the chocolate and torn tab separately in world space. */
export function createBurrowProp() {
  const wrapper = new Group();
  wrapper.name = "Burrow Bar · paper sleeve";
  const front = burrowBrand();
  const back = burrowBrand(false);
  const side = new MeshPhysicalMaterial({
    color: "#822e45",
    roughness: 0.43,
    metalness: 0.12,
    clearcoat: 0.24,
  });
  const brand = new MeshPhysicalMaterial({
    map: front,
    roughness: 0.43,
    metalness: 0.07,
    clearcoat: 0.26,
    clearcoatRoughness: 0.35,
  });
  const stock = new MeshStandardMaterial({ map: back, roughness: 0.49 });
  const satin = caramel();
  const lining = new MeshPhysicalMaterial({
    color: "#ebd9af",
    metalness: 0.43,
    roughness: 0.27,
    clearcoat: 0.22,
    side: DoubleSide,
  });
  const geo = new BoxGeometry(wrapperWidth, height, 0.059, 28, 13, 8);
  const p = geo.getAttribute("position") as BufferAttribute;
  const rest = Float32Array.from(p.array);
  const shell = new Mesh(geo, [lining, satin, side, side, brand, stock]);
  wrapper.add(shell);
  const crimp = foilEnd(satin);
  crimp.position.x = -wrapperWidth * 0.52;
  wrapper.add(crimp);
  const tab = foilEnd(satin);
  tab.name = "Burrow Bar · detached crimp";
  const frontLip = tearLip(lining, 1);
  const backLip = tearLip(lining, -1);
  wrapper.add(frontLip.lip, backLip.lip);
  const bar = chocolate();
  const disposables = [front, back];
  const dispose = (): void => {
    const seen = new Set<{ dispose(): void }>(disposables);
    for (const root of [wrapper, tab, bar]) {
      root.removeFromParent();
      root.traverse((node) => {
        if (node instanceof Mesh) {
          const mesh = node as Mesh;
          seen.add(mesh.geometry);
          for (const mat of Array.isArray(mesh.material) ? mesh.material : [mesh.material])
            seen.add(mat);
        }
      });
    }
    for (const item of seen) item.dispose();
  };
  return {
    wrapper,
    bar,
    tab,
    shape(open: number, crumple: number): void {
      const tear = open * 0.027;
      for (let i = 0; i < p.count; i++) {
        const x = rest[i * 3] ?? 0;
        const y = rest[i * 3 + 1] ?? 0;
        const z = rest[i * 3 + 2] ?? 0;
        const u = x / wrapperWidth + 0.5;
        const side = Math.sign(z);
        const tapered = 1 - 0.1 * (Math.abs(u - 0.5) * 2) ** 4;
        const crinkle = Math.sin(74 * x + y * 87) * 0.0022 + Math.cos(136 * x - y * 93) * 0.0016;
        const mouth = open * u ** 6;
        p.setXYZ(
          i,
          x * (1 - crumple * 0.4) - tear * u ** 5,
          y * tapered * (1 + mouth * 0.11 - crumple * 0.42) + Math.sin(u * 14) * crumple * 0.013,
          z * tapered + side * (crinkle + mouth * 0.009) * (1 + crumple * 3),
        );
      }
      p.needsUpdate = true;
      geo.computeVertexNormals();
      frontLip.lip.visible = backLip.lip.visible = open > 0.025 && crumple < 0.8;
      if (frontLip.lip.visible) {
        frontLip.fold(open, crumple);
        backLip.fold(open, crumple);
      }
      crimp.position.x = -wrapperWidth * 0.52 * (1 - crumple * 0.4);
    },
    dispose,
  };
}
