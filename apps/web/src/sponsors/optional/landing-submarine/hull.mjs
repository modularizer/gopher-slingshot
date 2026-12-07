/** Hand built, civilian search-and-rescue model. +X is forward; +Z is window side. */
import * as T from "three";
export function rescueSub(parent) {
  const gold = new T.MeshStandardMaterial({ color: 0xffaa20, roughness: 0.27, metalness: 0.2 });
  const bronze = new T.MeshStandardMaterial({ color: 0xe38916, roughness: 0.37, metalness: 0.37 });
  const steel = new T.MeshStandardMaterial({ color: 0x8298a7, roughness: 0.37, metalness: 0.7 });
  const ink = new T.MeshStandardMaterial({ color: 0x203341, roughness: 0.45, metalness: 0.32 });
  const white = new T.MeshStandardMaterial({ color: 0xffe9bf, roughness: 0.36 });
  const foil = new T.MeshStandardMaterial({ color: 0xf2c768, roughness: 0.36, metalness: 0.4 });
  const portRadius = 0.415,
    portX = 0.405,
    portY = 0.075,
    wallZ = 0.635;
  const bulb = (color) =>
    new T.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.9, roughness: 0.2 });
  const sphere = new T.SphereGeometry(1, 48, 32);
  function mesh(parent, shape, paint, x, y, z) {
    const m = new T.Mesh(shape, paint);
    m.position.set(x, y, z);
    parent.add(m);
    return m;
  }
  function oval(root, paint, at, sc) {
    const item = mesh(root, sphere, paint, ...at);
    item.scale.set(...sc);
    return item;
  }
  function cyl(root, paint, rTop, rBase, depth, at, axis = "z", quality = 36) {
    const item = mesh(root, new T.CylinderGeometry(rTop, rBase, depth, quality), paint, ...at);
    if (axis === "z") item.rotation.x = Math.PI / 2;
    if (axis === "x") item.rotation.z = Math.PI / 2;
    return item;
  }
  function torus(root, paint, radius, tube, at, axis = "z") {
    const item = mesh(root, new T.TorusGeometry(radius, tube, 14, 64), paint, ...at);
    if (axis === "x") item.rotation.y = Math.PI / 2;
    if (axis === "y") item.rotation.x = Math.PI / 2;
    return item;
  }
  function rail(root, paint, points, radius = 0.025) {
    return mesh(
      root,
      new T.TubeGeometry(
        new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p))),
        30,
        radius,
        10,
      ),
      paint,
      0,
      0,
      0,
    );
  }
  function tagTexture() {
    const c = document.createElement("canvas");
    c.width = 512;
    c.height = 92;
    const p = c.getContext("2d");
    p.fillStyle = "#20313a";
    p.beginPath();
    p.roundRect(2, 2, 508, 88, 18);
    p.fill();
    p.strokeStyle = "#f5b451";
    p.lineWidth = 3;
    p.stroke();
    p.fillStyle = "#fff4cb";
    p.font = "800 49px sans-serif";
    p.textAlign = "center";
    p.fillText("RESCUE   07", 256, 62);
    const map = new T.CanvasTexture(c);
    map.colorSpace = T.SRGBColorSpace;
    return map;
  }
  function openPort(material) {
    material.onBeforeCompile = (shader) => {
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nvarying vec3 shape;")
        .replace("#include <begin_vertex>", "#include <begin_vertex>\nshape=position;");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nvarying vec3 shape;")
        .replace(
          "#include <clipping_planes_fragment>",
          `#include <clipping_planes_fragment>
      if(shape.z>0.0 && length(vec2(shape.x*1.49-${portX},shape.y*.674-${portY}))<${portRadius}) discard;`,
        );
    };
  }
  const root = new T.Group();
  parent.add(root);
  const skin = gold.clone();
  openPort(skin);
  oval(root, skin, [0, 0, 0], [1.49, 0.674, 0.644]);
  const tail = oval(root, bronze, [-1.33, -0.043, 0], [0.42, 0.28, 0.285]);
  tail.rotation.z = 0.12;
  for (const x of [-1.03, 1.154]) {
    const r = x < 0 ? 0.465 : 0.42;
    torus(root, bronze, r, 0.025, [x, 0.008, 0], "x").scale.y = 0.94;
  }
  oval(root, ink, [0.17, 0.571, -0.04], [0.49, 0.125, 0.34]);
  oval(root, gold, [0.17, 0.661, -0.04], [0.44, 0.16, 0.296]);
  cyl(root, ink, 0.259, 0.259, 0.04, [0.15, 0.775, -0.058], "y");
  cyl(root, foil, 0.231, 0.236, 0.059, [0.15, 0.799, -0.058], "y");
  cyl(root, steel, 0.048, 0.056, 0.34, [-0.22, 0.87, -0.04], "y");
  rail(
    root,
    ink,
    [
      [-0.22, 1.04, -0.04],
      [-0.22, 1.14, -0.04],
      [-0.27, 1.18, -0.04],
      [-0.4, 1.18, -0.04],
    ],
    0.045,
  );
  cyl(root, ink, 0.096, 0.095, 0.08, [0.44, 0.797, -0.065], "y");
  oval(root, bulb(0xff624a), [0.45, 0.847, -0.066], [0.061, 0.068, 0.066]);
  const backing = cyl(root, ink, 0.414, 0.414, 0.08, [portX, portY, 0.155]);
  backing.name = "cockpit back wall";
  oval(
    root,
    new T.MeshStandardMaterial({ color: 0x274a51, roughness: 0.5 }),
    [portX, portY, 0.24],
    [0.403, 0.393, 0.045],
  );
  torus(root, ink, 0.423, 0.062, [portX, portY, wallZ]);
  torus(root, steel, 0.428, 0.044, [portX, portY, wallZ + 0.022]);
  torus(root, foil, 0.388, 0.019, [portX, portY, wallZ + 0.052]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    cyl(
      root,
      foil,
      0.023,
      0.025,
      0.027,
      [portX + Math.cos(a) * 0.43, portY + Math.sin(a) * 0.43, wallZ + 0.065],
      "z",
      6,
    );
  }
  const glass = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { time: { value: 0 } },
    vertexShader:
      "varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec2 v; uniform float time; void main(){
      vec2 p=v*2.-1.;float r=length(p);
      float ring=pow(smoothstep(.45,1.0,r),3.);
      float reflected=exp(-pow((p.y-.42+p.x*.44)*6.6,2.)) *
        smoothstep(-.91,-.58,p.x)*(1.-smoothstep(.12,.58,p.x))*.26;
      float speck=pow(.5+.5*sin(67.*p.x+188.*p.y)*sin(89.*p.x-31.*p.y),16.)*.12;
      gl_FragColor=vec4(.57,.88,.96,.044+.27*ring+reflected+speck);
    }`,
  });
  const disk = mesh(root, new T.CircleGeometry(0.395, 64), glass, portX, portY, wallZ + 0.04);
  disk.renderOrder = 12;
  const label = mesh(
    root,
    new T.PlaneGeometry(0.75, 0.125),
    new T.MeshBasicMaterial({ map: tagTexture(), transparent: true }),
    -0.63,
    0.17,
    0.559,
  );
  label.rotation.y = -0.3;
  for (const sign of [-1, 1]) {
    oval(root, ink, [0.21, -0.549, sign * 0.566], [1.05, 0.125, 0.131]);
    rail(
      root,
      steel,
      [
        [-1.12, -0.57, sign * 0.55],
        [-0.91, -0.69, sign * 0.57],
        [0.85, -0.69, sign * 0.57],
        [1.14, -0.61, sign * 0.55],
      ],
      0.049,
    );
    for (const x of [-0.63, 0.77]) {
      rail(
        root,
        ink,
        [
          [x, -0.34, sign * 0.4],
          [x, -0.44, sign * 0.55],
          [x, -0.69, sign * 0.57],
        ],
        0.041,
      );
    }
    oval(root, bronze, [-0.7, -0.26, sign * 0.529], [0.47, 0.075, 0.143]);
    oval(
      root,
      bulb(sign > 0 ? 0xf85a38 : 0x55f7a2),
      [0.994, 0.25, sign * 0.375],
      [0.065, 0.053, 0.049],
    );
  }
  const prop = new T.Group();
  root.add(prop);
  prop.position.set(-1.72, -0.012, 0);
  const duct = torus(root, ink, 0.255, 0.041, [-1.72, -0.012, 0], "x");
  cyl(prop, steel, 0.085, 0.085, 0.24, [-0.02, 0, 0], "x");
  for (let i = 0; i < 4; i++) {
    const swing = new T.Group();
    swing.rotation.x = (i * Math.PI) / 2;
    prop.add(swing);
    const blade = oval(swing, steel, [0, 0.123, 0.021], [0.039, 0.116, 0.064]);
    blade.rotation.x = 0.32;
  }
  prop.renderOrder = 2;
  const flood = new T.Group();
  root.add(flood);
  flood.position.set(1.29, -0.1, 0.27);
  flood.rotation.y = 1.17;
  cyl(flood, ink, 0.132, 0.138, 0.15, [0, 0, 0]);
  torus(flood, steel, 0.116, 0.021, [0, 0, 0.084]);
  cyl(flood, bulb(0xffffce), 0.105, 0.105, 0.018, [0, 0, 0.093]);
  const deck = new T.Group();
  root.add(deck);
  deck.position.set(1.2, -0.45, 0.04);
  rail(
    deck,
    foil,
    [
      [0, 0, -0.32],
      [0.36, 0, -0.34],
      [0.5, 0, 0],
      [0.36, 0, 0.34],
      [0, 0, 0.32],
    ],
    0.028,
  );
  for (let i = 0; i < 6; i++)
    rail(
      deck,
      steel,
      [
        [0.035 + i * 0.067, 0, -0.32],
        [0.035 + i * 0.067, 0, 0.32],
      ],
      0.012,
    );
  return { root, glass, prop, duct, deck, flood, port: new T.Vector3(portX, portY, wallZ) };
}
