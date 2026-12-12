/** Follow the charted landing on the same Earth, stage the gopher, then leave the marker centered. */
import {
  Group,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  PointLight,
  Quaternion,
  RingGeometry,
  Vector3,
  type Scene,
} from "three";
import { playCue } from "./audio/gameAudio";
import { animateGlobeGopher } from "./globeLandingRig";
import { globeLandingLens } from "./globeLandingLens";
import { globeLandingBeat, landingFlybySeconds } from "./globeLandingTiming";
import { loadReplayGopher, type GopherModel } from "./gopher/gopherModel";

export async function prepareGlobeGopher(costume: string): Promise<GopherModel> {
  return loadReplayGopher(costume);
}

function buildStage(scene: Scene, point: Vector3, gopher: GopherModel) {
  const stage = new Group();
  stage.position.copy(point).multiplyScalar(0.991);
  stage.scale.setScalar(0.092);
  const vertical = point.clone().normalize();
  const across = new Vector3(0, 1, 0).cross(vertical);
  if (across.lengthSq() < 0.008) across.set(1, 0, 0).cross(vertical);
  across.normalize();
  const forward = across.clone().cross(vertical).normalize();
  stage.quaternion.setFromRotationMatrix(new Matrix4().makeBasis(across, vertical, forward));
  const key = new PointLight(0xffdbad, 0.11, 0.54, 2);
  key.position.set(-1.0, 1.58, 2.55);
  const edge = new PointLight(0xbdedff, 0.053, 0.42, 2);
  edge.position.set(1.15, 1.46, -0.45);
  const footing = new Mesh(
    new RingGeometry(0.28, 0.31, 42),
    new MeshBasicMaterial({ color: 0xa9ebce, opacity: 0.64, transparent: true, depthWrite: false }),
  );
  footing.rotation.x = -Math.PI / 2;
  footing.position.y = 0.009;
  stage.add(gopher.root, key, edge, footing);
  stage.visible = false;
  scene.add(stage);
  return { stage, vertical, forward, key, edge, footing };
}

function globeOrbit(start: Vector3, radial: Vector3) {
  const from = start.clone().normalize();
  const angle = new Quaternion().setFromUnitVectors(from, radial);
  const part = new Quaternion();
  const aim = new Vector3();
  return (blend: number, distance: number, out: Vector3) => {
    part.identity().slerp(angle, blend);
    out.copy(aim.copy(from).applyQuaternion(part)).multiplyScalar(distance);
  };
}

/** The only camera added is a helper for smooth orientation; rendering stays on the globe canvas. */
export function beginGlobeLanding(
  globe: Scene,
  camera: PerspectiveCamera,
  point: Vector3,
  gopher: GopherModel,
) {
  const { stage, vertical, forward, key, edge, footing } = buildStage(globe, point, gopher);
  const original = camera.position.clone();
  const originalUp = camera.up.clone();
  const originalNear = camera.near;
  camera.near = 0.0013;
  camera.updateProjectionMatrix();
  const swing = globeOrbit(original, vertical);
  const performer = animateGlobeGopher(gopher);
  const fog = globeLandingLens(globe);
  const nose = new Vector3();
  const target = new Vector3();
  const eye = new Vector3();
  const approach = new Vector3();
  const rotation = new Quaternion();
  const shot = new PerspectiveCamera();
  let heard = false;
  let wiped = false;
  return {
    draw(seconds: number): boolean {
      const beat = globeLandingBeat(seconds);
      stage.visible = beat.local > 0.56 && beat.retreat < 0.46;
      performer.pose(seconds, beat, nose);
      if (beat.mist > 0.22 && !heard) {
        heard = true;
        playCue("nose_tap", { gain: 0.38 });
      }
      if (beat.wipe > 0.23 && !wiped) {
        wiped = true;
        playCue("draw", { gain: 0.17 });
      }
      const radius = original.length() + (1.37 - original.length()) * beat.descent;
      swing(beat.orbit, radius, eye);
      target.copy(point).multiplyScalar(beat.descent * 0.9);
      const close = beat.local * (1 - beat.retreat);
      approach
        .copy(nose)
        .addScaledVector(forward, 0.172 - 0.154 * beat.peek - 0.09 * beat.paw)
        .addScaledVector(vertical, 0.035 - 0.034 * beat.peek + 0.008 * beat.paw);
      shot.position.copy(eye);
      shot.up.copy(originalUp);
      shot.lookAt(target);
      rotation.copy(shot.quaternion);
      shot.position.copy(approach);
      shot.up.copy(vertical);
      target.copy(nose).addScaledVector(vertical, -0.006 + 0.022 * beat.paw);
      shot.lookAt(target);
      // First-person camera never intersects the nose even at the maximum push.
      camera.position.copy(eye).lerp(approach, close);
      camera.quaternion.copy(rotation).slerp(shot.quaternion, close);
      performer.wipe(camera, beat);
      fog.draw(beat.mist, beat.wipe, seconds);
      return seconds < landingFlybySeconds;
    },
    dispose() {
      camera.near = originalNear;
      camera.up.copy(originalUp);
      camera.updateProjectionMatrix();
      fog.dispose();
      stage.removeFromParent();
      key.dispose();
      edge.dispose();
      footing.geometry.dispose();
      footing.material.dispose();
      gopher.dispose();
    },
  };
}
