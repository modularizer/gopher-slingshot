/** Ground the contact patch without stretching photographed buildings into the street. */
import {
  BufferGeometry,
  CircleGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  ShaderMaterial,
  SphereGeometry,
  type PerspectiveCamera,
  type Scene,
  type Texture,
  Vector2,
  Vector3,
} from "three";
import { contactShadow } from "./dioramaFloor";
import type { LandingPhotoAnchor } from "./landingPhotoFrame";

function floorPatch(texture: Texture, height: number) {
  const uniforms = {
    photo: { value: texture },
    opacity: { value: 0 },
    cameraHeight: { value: height },
    hole: { value: new Vector2() },
    hasHole: { value: 0 },
  };
  const material = new ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    toneMapped: false,
    vertexShader: `
      varying vec2 floorPoint;
      void main() {
        floorPoint = position.xz;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
      }`,
    fragmentShader: `
      uniform sampler2D photo;
      uniform float opacity, cameraHeight, hasHole;
      uniform vec2 hole;
      varying vec2 floorPoint;
      void main() {
        vec3 ray = normalize(vec3(floorPoint.x, -cameraHeight, floorPoint.y));
        float u = fract(atan(-ray.z, -ray.x) * .15915494 + 1.);
        float v = asin(clamp(ray.y, -1., 1.)) * .31830989 + .5;
        float edge = (1. - smoothstep(1.75, 4.2, length(floorPoint))) *
          mix(1., smoothstep(.51, .7, length(floorPoint - hole)), hasHole);
        gl_FragColor = vec4(texture2D(photo, vec2(u, v)).rgb, opacity * edge);
        #include <colorspace_fragment>
      }`,
  });
  const geometry = new CircleGeometry(4.2, 48);
  geometry.rotateX(-Math.PI / 2);
  const mesh = new Mesh(geometry, material);
  mesh.renderOrder = -58;
  return { mesh, uniforms };
}

export function landingPhotoSurface(
  texture: Texture,
  northRotation: number,
  captureHeight?: number,
) {
  const height = Math.max(1.4, Math.min(3, captureHeight ?? 2.15));
  const geometry = new SphereGeometry(1, 48, 24);
  geometry.scale(1, 1, -1);
  const dome = new Mesh(
    geometry,
    new MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      fog: false,
      toneMapped: false,
    }),
  );
  dome.frustumCulled = false;
  dome.renderOrder = -60;
  const floor = floorPatch(texture, height);
  const shadow = new Group();
  const floorOffset = new Vector3();
  const up = new Vector3(0, 1, 0);
  const disposeShadow = contactShadow(shadow);
  const pad = shadow.children[0];
  return {
    paint(
      scene: Scene,
      camera: PerspectiveCamera,
      amount: number,
      rider: Vector3,
      anchor?: LandingPhotoAnchor,
      water = false,
    ): void {
      if (dome.parent !== scene) scene.add(dome);
      dome.material.opacity = amount;
      dome.rotation.y = northRotation + (water ? 0 : (anchor?.rotationY ?? 0));
      dome.scale.setScalar(Math.min(104, camera.far * 0.79));
      if (anchor) {
        dome.position.copy(anchor.point);
        dome.position.y += height;
        if (!water) {
          paintFloor(scene, anchor, amount);
          paintShadow(scene, rider, anchor, amount);
        }
      } else dome.position.copy(camera.position);
    },
    remove(): void {
      dome.removeFromParent();
      floor.mesh.removeFromParent();
      shadow.removeFromParent();
    },
    dispose(): void {
      this.remove();
      dome.geometry.dispose();
      dome.material.dispose();
      floor.mesh.geometry.dispose();
      floor.mesh.material.dispose();
      disposeShadow();
      if (pad instanceof Mesh && pad.material instanceof MeshBasicMaterial) {
        if (pad.geometry instanceof BufferGeometry) pad.geometry.dispose();
        pad.material.dispose();
      }
    },
  };

  function paintFloor(scene: Scene, anchor: LandingPhotoAnchor, amount: number): void {
    floor.mesh.position.copy(anchor.point);
    floor.mesh.rotation.y = dome.rotation.y;
    floor.uniforms.hasHole.value = anchor.hole ? 1 : 0;
    if (anchor.hole) {
      floorOffset.copy(anchor.hole).sub(anchor.point).applyAxisAngle(up, -dome.rotation.y);
      floor.uniforms.hole.value.set(floorOffset.x, floorOffset.z);
      floor.mesh.position.y += 0.012;
    }
    floor.uniforms.opacity.value = amount;
    if (floor.mesh.parent !== scene) scene.add(floor.mesh);
  }

  function paintShadow(scene: Scene, rider: Vector3, anchor: LandingPhotoAnchor, amount: number) {
    const clearance = Math.max(0, rider.y - anchor.point.y);
    if (shadow.parent !== scene) scene.add(shadow);
    shadow.position.set(rider.x, anchor.point.y, rider.z);
    shadow.scale.setScalar(1 + clearance * 0.35);
    if (pad instanceof Mesh && pad.material instanceof MeshBasicMaterial)
      pad.material.opacity = amount * Math.max(0, 1 - clearance / 3);
  }
}
