/** Exact stock moving near-water surface, shared by the rescue preview and Blue Whale Express. */
import { Mesh, PlaneGeometry, ShaderMaterial, type Texture } from "three";

export function foregroundWater(photo: Texture) {
  const clock = { value: 0 };
  const surface = new ShaderMaterial({
    uniforms: { time: clock, photo: { value: photo } },
    transparent: true,
    depthWrite: true,
    vertexShader: `
      uniform float time;
      varying vec3 eyePoint;
      varying vec3 stagePoint;
      void main() {
        vec4 w = modelMatrix * vec4(position, 1.);
        float broad = sin(w.x * 1.9 + w.z * 2.4 + time * 2.25) * .033;
        float tight = cos(w.x * 4.7 - w.z * 3.2 - time * 2.6) * .013;
        w.y += (broad + tight) * (1. - smoothstep(3.,11.,length(w.xz)));
        eyePoint = cameraPosition-w.xyz;
        stagePoint = w.xyz;
        gl_Position = projectionMatrix * viewMatrix * w;
      }`,
    fragmentShader: `
      uniform float time;
      varying vec3 eyePoint;
      varying vec3 stagePoint;
      uniform sampler2D photo;
      float ocean(vec2 p) {
        return sin(p.x*2.9+p.y*2.1+time*2.4)*.036 + sin(p.x*4.8-p.y*3.7-time*2.8)*.021
          + cos(p.x*8.3+p.y*5.1+time*4.3)*.012;
      }
      void main() {
        vec2 p=stagePoint.xz;
        float base = ocean(p);
        vec2 ripple = vec2(ocean(p+vec2(.042,0.))-base,ocean(p+vec2(0.,.042))-base)/.042;
        vec3 normal = normalize(vec3(-ripple.x, 1., -ripple.y));
        vec3 ray=normalize(eyePoint);
        vec2 uv = vec2(.295 + p.x*.021 + ripple.x*.013,.231 - p.y*.020 + ripple.y*.013);
        vec3 col=texture2D(photo, clamp(uv, vec2(.075,.08), vec2(.53,.39))).rgb;
        float fresnel=pow(1. - clamp(dot(normal,ray),0.,1.),5.);
        float glint=pow(max(0.,dot(normalize(vec3(-.38,.79,.48)+ray),normal)),64.);
        col = mix(col * (1.02 + base*2.4), vec3(.12,.20,.27), fresnel*.24);
        col += vec3(.36,.42,.45) * glint*.16;
        float edge = 1. - smoothstep(3.3, 9.9, length(p));
        if (edge < .02) discard;
        gl_FragColor=vec4(col,edge);
        #include <colorspace_fragment>
      }`,
  });
  const geometry = new PlaneGeometry(23, 23, 91, 91);
  const sea = new Mesh(geometry, surface);
  sea.rotation.x = -Math.PI / 2;
  sea.renderOrder = -48;
  return { sea, clock };
}
