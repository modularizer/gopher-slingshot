/** A soft distant cloud field for day-flight closeups; it cannot fog the actors. */
import {
  BackSide,
  Mesh,
  ShaderMaterial,
  SphereGeometry,
  type PerspectiveCamera,
  type Scene,
} from "three";

export function createDaylightGagSky(scene: Scene) {
  const globe = new Mesh(
    new SphereGeometry(84, 24, 12),
    new ShaderMaterial({
      side: BackSide,
      depthWrite: false,
      vertexShader: `
        varying vec3 ray;
        void main() {
          ray = position;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
        }`,
      fragmentShader: `
        varying vec3 ray;
        float rand2(vec2 p) {return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
        float noise(vec2 p) {
          vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
          return mix(mix(rand2(i),rand2(i+vec2(1.,0.)),f.x),
                     mix(rand2(i+vec2(0.,1.)),rand2(i+vec2(1.)),f.x),f.y);
        }
        void main() {
          vec3 d=normalize(ray);
          vec2 p=vec2(atan(d.z,d.x)*5.,d.y*29.);
          float n=noise(p)*.63+noise(p*2.)*.25+noise(p*4.)*.12;
          float wisps=smoothstep(.57,.78,n)*smoothstep(-.6,-.18,d.y)*(1.-smoothstep(.33,.78,d.y));
          vec3 sky=mix(vec3(.50,.70,.83),vec3(.11,.36,.68),smoothstep(-.4,.7,d.y));
          vec3 cloud=mix(vec3(.62,.76,.89),vec3(.96,.975,1.),smoothstep(.59,.77,n));
          gl_FragColor=vec4(mix(sky,cloud,wisps),1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    }),
  );
  globe.frustumCulled = false;
  globe.renderOrder = -81;
  globe.visible = false;
  scene.add(globe);
  return (visible: boolean, camera: PerspectiveCamera): void => {
    globe.visible = visible;
    if (visible) globe.position.copy(camera.position);
  };
}
