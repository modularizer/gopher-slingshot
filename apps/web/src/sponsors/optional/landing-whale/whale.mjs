/** Shaped blue whale, including hinged ventral pleats and articulated fluke. */
import * as T from "three";
import { rorqualMouth } from "./baleen.mjs";
export function buildWhale(scene) {
  const seaSlate = new T.MeshStandardMaterial({
    color: 0x3f6884,
    roughness: 0.53,
    metalness: 0.07,
  });
  const shade = new T.MeshStandardMaterial({ color: 0x172b38, roughness: 0.38 });
  const flesh = new T.MeshStandardMaterial({ color: 0x673e4b, roughness: 0.86 });
  const belly = new T.MeshStandardMaterial({ color: 0x8395a0, roughness: 0.61 });
  const crease = new T.MeshStandardMaterial({ color: 0x345266, roughness: 0.69 });
  const globe = new T.SphereGeometry(1, 36, 22);
  function oval(root, m, x, y, z, sx, sy, sz) {
    const item = new T.Mesh(globe, m);
    item.position.set(x, y, z);
    item.scale.set(sx, sy, sz);
    root.add(item);
    return item;
  }
  function stroke(root, m, p, r = 0.013) {
    const trail = new T.CatmullRomCurve3(p.map((q) => new T.Vector3(...q)));
    const item = new T.Mesh(new T.TubeGeometry(trail, 32, r, 8, false), m);
    root.add(item);
    return item;
  }
  function fins(root, paint, points, bevel = 0.026) {
    const shape = new T.Shape();
    const p = points;
    shape.moveTo(...p[0]);
    for (let i = 1; i < p.length; i += 2) shape.quadraticCurveTo(...p[i], ...p[i + 1]);
    shape.closePath();
    const g = new T.ExtrudeGeometry(shape, {
      depth: 0.045,
      bevelEnabled: true,
      bevelThickness: bevel,
      bevelSize: bevel,
      bevelSegments: 4,
      curveSegments: 22,
    });
    g.translate(0, 0, -0.023);
    const m = new T.Mesh(g, paint);
    root.add(m);
    return m;
  }
  const skinClock = { value: 0 },
    skinWet = { value: 1 };
  function mottle(mat) {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.skinClock = skinClock;
      shader.uniforms.skinWet = skinWet;
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 pSkin;")
        .replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\npSkin=(modelMatrix*vec4(position,1.)).xyz*.43+position*.7;",
        );
      shader.fragmentShader = shader.fragmentShader
        .replace(
          "#include <common>",
          `#include <common>
 varying vec3 pSkin; uniform float skinClock, skinWet;
 float sHash(vec3 p){return fract(sin(dot(p,vec3(22.41,73.72,35.63)))*38083.83);}
 float sNoise(vec3 p){
 vec3 q=floor(p), f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(mix(sHash(q),sHash(q+vec3(1,0,0)),f.x),mix(sHash(q+vec3(0,1,0)),sHash(q+vec3(1,1,0)),f.x),f.y),
 mix(mix(sHash(q+vec3(0,0,1)),sHash(q+vec3(1,0,1)),f.x),mix(sHash(q+vec3(0,1,1)),sHash(q+1.),f.x),f.y),f.z);}
 `,
        )
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
 float cloud=sNoise(pSkin*3.9)*.52+sNoise(pSkin*12.9)*.31+sNoise(pSkin*35.)*.17;
 diffuseColor.rgb *= mix(vec3(.74,.83,.90),vec3(1.24,1.18,1.13),smoothstep(.19,.79,cloud));
 vec2 u=pSkin.xz*10.+vec2(skinClock*.43,-skinClock*.27);
 float a=sin(u.x+sin(u.y*.93)*1.62)+sin(u.y+sin(u.x*.93)*1.53);
 float triangle=1.-clamp(abs(a)*1.5,0.,1.);
 float caustic=pow(triangle,3.4)*smoothstep(-1.,2.8,pSkin.y+2.1)*skinWet;
 diffuseColor.rgb+=caustic*vec3(.037,.084,.11);
 `,
        )
        .replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>
 `,
        );
    };
  }
  mottle(seaSlate);
  mottle(belly);
  function body(parent) {
    const px = [
      -3.64, -3.31, -2.91, -2.5, -2.1, -1.73, -1.21, -0.58, -0.09, 0.46, 0.88, 1.26, 1.62, 1.86,
      2.03, 2.12, 2.18,
    ];
    const y0 = [
      0.012, 0.008, -0.025, -0.043, -0.06, -0.072, -0.055, -0.035, -0.005, 0.027, 0.065, 0.125,
      0.156, 0.154, 0.139, 0.127, 0.117,
    ];
    const wy = [
      0.04, 0.105, 0.18, 0.285, 0.38, 0.53, 0.64, 0.71, 0.71, 0.63, 0.525, 0.424, 0.351, 0.272,
      0.18, 0.113, 0.006,
    ];
    const wz = [
      0.07, 0.14, 0.23, 0.33, 0.44, 0.56, 0.67, 0.775, 0.83, 0.87, 0.82, 0.77, 0.69, 0.55, 0.39,
      0.235, 0.006,
    ];
    const samples = 57;
    const center = new T.CatmullRomCurve3(px.map((x, i) => new T.Vector3(x, y0[i], 0)));
    const width = new T.CatmullRomCurve3(px.map((x, i) => new T.Vector3(wy[i], wz[i], 0)));
    const pos = [],
      col = [],
      idx = [],
      c = new T.Color();
    const top = new T.Color(0x416c8e),
      light = new T.Color(0x81a1b0);
    for (let i = 0; i <= samples; i++) {
      const a = center.getPoint(i / samples),
        b = width.getPoint(i / samples);
      for (let j = 0; j <= 72; j++) {
        const th = (j / 72) * 2 * Math.PI,
          d = Math.cos(th);
        // Ventral surface blends into the independently hinged throat; no separate head seam.
        const ins = Math.max(0, Math.min(1, (a.x - 0.76) * 1.55));
        const h = d < 0 ? d * (1 - 0.86 * ins) : d;
        pos.push(a.x, a.y + b.x * h, b.y * Math.sin(th));
        c.copy(top).lerp(light, Math.max(0, -d) * 0.58 + 0.05 * Math.sin(a.x * 10 + th * 7));
        col.push(c.r, c.g, c.b);
        if (i > 0 && j > 0) {
          const o = i * 73 + j;
          idx.push(o, o - 1, o - 73, o - 1, o - 74, o - 73);
        }
      }
    }
    const m = seaSlate.clone();
    m.color.setHex(0xffffff);
    m.vertexColors = true;
    mottle(m);
    const b = new T.BufferGeometry();
    b.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    b.setAttribute("color", new T.Float32BufferAttribute(col, 3));
    b.setIndex(idx);
    b.computeVertexNormals();
    const shape = new T.Mesh(b, m);
    parent.add(shape);
    return shape;
  }

  const root = new T.Group();
  scene.add(root);
  const trunk = body(root);

  const mouth = rorqualMouth(root, mottle);
  for (const side of [-1, 1]) {
    const eye = oval(root, shade, 0.85, 0.112, side * 0.782, 0.072, 0.057, 0.025);
    eye.rotation.y = side * 0.25;
    const eyeGlow = new T.MeshStandardMaterial({ color: 0x081623, roughness: 0.12 });
    oval(root, eyeGlow, 0.855, 0.115, side * 0.803, 0.053, 0.043, 0.021);
    oval(
      root,
      new T.MeshBasicMaterial({ color: 0xcdeeff }),
      0.831,
      0.129,
      side * 0.824,
      0.013,
      0.01,
      0.005,
    );
    const fin = new T.Group();
    fin.position.set(-0.14, -0.31, side * 0.625);
    root.add(fin);
    const shape = fins(
      fin,
      seaSlate,
      [
        [0.04, 0],
        [-0.23, -0.47],
        [-0.95, -1.04],
        [-1.31, -1.2],
        [-1.64, -1.13],
        [-1.3, -0.87],
        [-0.92, -0.35],
        [-0.38, 0.04],
        [0.04, 0],
      ],
      0.046,
    );
    shape.rotation.x = side * 1.03;
  }
  const dorsal = fins(
    root,
    seaSlate,
    [
      [0.39, 0],
      [0.16, 0.18],
      [-0.31, 0.37],
      [-0.48, 0.24],
      [-0.51, 0.02],
      [-0.57, -0.1],
      [-0.85, -0.17],
      [-0.04, -0.16],
      [0.39, 0],
    ],
    0.037,
  );
  dorsal.position.set(-2.18, 0.225, 0);
  const tail = new T.Group();
  root.add(tail);
  tail.position.set(-3.39, -0.072, 0);
  for (const s of [-1, 1]) {
    const fluke = fins(
      tail,
      seaSlate,
      [
        [0.16, 0],
        [0.19, 0.35],
        [-0.1, 0.77],
        [-0.46, 1.14],
        [-0.92, 1.35],
        [-0.87, 1.14],
        [-0.77, 0.78],
        [-0.67, 0.44],
        [-0.46, 0.13],
        [-0.31, 0.09],
        [-0.22, 0],
        [0.0, -0.03],
        [0.16, 0],
      ],
      0.045,
    );
    fluke.rotateX((Math.PI / 2) * s);
  }
  const vents = new T.Group();
  root.add(vents);
  vents.position.set(0.65, 0.624, 0);
  for (const s of [-1, 1]) {
    const lip = oval(vents, crease, 0.022, 0.015, s * 0.09, 0.13, 0.029, 0.067);
    lip.rotation.y = s * 0.21;
    const hole = oval(vents, shade, 0.022, 0.027, s * 0.09, 0.079, 0.02, 0.044);
    hole.rotation.y = s * 0.21;
  }
  return { root, tail, vents, gape: mouth.gape, skinClock, skinWet };
}
