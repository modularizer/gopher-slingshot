/** Feathered ground contact in the replay renderer, which does not use shadow maps. */
import { Mesh, PlaneGeometry, ShaderMaterial } from "three";

export function createDinosaurShadow(width: number, depth: number) {
  const material = new ShaderMaterial({
    transparent: true,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    uniforms: { strength: { value: 0 } },
    vertexShader: `
      varying vec2 point;
      void main() {
        point = uv*2.0 - 1.0;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
      }
    `,
    fragmentShader: `
      varying vec2 point;
      uniform float strength;
      void main() {
        float r = dot(point,point);
        float edge = 1.0-smoothstep(.035,1.0,r);
        gl_FragColor = vec4(.036,.029,.018,strength*edge*edge);
      }
    `,
  });
  const mesh = new Mesh(new PlaneGeometry(width, depth), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.renderOrder = 3;
  return {
    mesh,
    update(visible: boolean, amount: number): void {
      mesh.visible = visible;
      if (material.uniforms.strength) material.uniforms.strength.value = amount;
    },
    dispose(): void {
      mesh.removeFromParent();
      mesh.geometry.dispose();
      material.dispose();
    },
  };
}
