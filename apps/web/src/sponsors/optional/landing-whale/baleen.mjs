/** Articulated rorqual mouth: broad tapered mandible, concave palate, plate fringe. */
import * as T from "three";
const colors = {
  lip: new T.Color(0x294b60),
  side: new T.Color(0x527a95),
  gullet: new T.Color(0x221720),
  floor: new T.Color(0x57444e),
};
function resolve(p, stops) {
  for (let i = 1; i < stops.length; i++)
    if (p <= stops[i][0]) {
      const [a, v] = stops[i - 1],
        [b, w] = stops[i];
      return T.MathUtils.lerp(v, w, (p - a) / (b - a));
    }
  return stops.at(-1)[1];
}
const widthAt = (t) =>
  resolve(t, [
    [0, 0.51],
    [0.28, 0.76],
    [0.58, 0.73],
    [0.73, 0.63],
    [0.86, 0.5],
    [0.94, 0.31],
    [1, 0],
  ]);
const depthAt = (t) =>
  resolve(t, [
    [0, 0.27],
    [0.28, 0.43],
    [0.61, 0.28],
    [0.85, 0.155],
    [1, 0.013],
  ]);
const topAt = (t) =>
  resolve(t, [
    [0, -0.015],
    [0.5, 0.008],
    [0.8, 0.064],
    [1, 0.104],
  ]);
function cavityGeo(ns, nt, get) {
  const pos = [],
    col = [],
    tri = [];
  for (let s = 0; s <= ns; s++)
    for (let j = 0; j <= nt; j++) {
      const o = s * (nt + 1) + j;
      const [x, y, z, c] = get(s / ns, j / nt);
      pos.push(x, y, z);
      col.push(c.r, c.g, c.b);
      if (s > 0 && j > 0) tri.push(o, o - 1, o - (nt + 1), o - (nt + 1), o - 1, o - (nt + 2));
    }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new T.Float32BufferAttribute(col, 3));
  geo.setIndex(tri);
  geo.computeVertexNormals();
  return geo;
}
export function rorqualMouth(root, mottle) {
  const hinge = 0.25;
  const left = -0.35,
    right = 2.092,
    length = right - left;
  const jaw = new T.Group();
  jaw.position.set(hinge, -0.032, 0);
  root.add(jaw);
  function mandible(t, u) {
    const angle = (1 - u) * Math.PI,
      taper = Math.sin(angle),
      side = Math.cos(angle);
    const z = widthAt(t) * side;
    const pleats = (0.5 + 0.5 * Math.cos(13.0 * Math.PI * side)) ** 6;
    const ran = (0.5 + 0.5 * Math.cos(t * 29 + u * 72)) ** 4;
    const channel = 0.02 * pleats * taper * taper;
    const y = topAt(t) - depthAt(t) * taper + channel;
    const c = colors.lip
      .clone()
      .lerp(colors.side, Math.pow(taper, 0.46) * 0.85)
      .multiplyScalar(1 - 0.1 * pleats * taper - 0.046 * ran);
    return [left + length * t - hinge, y, z, c];
  }
  const paint = new T.MeshStandardMaterial({
    roughness: 0.65,
    side: T.DoubleSide,
    vertexColors: true,
  });
  mottle(paint);
  jaw.add(new T.Mesh(cavityGeo(60, 86, mandible), paint));
  const interior = new T.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.84,
    side: T.DoubleSide,
  });
  const floor = cavityGeo(50, 32, (t, u) => {
    const v = 2 * u - 1;
    return [
      left + length * t - hinge,
      topAt(t) - Math.pow(1 - v * v, 1.3) * 0.095,
      widthAt(t) * v * 0.97,
      colors.gullet.clone().lerp(colors.floor, t * 0.54 + 0.23 * Math.abs(v)),
    ];
  });
  jaw.add(new T.Mesh(floor, interior));
  const palate = cavityGeo(54, 38, (t, u) => {
    const v = 2 * u - 1,
      x = left + length * t;
    return [
      x,
      topAt(t) + 0.105 * (1 - v * v),
      widthAt(t) * v * 0.954,
      colors.gullet.clone().lerp(colors.floor, t * 0.35 + 0.22 * Math.abs(v)),
    ];
  });
  const roof = new T.Mesh(palate, interior);
  root.add(roof);
  const fold = new T.Mesh(
    new T.SphereGeometry(1, 32, 16, 0, Math.PI),
    new T.MeshStandardMaterial({ color: 0x2a202d, roughness: 0.84, side: T.DoubleSide }),
  );
  fold.position.set(0.83, -0.07, 0);
  fold.rotation.y = -Math.PI / 2;
  fold.scale.set(0.68, 0.3, 0.25);
  root.add(fold);
  const fringe = new T.Group();
  root.add(fringe);
  const base = new T.BoxGeometry(1, 1, 1);
  const stripes = new T.InstancedMesh(
    base,
    new T.MeshStandardMaterial({ color: 0x665860, roughness: 0.76 }),
    62,
  );
  const placement = new T.Object3D(),
    tone = new T.Color();
  for (const [s, sign] of [-1, 1].entries())
    for (let i = 0; i < 31; i++) {
      const p = 0.38 + (0.57 * i) / 31,
        x = left + length * p;
      const drop = 0.071 + 0.139 * Math.sin((0.04 + p * 0.9) * Math.PI);
      placement.position.set(x, topAt(p) + 0.022 - drop * 0.51, sign * widthAt(p) * 0.961);
      placement.rotation.set(-sign * 0.13, -sign * 0.19 * Math.sin(p * 2.8), 0.23 + 0.14 * p);
      placement.scale.set(0.023 + 0.012 * (1 - p), drop, 0.028 + 0.027 * (1 - p));
      placement.updateMatrix();
      const at = s * 31 + i;
      stripes.setMatrixAt(at, placement.matrix);
      stripes.setColorAt(at, tone.setHex(i % 3 === 0 ? 0xc5aba4 : 0x968786));
    }
  fringe.add(stripes);
  return {
    jaw,
    gape(amount) {
      jaw.rotation.z = -0.44 * amount;
      fringe.visible = amount > 0.18;
      fringe.scale.y = 0.78 + 0.22 * amount;
      roof.visible = fold.visible = amount > 0.06;
      fold.scale.y = 0.24 + 0.2 * amount;
    },
  };
}
