/** Deterministic steam, ash, incandescent grit, and a small crater shock puff. */
import {
  AdditiveBlending,
  CanvasTexture,
  Color,
  Group,
  Mesh,
  MeshBasicMaterial,
  OctahedronGeometry,
  Sprite,
  SpriteMaterial,
} from "three";
import { calderaSeed } from "./caldera";

function softAsh(): CanvasTexture {
  const c = document.createElement("canvas");
  c.width = c.height = 96;
  const ctx = c.getContext("2d");
  if (!ctx) throw new Error("Unable to create ash texture");
  const data = ctx.createImageData(96, 96);
  for (let y = 0; y < 96; y++) {
    for (let x = 0; x < 96; x++) {
      const u = (x + 0.5) / 48 - 1,
        v = (y + 0.5) / 48 - 1;
      const r = Math.hypot(u, v),
        a = Math.atan2(v, u);
      const lobes = 0.87 + Math.sin(7 * a + 1.4) * 0.057 + Math.cos(5 * a - 0.2) * 0.053;
      const w = Math.max(0, 1 - r / lobes);
      const shade = 177 + 57 * Math.max(0, 1 - Math.hypot(u + 0.34, v + 0.4));
      const i = (y * 96 + x) * 4;
      data.data[i] = shade;
      data.data[i + 1] = shade;
      data.data[i + 2] = shade;
      data.data[i + 3] = Math.min(
        255,
        270 *
          w ** 1.45 *
          (0.86 + 0.12 * calderaSeed(x - y * 96) + 0.11 * Math.cos(17 * u + 20 * v)),
      );
    }
  }
  ctx.putImageData(data, 0, 0);
  return new CanvasTexture(c);
}

export function buildPlume() {
  const root = new Group(),
    map = softAsh();
  const setColor = new Color();
  const pale = new Color("#d8b8ae"),
    hot = new Color("#d57b58"),
    cold = new Color("#614753");
  const steam = Array.from({ length: 60 }, (_, i) => {
    const puff = new Sprite(
      new SpriteMaterial({ map, color: cold, transparent: true, depthWrite: false }),
    );
    puff.material.rotation = calderaSeed(i * 7) * 6.28;
    root.add(puff);
    return puff;
  });
  const emberGeo = new OctahedronGeometry(0.064, 0);
  const orange = new MeshBasicMaterial({ color: "#ff9a45", toneMapped: false });
  const embers = Array.from({ length: 34 }, () => {
    const ember = new Mesh(emberGeo, orange);
    root.add(ember);
    return ember;
  });
  const pulse = new Sprite(
    new SpriteMaterial({
      map,
      color: "#ed5d1d",
      blending: AdditiveBlending,
      transparent: true,
      depthWrite: false,
    }),
  );
  pulse.position.set(0, -3.7, -0.3);
  root.add(pulse);
  const puffs = {
    idle: {
      radial: 0.36,
      disperse: 0.41,
      rise: 3,
      lean: 0.42,
      size: 0.72,
      warmth: 0.44,
      opacity: 0.28,
    },
    landing: {
      radial: 0.04,
      disperse: 1.6,
      rise: 1.7,
      lean: 1.8,
      size: 0.75,
      warmth: 0.86,
      opacity: 1.15,
    },
    eruption: {
      radial: 0.21,
      disperse: 2.6,
      rise: 13.1,
      lean: 1.8,
      size: 1.52,
      warmth: 0.86,
      opacity: 1.43,
    },
    base: {
      radial: 0.21,
      disperse: 4.1,
      rise: 4.5,
      lean: 1.8,
      size: 1.52,
      warmth: 0.86,
      opacity: 1.43,
    },
  } as const;

  function puffKind(i: number) {
    return i < 14 ? "idle" : i < 22 ? "landing" : i > 40 ? "base" : "eruption";
  }

  function updateSteam(puff: Sprite, i: number, t: number, pressure: number) {
    const f = calderaSeed(i * 23),
      g = calderaSeed(i * 9),
      a = i * 2.39996;
    const type = puffKind(i);
    const spec = puffs[type];
    const start = type === "landing" ? 1.52 + f * 0.13 : 3.24 + g * 0.38;
    const elapsed = type === "idle" ? (t + f * 4.9) % 4.9 : Math.max(0, t - start);
    const lifespan = type === "idle" ? 4.9 : type === "landing" ? 1.18 : 1.52 + f * 1.92;
    const p = elapsed / lifespan;
    puff.visible = (type === "idle" || t > start) && p < 1;
    if (!puff.visible) return;
    const radius = (spec.radial + spec.disperse * p) * (0.51 + f * 0.62);
    const rise = spec.rise * (i < 22 ? p : 1 - (1 - p) ** 2.5);
    puff.position.set(
      Math.cos(a) * radius + 0.82 * p * p,
      -4.67 + rise,
      Math.sin(a) * radius - p * spec.lean,
    );
    const size = spec.size * (0.58 + p * 2.0) * (0.75 + g * 0.48);
    puff.scale.set(size, size * (1.19 + 0.05 * Math.sin(p * 6)), 1);
    puff.material.color.copy(
      setColor
        .copy(pale)
        .lerp(cold, p * 0.78 + f * 0.12)
        .lerp(hot, (1 - p) * pressure * spec.warmth),
    );
    puff.material.opacity = Math.min(1, p * 8) * (1 - p) ** 1.32 * spec.opacity;
  }

  function updateEmber(rock: Mesh, i: number, t: number) {
    const f = calderaSeed(i * 41),
      g = calderaSeed(i * 17);
    const d = t - 3.28 - f * 0.27;
    const a = i * 2.39996,
      r = (0.64 + g * 3.5) * d;
    rock.position.set(
      r * Math.cos(a),
      -4.25 + (7.5 + 6.7 * f) * d - 4.4 * d * d,
      -0.45 + r * Math.sin(a),
    );
    rock.rotation.set(6 * d, i + 5 * d, -3 * d);
    rock.scale.setScalar((0.62 + f) * Math.max(0.06, 1 - Math.max(0, d - 0.4) / 1.7));
    rock.visible = d > 0 && d < 2.1 && rock.position.y > -4.9;
  }

  return {
    root,
    update(t: number, pressure: number): void {
      steam.forEach((sprite, i) => {
        updateSteam(sprite, i, t, pressure);
      });
      embers.forEach((rock, i) => {
        updateEmber(rock, i, t);
      });
      pulse.material.opacity = pressure * 0.43;
      pulse.scale.set(3.8 + 2.4 * pressure, 2.4 + 2.1 * pressure, 1);
    },
    dispose(): void {
      for (const puff of steam) puff.material.dispose();
      pulse.material.dispose();
      orange.dispose();
      emberGeo.dispose();
      map.dispose();
    },
  };
}
