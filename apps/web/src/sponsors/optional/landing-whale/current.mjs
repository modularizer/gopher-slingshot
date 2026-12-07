/** Suspended water column: parallax marine snow, dappled light, and breath bubbles. */
import * as T from "three";
const t0 = (i) => {
  const q = Math.sin(i * 9931.3 + 1.71) * 73198.234;
  return q - Math.floor(q);
};
export function current(scene) {
  const count = 360;
  const pos = new Float32Array(count * 3),
    prop = new Float32Array(count);
  for (let i = 0; i < count; i++) {
    pos[i * 3] = (t0(i * 6) - 0.5) * 26;
    pos[i * 3 + 1] = t0(i * 6 + 1) * -9 + 0.18;
    pos[i * 3 + 2] = (t0(i * 6 + 2) - 0.65) * 24;
    prop[i] = t0(i * 6 + 4);
  }
  const specks = new T.BufferGeometry();
  specks.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
  specks.setAttribute("seed", new T.Float32BufferAttribute(prop, 1));
  const coat = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    uniforms: { t: { value: 0 } },
    vertexShader: `attribute float seed; uniform float t; varying float opacity;
  void main(){
   vec3 v=position+vec3(.36*sin(t*.29+seed*120.)+.04*t,.11*sin(t*.91+seed*32.)+.057*t,.12*cos(t*.5+seed*47.));
   vec4 from=modelViewMatrix*vec4(v,1.);
   gl_Position=projectionMatrix*from;
   gl_PointSize=clamp((6.0+31.0*pow(seed,5.))/(-from.z),.60,7.0);
   opacity=smoothstep(1.6,5.,-from.z)*(1.-smoothstep(15.,31.,-from.z))*.48;
  }`,
    fragmentShader: `varying float opacity; void main(){
   float r=length(2.*gl_PointCoord-1.);
   gl_FragColor=vec4(.50,.89,.95,(1.-smoothstep(.07,1.,r))*opacity);
  }`,
  });
  const glitter = new T.Points(specks, coat);
  glitter.renderOrder = 1;
  scene.add(glitter);
  const bubblePaint = new T.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    vertexShader: `varying vec3 N; void main(){
   N=normalize(normalMatrix*normal);
   gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
  }`,
    fragmentShader: `varying vec3 N;void main(){
   float fres=pow(1.-clamp(N.z,0.,1.),2.4);
   float bright=max(0.,dot(N,vec3(-.5,.73,.47)));
   gl_FragColor=vec4(.62+.31*bright,.83+.15*bright,.91+.07*bright,.046+.56*fres+.21*pow(bright,12.));
  }`,
  });
  const bubbles = new T.InstancedMesh(new T.SphereGeometry(1, 16, 12), bubblePaint, 74);
  bubbles.frustumCulled = false;
  bubbles.renderOrder = 6;
  scene.add(bubbles);
  const xy = new T.Object3D();
  return (t, wet, actor, whale) => {
    coat.uniforms.t.value = t;
    glitter.visible = bubbles.visible = wet;
    if (!wet) return;
    for (let i = 0; i < bubbles.count; i++) {
      const bot = i > 35,
        q = (t * (0.22 + 0.49 * t0(i + 71)) + t0(i + 3)) % 1;
      const origin = bot ? whale : actor;
      xy.position.set(
        origin.x + (bot ? -1.82 : 0) + (t0(i * 3 + 46) - 0.5) * (0.22 + q * 1.4),
        origin.y + (bot ? -0.075 : 0.48) + q * (bot ? 2.7 : 1.82),
        origin.z + (t0(i * 3 + 31) - 0.5) * (0.48 + q * 0.88),
      );
      const size =
        (0.013 + 0.041 * Math.pow(t0(i + 76), 2)) *
        (0.68 + 0.41 * q) *
        T.MathUtils.smoothstep(xy.position.y, -3.2, -2.98) *
        (1 - T.MathUtils.smoothstep(xy.position.y, -0.41, -0.12));
      xy.scale.set(size, size * (1.0 + 0.14 * Math.sin(t * 11 + i)), size);
      xy.updateMatrix();
      bubbles.setMatrixAt(i, xy.matrix);
    }
    bubbles.instanceMatrix.needsUpdate = true;
  };
}
