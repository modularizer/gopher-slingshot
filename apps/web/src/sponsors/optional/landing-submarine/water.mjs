/** Procedural wave plane, blue-water depth and suspended highlights. */
import * as T from "three";
export const ease = (a, b, x) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
};
const rng = (i) => {
  const q = Math.sin(i * 361.783 + 78.31) * 15875.81;
  return q - Math.floor(q);
};
const noise = `
float hash(vec2 p){return fract(sin(dot(p,vec2(38.9,199.1)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float fbm(vec2 p){return .51*n(p)+.28*n(p*2.03)+.12*n(p*4.41)+.06*n(p*8.21);}
`;
const skyvert = `varying vec3 world; void main(){world=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`;
const skyfrag = `varying vec3 world;
uniform float wet; uniform float time;
${noise}
void main(){
  vec3 d=normalize(world);
  float sun=pow(max(0.,dot(normalize(vec3(-.27,.86,-.44)),d)),11.);
  float high=smoothstep(-.70,.65,d.y);
  float firings=pow(.5+.5*sin(24.*d.x+12.*d.z+time*.58+2.*sin(d.x*8.)),8.);
  float rayField=firings*clamp(d.y+.51,0.,1.)*pow(.5+.5*d.z,2.);
  vec3 deep=vec3(.12,.255,.20)*rayField+mix(vec3(.015,.083,.14),vec3(.105,.36,.43),high)+sun*.245*vec3(.55,1.,1.);
  vec2 cloudCoord=d.xz/(.29+max(d.y,.02))*2.;
  float cloud=smoothstep(.48,.72,fbm(cloudCoord+vec2(time*.019,1.2)))*smoothstep(-.1,.30,d.y);
  vec3 dry=mix(vec3(.76,.88,.91),vec3(.21,.51,.74),smoothstep(-.055,.82,d.y));
  dry=mix(dry,vec3(.93,.965,.974),cloud)+vec3(.11,.10,.073)*sun;
  gl_FragColor=vec4(mix(dry,deep,wet),1.);
}`;
const waves = `
float w(vec2 p,float t){return sin(p.x*2.1+p.y*.90+t*1.72)*.092+
sin(p.x*-.57+p.y*3.99-t*2.11)*.057+
sin(p.x*4.79-p.y*1.06+t*2.79)*.026+
sin(p.x*9.86+p.y*4.34+t*3.2)*.016;}
`;
export function water(parent) {
  const sky = new T.ShaderMaterial({
    side: T.BackSide,
    depthWrite: false,
    uniforms: { wet: { value: 1 }, time: { value: 0 } },
    vertexShader: skyvert,
    fragmentShader: skyfrag,
  });
  const dome = new T.Mesh(new T.SphereGeometry(72, 44, 36), sky);
  dome.renderOrder = -100;
  parent.add(dome);
  const plane = new T.PlaneGeometry(114, 114, 160, 160);
  plane.rotateX(-Math.PI / 2);
  const sea = new T.ShaderMaterial({
    side: T.DoubleSide,
    transparent: true,
    depthWrite: false,
    uniforms: {
      time: { value: 0 },
      wake: { value: 0 },
      sub: { value: new T.Vector2() },
      wet: { value: 1 },
    },
    vertexShader: `varying vec3 world; uniform float time; ${waves}
      void main(){world=position;world.y+=w(position.xz,time);gl_Position=projectionMatrix*modelViewMatrix*vec4(world,1.);}`,
    fragmentShader: `uniform float time, wake, wet; uniform vec2 sub; varying vec3 world; ${waves} ${noise}
      void main(){
        vec2 p=world.xz;float d=.024;
        vec3 normal=normalize(vec3(w(p-vec2(d,0),time)-w(p+vec2(d,0),time),2.*d,w(p-vec2(0,d),time)-w(p+vec2(0,d),time)));
        vec3 sight=normalize(cameraPosition-world);
        float reflectivity=pow(1.-max(.0,abs(dot(normal,sight))),4.);
        float farFog=smoothstep(16.,88.,length(cameraPosition.xz-p));
        float glint=pow(max(0.,dot(reflect(-normalize(vec3(-.32,.84,.20)),normal),sight)),48.);
        vec2 delta=p-sub;
        float ripple=length(delta*vec2(.69,1.41));
        float froth1=exp(-pow((ripple-.85)*4.5,2.))*smoothstep(.31,.69,fbm(delta*12.+time*.53));
        float froth2=exp(-pow((ripple-1.24)*7.5,2.))*smoothstep(.30,.72,fbm(delta*8.-time*.39));
        float wakeLine=exp(-pow((abs(delta.y)-.25-abs(delta.x)*.32)*4.1,2.))*exp(max(-5.,delta.x)*.42)*(1.-smoothstep(-.23,.3,delta.x));
        float froth=clamp((froth1+froth2*.81+wakeLine*.67)*wake,0.,.79);
        vec3 near=mix(vec3(.039,.26,.34),vec3(.48,.71,.79),reflectivity)+(glint*.95)*vec3(1.,.93,.73);
        near=mix(near,vec3(.79,.92,.95),froth*.97);
        vec3 dry=mix(near,vec3(.73,.857,.906),farFog*.90);
        float waveNoise=fbm(p*4.1+vec2(time*.21,-time*.68));
        vec3 under=vec3(.13,.49,.56)+vec3(.29,.27,.20)*pow(waveNoise,3.)*1.7;
        gl_FragColor=vec4(mix(dry,under,wet),mix(.98,.24+.14*reflectivity,wet));
      }`,
  });
  const surface = new T.Mesh(plane, sea);
  surface.renderOrder = 8;
  parent.add(surface);
  const bubbles = new T.InstancedMesh(
    new T.SphereGeometry(1, 10, 6),
    new T.MeshPhysicalMaterial({
      color: 0xc8f4ff,
      metalness: 0.19,
      roughness: 0.17,
      transparent: true,
      opacity: 0.36,
      depthWrite: false,
    }),
    160,
  );
  const mist = new T.InstancedMesh(
    new T.SphereGeometry(1, 9, 5),
    new T.MeshBasicMaterial({
      color: 0xd7f1f5,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    }),
    170,
  );
  bubbles.frustumCulled = mist.frustumCulled = false;
  bubbles.renderOrder = 7;
  mist.renderOrder = 9;
  parent.add(bubbles, mist);
  const matrix = new T.Object3D();
  function fillBatch(mesh, i, x, y, z, scale, vertical = 1) {
    matrix.position.set(x, y, z);
    matrix.scale.set(scale, scale * vertical, scale);
    matrix.updateMatrix();
    mesh.setMatrixAt(i, matrix.matrix);
  }
  return (t, wet, sub, viewer) => {
    const wake = ease(5.45, 6.76, t) * (1 - 0.4 * ease(7.8, 9.1, t));
    dome.visible = surface.visible = wet > 0.01;
    dome.position.copy(viewer);
    sky.uniforms.wet.value = wet;
    sky.uniforms.time.value = t;
    sea.uniforms.wet.value = wet;
    sea.uniforms.wake.value = wake;
    sea.uniforms.sub.value.set(sub.x, sub.z);
    sea.uniforms.time.value = t;
    bubbles.visible = wet > 0.01;
    mist.visible = t > 5.1;
    if (bubbles.visible)
      for (let i = 0; i < bubbles.count; i++) {
        const wash = i < 108,
          q = (t * (0.17 + rng(i + 411) * 0.21) + rng(i + 521)) % 1;
        const x = wash
          ? (rng(i + 303) - 0.5) * 17
          : sub.x - 1.4 - q * 2.1 + (rng(i + 551) - 0.5) * q * 0.92;
        const z = wash
          ? (rng(i + 112) - 0.5) * 12
          : sub.z + (rng(i + 575) - 0.5) * (0.31 + q * 1.28);
        const y = wash ? -6 + q * 6.2 : Math.min(0.11, sub.y + (q - 0.08) * 1.4);
        const size = (wash ? 0.016 : 0.026) + rng(i + 31) * (wash ? 0.042 : 0.065);
        fillBatch(bubbles, i, x + 0.071 * Math.sin(12 * q + i), y, z, size, 0.72 + 0.51 * q);
      }
    if (mist.visible)
      for (let i = 0; i < mist.count; i++) {
        const a = 6.283 * rng(i + 93),
          s = rng(i + 81);
        const u = Math.max(0, (t - 5.88 - rng(i + 94) * 0.37) * 1.19);
        const go = Math.min(1, u);
        const arc = Math.sin(Math.PI * go) * (0.35 + s * 1.46) * wake;
        const x =
          sub.x +
          Math.cos(a) * (s + 0.62) +
          go * Math.cos(a) * (s * 1.19 + 0.61) -
          (i % 4 === 0 ? go * 0.74 : 0);
        const z = sub.z + Math.sin(a) * (s * 0.62 + 0.24) + go * Math.sin(a) * (0.21 + s * 1.51);
        const size = go === 1 || go === 0 ? 0.000001 : 0.015 + 0.045 * rng(i + 14);
        fillBatch(mist, i, x, arc - 0.084, z, size, 1.03 + arc * 0.42);
      }
    bubbles.instanceMatrix.needsUpdate = mist.instanceMatrix.needsUpdate = true;
  };
}

export function searchlight(scene) {
  const geometry = new T.ConeGeometry(1, 1, 44, 1, true);
  geometry.translate(0, -0.5, 0);
  const paint = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    side: T.DoubleSide,
    blending: T.AdditiveBlending,
    uniforms: { strength: { value: 0 } },
    vertexShader: `varying vec2 v; void main(){v=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 v;uniform float strength;
     void main(){float soft=sin(clamp(v.y,0.,1.)*3.14159);
     float light=.18*soft*strength; gl_FragColor=vec4(.32,.77,.71,light);}`,
  });
  const cone = new T.Mesh(geometry, paint);
  cone.renderOrder = 6;
  scene.add(cone);
  const spot = new T.SpotLight(0xf7ffd7, 0, 10, 0.28, 0.55, 1.2);
  scene.add(spot, spot.target);
  const axis = new T.Vector3(0, -1, 0),
    direction = new T.Vector3();
  return (from, to, strength) => {
    cone.visible = strength > 0.005;
    paint.uniforms.strength.value = strength;
    direction.copy(to).sub(from);
    const d = direction.length();
    cone.position.copy(from);
    cone.quaternion.setFromUnitVectors(axis, direction.normalize());
    cone.scale.set(d * 0.22, d, d * 0.22);
    spot.position.copy(from);
    spot.target.position.copy(to);
    spot.intensity = 22 * strength;
  };
}
