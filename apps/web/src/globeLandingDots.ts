/** All unselected landings share one WebGL point cloud instead of one mesh per shot. */
import {
  BufferAttribute,
  BufferGeometry,
  type Color,
  type Group,
  Points,
  ShaderMaterial,
  type Vector3,
} from "three";

export function globeLandingDots(root: Group) {
  let geometry = new BufferGeometry();
  const dots = new Points(
    geometry,
    new ShaderMaterial({
      vertexColors: true,
      uniforms: { dotSize: { value: 4 } },
      vertexShader: `
      uniform float dotSize;
      varying vec3 ink;
      void main() {
        ink = color;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0);
        gl_PointSize = dotSize;
      }
    `,
      fragmentShader: `
      varying vec3 ink;
      void main() {
        float r = distance(gl_PointCoord,vec2(0.5));
        if (r > 0.5) discard;
        vec3 base = mix(ink, vec3(0.90), 0.20);
        gl_FragColor = vec4(mix(base,vec3(0.025,0.068,0.053),smoothstep(0.30,0.48,r)),1.0);
        #include <colorspace_fragment>
      }
    `,
    }),
  );
  dots.frustumCulled = false;
  root.add(dots);
  const positions: number[] = [];
  const colors: number[] = [];
  let committed = -1;
  return {
    add(point: Vector3, color: Color): void {
      positions.push(point.x, point.y, point.z);
      colors.push(color.r, color.g, color.b);
    },
    commit(): void {
      if (positions.length === committed) return;
      committed = positions.length;
      let p = geometry.attributes.position;
      let c = geometry.attributes.color;
      if (!p || !c || p.count * 3 < positions.length) {
        geometry.dispose();
        geometry = new BufferGeometry();
        const capacity = Math.max(384, 2 ** Math.ceil(Math.log2(positions.length)));
        p = new BufferAttribute(new Float32Array(capacity), 3);
        c = new BufferAttribute(new Float32Array(capacity), 3);
        geometry.setAttribute("position", p);
        geometry.setAttribute("color", c);
        dots.geometry = geometry;
      }
      p.array.set(positions);
      c.array.set(colors);
      p.needsUpdate = true;
      c.needsUpdate = true;
      geometry.setDrawRange(0, positions.length / 3);
    },
    visible(value: boolean): void {
      dots.visible = value;
    },
    resize(dpr: number): void {
      const uniform = dots.material.uniforms.dotSize;
      if (uniform) uniform.value = Math.max(5, Math.min(11, 6 * dpr));
    },
    dispose(): void {
      geometry.dispose();
      dots.material.dispose();
    },
  };
}
