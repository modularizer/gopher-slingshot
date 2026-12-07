/** An irregular eroded caldera: one continuous basalt mesh, talus, and a deep lava lake. */
import {
  BufferGeometry,
  Color,
  CylinderGeometry,
  DodecahedronGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  ShaderMaterial,
  SphereGeometry,
  BackSide,
  Vector2,
} from "three";

const TAU = Math.PI * 2;
export const calderaSeed = (n: number) => {
  const h = Math.sin(n * 91.671 + 4.619) * 43758.5453;
  return h - Math.floor(h);
};

const rim = (a: number) => 5.45 + 0.45 * Math.sin(3 * a + 1) + 0.19 * Math.cos(7 * a);
const ridge = (a: number) =>
  1.82 +
  0.66 * Math.sin(3 * a + 0.3) +
  0.42 * Math.sin(7 * a + 1.6) +
  0.26 * Math.cos(15 * a + 2.3);

const profile = [
  [1.7, -5.25, 0.05],
  [2.6, -4.92, 0.12],
  [3.2, -4.12, 0.16],
  [3.33, -3.47, 0.23],
  [3.69, -3.21, 0.31],
  [3.81, -2.51, 0.38],
  [4.22, -2.07, 0.52],
  [4.37, -1.27, 0.65],
  [4.75, -0.32, 0.75],
  [4.88, 0.51, 0.83],
  [5.12, 1.15, 0.92],
  [5.45, 1.82, 1],
  [5.89, 1.52, 0.94],
  [6.4, 1.22, 0.83],
  [7.2, 0.53, 0.71],
  [8.35, -0.11, 0.55],
  [10.4, -1.24, 0.43],
  [13.3, -2.39, 0.28],
  [18.0, -3.49, 0.16],
  [24, -4.35, 0.08],
  [32, -5.08, 0.02],
] as const;

function surfacePoint(index: number, a: number, jitter: number) {
  const [radius, height, influence] = profile[index] ?? profile[0];
  const furrows = Math.sin(19 * a + 0.42 * index) * 0.17 + Math.sin(36 * a - 0.1 * index) * 0.075;
  const r = radius + (rim(a) - 5.45) * influence + furrows * (radius > 6 ? 2.1 : 1) + jitter * 0.23;
  return {
    x: r * Math.cos(a),
    z: r * Math.sin(a) * 0.87,
    y: height + (ridge(a) - 1.82) * influence + jitter * (radius > 6 ? 0.52 : 0.28),
  };
}

function rockShell(): Mesh {
  const positions: number[] = [],
    colors: number[] = [],
    index: number[] = [];
  const sectors = 136;
  const lavaOld = new Color("#585055"),
    basalt = new Color("#2b2b39"),
    ash = new Color("#6e635e");
  const iron = new Color("#926357");
  const sample = new Color();
  for (let row = 0; row < profile.length; row++) {
    for (let i = 0; i < sectors; i++) {
      const a = (i * TAU) / sectors + 0.009 * Math.sin(row * 0.68),
        noise = calderaSeed(19 * i + 11 * row) - 0.5;
      const p = surfacePoint(row, a, noise);
      positions.push(p.x, p.y, p.z);
      const layer = 0.56 + 0.27 * Math.sin(row * 2.4 + 0.5 * Math.sin(a * 4)) + noise * 0.25;
      const ochre = row < 13 ? 0.38 + 0.33 * Math.cos(row * 1.71 + 0.4 * Math.sin(a * 5)) : 0;
      sample
        .copy(basalt)
        .lerp(lavaOld, layer)
        .lerp(row < 13 ? iron : ash, ochre + Math.max(0, Math.sin(a * 6 + row)) * 0.17)
        .multiplyScalar(0.83 + 0.32 * calderaSeed(i * 23 - row * 3));
      colors.push(sample.r, sample.g, sample.b);
    }
  }
  for (let row = 0; row < profile.length - 1; row++) {
    for (let i = 0; i < sectors; i++) {
      const a = row * sectors + i,
        b = row * sectors + ((i + 1) % sectors);
      const c = a + sectors,
        d = b + sectors;
      index.push(a, b, c, b, d, c);
    }
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const rock = new MeshStandardMaterial({
    side: DoubleSide,
    flatShading: true,
    roughness: 1,
    vertexColors: true,
  });
  rock.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 vRock;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n vRock=position;",
      );
    shader.fragmentShader =
      "varying vec3 vRock;\n" +
      noiseGLSL +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
      vec2 pRock = vec2(vRock.x+vRock.z*.8, vRock.y);
      float folds=fbm(pRock*vec2(.6,2.1));
      float sediment=sin(18.*(vRock.y + folds*.19 + vRock.x*.021 - vRock.z*.017));
      float pores=noise(pRock*65.);
      float flake=fbm(pRock*vec2(9.,21.));
      diffuseColor.rgb*=.77+.23*flake+.21*pores-.13*smoothstep(.68,.92,sediment);
      diffuseColor.rgb=mix(diffuseColor.rgb,diffuseColor.rgb*vec3(1.15,.93,.8),
        smoothstep(.42,.66,folds)*.67);`,
      );
  };
  return new Mesh(geometry, rock);
}

function rubble(): Group {
  const root = new Group();
  const stub = new Object3D(),
    tint = new Color();
  const basalt = new MeshStandardMaterial({ roughness: 0.98, flatShading: true });
  const columns = new InstancedMesh(new CylinderGeometry(0.6, 1, 1, 6, 1), basalt, 130);
  const rocks = new InstancedMesh(new DodecahedronGeometry(1, 0), basalt, 260);
  for (let i = 0; i < columns.count; i++) {
    const lane = 8 + (i % 4),
      a = (i * TAU) / columns.count;
    const p = surfacePoint(lane, a, 0);
    const w = 0.12 + 0.19 * calderaSeed(i * 5),
      h = 0.37 + 0.9 * calderaSeed(i * 7);
    stub.position.set(p.x * 0.995, p.y - h * 0.28, p.z * 0.995);
    stub.rotation.set(Math.sin(a) * 0.16, calderaSeed(i * 9) * TAU, -Math.cos(a) * 0.16);
    stub.scale.set(w, h, w * 0.79);
    stub.updateMatrix();
    columns.setMatrixAt(i, stub.matrix);
    columns.setColorAt(
      i,
      tint.set("#53505a").lerp(new Color("#805b57"), calderaSeed(i * 3) * 0.64),
    );
  }
  const tuff = new Color("#745d55"),
    slag = new Color("#35343d");
  for (let i = 0; i < rocks.count; i++) {
    const a = i * 2.39996,
      p = surfacePoint(2 + Math.floor(calderaSeed(i * 10) * 17), a, 0);
    const size = 0.065 + 0.48 * calderaSeed(i * 3) ** 2.4;
    stub.position.set(p.x, p.y - size * 0.31, p.z);
    stub.rotation.set(calderaSeed(i * 2) * TAU, calderaSeed(i * 7) * TAU, calderaSeed(i * 5) * 1.1);
    stub.scale.set(size, size * (0.52 + calderaSeed(i) * 1.2), size * 0.77);
    stub.updateMatrix();
    rocks.setMatrixAt(i, stub.matrix);
    rocks.setColorAt(i, tint.copy(slag).lerp(tuff, calderaSeed(i * 6)));
  }
  root.add(columns, rocks);
  return root;
}

const noiseGLSL = `
float rnd(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){
  vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(rnd(i),rnd(i+vec2(1,0)),f.x),mix(rnd(i+vec2(0,1)),rnd(i+1.),f.x),f.y);
}
float fbm(vec2 p){
  return .50*noise(p)+.29*noise(p*2.03)+.14*noise(p*4.19)+.07*noise(p*8.07);
}
`;

function moltenLake() {
  const uniforms = { clock: { value: 0 }, pressure: { value: 0 } };
  const mat = new ShaderMaterial({
    side: DoubleSide,
    uniforms,
    vertexShader: `varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
      varying vec2 vUv; uniform float clock, pressure;
      ${noiseGLSL}
      float cell(vec2 p) {
        vec2 ip=floor(p), fp=fract(p); float a=8., b=9.;
        for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
          vec2 off=vec2(float(x),float(y)), q=ip+off;
          vec2 d=off+vec2(rnd(q),rnd(q+177.))*.82+.09-fp;
          float z=dot(d,d);
          if(z<a){b=a;a=z;} else if(z<b){b=z;}
        }
        return b-a;
      }
      void main(){
        vec2 uv=vUv*2.-1.;
        float r=length(uv*vec2(1.,1.1));
        if(r>.91+.06*noise(uv*9.)) discard;
        vec2 flow=uv*vec2(12.,10.)+vec2(clock*.21,clock*-.15);
        flow+=(vec2(fbm(uv*4.+clock*.12),fbm(uv*5.-clock*.14))-.5)*3.;
        float fracture=1.-smoothstep(.014,.129,cell(flow));
        float ember=pow(fbm(flow*vec2(1.,.6)),1.2);
        vec3 stone=mix(vec3(.026,.012,.021),vec3(.26,.077,.033),ember);
        vec3 melt=mix(vec3(.67,.039,.007),vec3(1.00,.58,.16),ember);
        float pulse=exp(-8.*r*r)*pressure;
        vec3 c=mix(stone,melt,fracture*.83+.1)+pulse*vec3(.68,.22,.035);
        float edge=smoothstep(.63,.96,r);
        gl_FragColor=vec4(mix(c,stone,edge*.61),1.);
        #include <colorspace_fragment>
      }`,
  });
  const lake = new Mesh(new PlaneGeometry(5.25, 4.58), mat);
  lake.rotation.x = -Math.PI / 2;
  lake.position.y = -4.94;
  return {
    lake,
    update: (t: number, heat: number): void => {
      uniforms.clock.value = t;
      uniforms.pressure.value = heat;
    },
  };
}

function twilight() {
  return new Mesh(
    new SphereGeometry(91, 40, 24),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      uniforms: { sun: { value: new Vector2(-0.8, -0.6) } },
      vertexShader: `varying vec3 vP; void main(){vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
      varying vec3 vP; uniform vec2 sun; ${noiseGLSL}
      void main(){
        vec3 d=normalize(vP); float h=d.y;
        vec3 c=mix(vec3(.54,.30,.29),vec3(.088,.136,.27),smoothstep(-.17,.63,h));
        float light=pow(max(0.,dot(normalize(d.xz),sun)),6.)*exp(-3.*abs(h-.04));
        c+=vec3(.35,.16,.066)*light;
        vec2 q=d.xz/max(.18,abs(h+.31));
        float clouds=smoothstep(.51,.68,fbm(q*5.+vec2(7.,12.)));
        c=mix(c,vec3(.31,.23,.30)+light*vec3(.34,.18,.14),.66*clouds*smoothstep(-.11,.04,h));
        gl_FragColor=vec4(c,1.);
        #include <colorspace_fragment>
      }`,
    }),
  );
}

function horizon() {
  const peaks = new Group();
  for (const [row, radius, color] of [
    [0, 28, "#645f79"],
    [1, 49, "#8d788a"],
  ] as const) {
    const positions: number[] = [],
      indices: number[] = [];
    for (let i = 0; i <= 160; i++) {
      const a = (i * TAU) / 160;
      const layers =
        1.25 * Math.sin(9 * a + row * 14) +
        0.83 * Math.sin(16 * a) +
        1.5 * (0.65 * calderaSeed(8 * Math.floor(i / 3) + row) + 0.35 * calderaSeed(i * 13)) +
        4.4 * (0.5 + 0.5 * Math.sin(5 * a + 1.2)) ** 4;
      const y = -5.3 + Math.max(0.4, layers) * (row ? 1.65 : 0.92);
      positions.push(
        radius * Math.cos(a),
        y,
        radius * Math.sin(a),
        radius * Math.cos(a),
        -65,
        radius * Math.sin(a),
      );
      if (i !== 0) indices.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2, i * 2 + 1, i * 2 - 1);
    }
    const g = new BufferGeometry();
    g.setAttribute("position", new Float32BufferAttribute(positions, 3));
    g.setIndex(indices);
    g.computeVertexNormals();
    peaks.add(
      new Mesh(
        g,
        new MeshStandardMaterial({
          color,
          side: DoubleSide,
          roughness: 1,
          emissive: color,
          emissiveIntensity: 0.25,
        }),
      ),
    );
  }
  return peaks;
}

export function buildCaldera() {
  const root = new Group();
  root.name = "Fictional basalt caldera";
  const pool = moltenLake();
  root.add(twilight(), horizon(), rockShell(), rubble(), pool.lake);
  return { root, melt: pool.update };
}
