/** Procedural wave plane, blue-water depth and suspended highlights. */
import * as T from "three";
export const ease = (a, b, x) => {
  const u = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return u * u * (3 - 2 * u);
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
  float high=smoothstep(-.51,.81,d.y);
  float firings=pow(.5+.5*sin(24.*d.x+12.*d.z+time*.58+2.*sin(d.x*8.)),8.);
  float rayField=firings*clamp(d.y+.51,0.,1.)*pow(.5+.5*d.z,2.);
  float depths=fbm(vec2(d.x*7.+d.z*3.8,d.y*9.+time*.018));
  float shaft=pow(.5+.5*sin(37.*d.x+17.*d.z+2.2*depths),3.)*smoothstep(-.60,.49,d.y);
  vec3 deep=vec3(.061,.20,.195)*rayField+vec3(.041,.112,.13)*shaft+mix(vec3(.014,.062,.123),vec3(.13,.42,.51),high)+sun*.245*vec3(.55,1.,1.);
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
        float surfaceFade = 1.-smoothstep(10.,58.,length(cameraPosition.xz-p));
        gl_FragColor=vec4(mix(dry,under,wet),mix(.98,(.23+.15*reflectivity)*surfaceFade,wet));
      }`,
  });
  const surface = new T.Mesh(plane, sea);
  surface.renderOrder = 8;
  parent.add(surface);
  // This stage is only used below water; above it swaps to stock ocean.
  return (t, sub, viewer) => {
    dome.position.copy(viewer);
    sky.uniforms.time.value = t;
    sea.uniforms.sub.value.set(sub.x, sub.z);
    sea.uniforms.time.value = t;
  };
}
