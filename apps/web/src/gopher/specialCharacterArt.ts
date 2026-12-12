/** Original variant materials and sculpted accents on the authored animation rig. */
import {
  CatmullRomCurve3,
  ConeGeometry,
  CapsuleGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  TubeGeometry,
  Vector3,
  type Object3D,
} from "three";
import { disposeTurntableArt } from "./disposeTurntableArt";

const looks: Record<
  string,
  { coat: number; velvet: number; dark: number; gem: number; edge: number }
> = {
  "frost-scout": {
    coat: 0xc5faff,
    velvet: 0x8fabc9,
    dark: 0x41627a,
    gem: 0x87e9fb,
    edge: 0xe0ffff,
  },
  "aurora-sage": {
    coat: 0xae9eff,
    velvet: 0x7d6aae,
    dark: 0x38305d,
    gem: 0xa48eff,
    edge: 0x79ecc0,
  },
  "ember-ace": { coat: 0xfa8f62, velvet: 0xcc7359, dark: 0x4d2627, gem: 0xff7d45, edge: 0xffd477 },
};

const furRamps: Record<string, [string, string]> = {
  "frost-scout": ["0.19, 0.32, 0.42", "0.95, 0.98, 1.0"],
  "aurora-sage": ["0.10, 0.044, 0.25", "0.60, 0.54, 0.86"],
  "ember-ace": ["0.17, 0.018, 0.032", "0.99, 0.45, 0.14"],
};

function styleFur(material: MeshStandardMaterial, id: string): void {
  const ramp = furRamps[id];
  if (!ramp) return;
  material.color.set(0xffffff);
  material.customProgramCacheKey = () => id;
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <color_fragment>",
      `
      #include <color_fragment>
      float groomValue = dot(diffuseColor.rgb, vec3(0.2126, 0.7152, 0.0722));
      diffuseColor.rgb = mix(vec3(${ramp[0]}), vec3(${ramp[1]}), smoothstep(0.02, 0.83, groomValue));
    `,
    );
  };
}

function shoulderTrim(id: string, edge: MeshStandardMaterial, gem: MeshStandardMaterial): Group {
  const trim = new Group();
  const height = id === "frost-scout" ? 0.21 : 0.16;
  for (const side of [-1, 1]) {
    const run = new CatmullRomCurve3([
      new Vector3(side * 0.2, height + 0.05, 0.19),
      new Vector3(side * 0.33, height + 0.04, 0.31),
      new Vector3(side * 0.405, height - 0.02, 0.27),
      new Vector3(side * 0.43, height - 0.08, 0.13),
      new Vector3(side * 0.34, height - 0.12, -0.12),
    ]);
    const piping = new Mesh(new TubeGeometry(run, 16, 0.022, 8), edge);
    trim.add(piping);
    for (let i = 0; i < 3; i++) {
      const medal = new Mesh(new IcosahedronGeometry(0.048 - i * 0.007, 0), i === 1 ? edge : gem);
      medal.position.copy(run.getPointAt(0.25 + i * 0.18));
      medal.position.z += 0.015;
      medal.scale.set(1.3, id === "ember-ace" ? 2.1 : 1.4, 0.7);
      medal.rotation.z = side * (0.21 + i * 0.14);
      trim.add(medal);
    }
  }
  return trim;
}

function characterInsignia(
  id: string,
  paint: MeshStandardMaterial,
  edge: MeshStandardMaterial,
): Group {
  const insignia = new Group();
  if (id === "frost-scout") {
    // Sweep the knitted scarf around the neck and leave its tips off-center,
    // away from the badge pin position on the other side.
    const points = [
      [-0.26, 0.3, 0.06],
      [-0.38, 0.315, 0.22],
      [-0.28, 0.305, 0.395],
      [-0.05, 0.28, 0.47],
      [0.22, 0.3, 0.425],
      [0.37, 0.32, 0.24],
      [0.28, 0.33, 0.055],
    ] as const;
    const wrap = new Mesh(
      new TubeGeometry(new CatmullRomCurve3(points.map((p) => new Vector3(...p))), 28, 0.053, 10),
      paint,
    );
    insignia.add(wrap);
    for (let i = 0; i < 2; i++) {
      const tip = new Mesh(new CapsuleGeometry(0.05, 0.15 + i * 0.033, 4, 10), i ? paint : edge);
      tip.position.set(-0.26 - i * 0.06, 0.17 - i * 0.036, 0.466 - i * 0.025);
      tip.rotation.z = -0.32 - 0.13 * i;
      tip.scale.z = 0.38;
      insignia.add(tip);
    }
  } else if (id === "aurora-sage") {
    // Faceted waxing moon and little star stones on the outer shoulder.
    for (let i = 0; i < 5; i++) {
      const orbit = -1.4 + i * 0.7;
      const star = new Mesh(
        new IcosahedronGeometry(0.036 - Math.abs(i - 2) * 0.005, 0),
        i % 2 === 0 ? edge : paint,
      );
      star.position.set(-0.35 + Math.cos(orbit) * 0.043, 0.19 + Math.sin(orbit) * 0.15, 0.45);
      star.scale.set(0.82, 1.35, 0.65);
      insignia.add(star);
    }
  } else {
    for (const side of [-1, 1]) {
      for (let i = 0; i < 3; i++) {
        const vane = new Mesh(new ConeGeometry(0.052, 0.19 - i * 0.018, 5), i === 0 ? edge : paint);
        vane.position.set(side * (0.355 + 0.04 * i), 0.2 - 0.048 * i, 0.273 + 0.014 * i);
        vane.rotation.set(0.2, side * 0.3, -side * (0.47 + i * 0.19));
        insignia.add(vane);
      }
    }
  }
  return insignia;
}

export function styleSpecialCharacter(root: Object3D, id: string): () => void {
  const look = looks[id];
  if (!look) return () => undefined;
  const clones = new Map<MeshStandardMaterial, MeshStandardMaterial>();
  root.traverse((node) => {
    if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return;
    const source = node.material;
    const name = source.name;
    const value = /coat|eyelid|tail|foot fur|muzzle|brow/i.test(name)
      ? look.coat
      : /ear velvet/i.test(name)
        ? look.velvet
        : /nose leather|claw|paw nails|eye rim/i.test(name)
          ? look.dark
          : undefined;
    if (value === undefined) return;
    let styled = clones.get(source);
    if (!styled) {
      styled = source.clone();
      styled.color.setHex(value);
      if (/coat|foot fur|tail|eyelid|muzzle/i.test(name)) styleFur(styled, id);

      clones.set(source, styled);
    }
    node.material = styled;
  });
  const accent = new Group();
  const tail = root.getObjectByName("Tail");
  const gem = new MeshStandardMaterial({ color: look.gem, metalness: 0.18, roughness: 0.33 });
  const edge = new MeshStandardMaterial({ color: look.edge, metalness: 0.23, roughness: 0.33 });
  const chest = root.getObjectByName("Chest");
  const trim = chest && shoulderTrim(id, edge.clone(), gem.clone());
  if (trim) {
    trim.add(characterInsignia(id, gem.clone(), edge.clone()));
    chest.add(trim);
  }
  if (tail) {
    for (const [i, scale] of [0.9, 1.2, 0.8].entries()) {
      const shape = new Mesh(
        id === "ember-ace" ? new ConeGeometry(0.098, 0.3, 6) : new IcosahedronGeometry(0.115, 0),
        i === 1 ? edge : gem,
      );
      shape.position.set((i - 1) * 0.095, 0.03 + i * 0.054, -0.23 - i * 0.073);
      shape.scale.set(scale, scale * 1.55, scale);
      shape.rotation.set(-0.62 + i * 0.18, i * 0.45, (1 - i) * 0.25);
      accent.add(shape);
    }
    tail.add(accent);
  }
  return () => {
    accent.removeFromParent();
    disposeTurntableArt(accent);
    gem.dispose();
    edge.dispose();
    if (trim) {
      trim.removeFromParent();
      disposeTurntableArt(trim);
    }
    for (const material of clones.values()) material.dispose();
  };
}
