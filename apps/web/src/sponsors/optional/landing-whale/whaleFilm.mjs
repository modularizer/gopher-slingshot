/** Deterministic, approved Whale Express camera and action, with injected stock game art. */
import * as T from "three";
import { water, ease } from "./water.mjs";
import { current } from "./current.mjs";
import { buildWhale } from "./whale.mjs";
import { plume } from "./plume.mjs";

/** The existing renderer owns the canvas; this function only directs its borrowed rig and the art. */
export function makeWhaleFilm(scene, gopher, sea, chopper) {
  const actor = gopher.root;
  const pose = (name, time) => gopher.pose(name, time);
  const submerged = new T.Group();
  scene.add(submerged);
  const ocean = water(submerged);
  const whale = buildWhale(scene);
  const spout = plume(scene);
  const driftField = current(scene);
  const bath = new T.FogExp2(0x256e84, 0.058);
  const ambient = new T.HemisphereLight(0xccefff, 0x698890, 1.95);
  scene.add(ambient);
  const sun = new T.DirectionalLight(0xffefd5, 2.65);
  sun.position.set(-2.25, 5.8, 5.74);
  scene.add(sun);
  const rim = new T.DirectionalLight(0xbfecff, 2.0);
  rim.position.set(1.5, 4.1, -3.6);
  scene.add(rim);
  const tube = new T.Group();
  scene.add(tube);
  const ring = new T.Mesh(
    new T.TorusGeometry(0.33, 0.081, 18, 48),
    new T.MeshStandardMaterial({ color: 0xf97a29, roughness: 0.37 }),
  );
  tube.add(ring);
  const nylon = new T.MeshStandardMaterial({ color: 0xfef2cb, roughness: 0.59 });
  for (let i = 0; i < 4; i++) {
    const wrap = new T.Mesh(new T.TorusGeometry(0.331, 0.084, 13, 16, 0.3), nylon);
    wrap.rotation.z = (i * Math.PI) / 2 + 0.5;
    ring.add(wrap);
  }
  const bubble = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 6),
    new T.MeshBasicMaterial({
      color: 0xc8ecf1,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    }),
    115,
  );
  bubble.renderOrder = 13;
  bubble.frustumCulled = false;
  scene.add(bubble);
  const drop = new T.Object3D();
  const org = new T.Vector3(),
    bowl = new T.Vector3(),
    frame = new T.Vector3(),
    wakePoint = new T.Vector3();
  const gulpMouth = new T.Vector3();
  function droplets(t, origin, pop) {
    const live = t - pop;
    bubble.visible = live > 0 && live < 1.12;
    if (!bubble.visible) return;
    for (let i = 0; i < bubble.count; i++) {
      const a = i * 2.39996,
        stagger = (i % 17) * 0.015,
        q = live - stagger,
        d = T.MathUtils.clamp(q, 0, 1.0);
      const size = q > 0 && q < 0.99 ? 0.015 + (i % 7) * 0.005 : 0.000001;
      const push = 0.25 + (i % 19) * 0.095;
      drop.position.set(
        origin.x + Math.sin(a) * d * push,
        Math.max(0.012, origin.y + (Math.sin(d * Math.PI) * 0.5 * ((i % 9) + 1)) / 6),
        origin.z + Math.cos(a) * d * push,
      );
      drop.scale.set(size, size * 1.46, size);
      drop.updateMatrix();
      bubble.setMatrixAt(i, drop.matrix);
    }
    bubble.instanceMatrix.needsUpdate = true;
  }
  return (raw, camera) => {
    const t = raw <= 3.49 ? raw : raw < 5.59 ? 3.49 + (raw - 3.49) * (1.04 / 2.1) : raw - 1.06;
    const wet = t < 4.53;
    const rise = ease(3.39, 4.65, t);
    const approach = ease(0.02, 2.88, t);
    const bank = ease(0.35, 2.36, t);
    whale.skinClock.value = t;
    whale.skinWet.value = wet ? 1 : 0;
    scene.fog = wet ? bath : null;
    ambient.color.setHex(wet ? 0x85e6f7 : 0xccefff);
    ambient.groundColor.setHex(wet ? 0x23476f : 0x575b62);
    ambient.intensity = wet ? 1.07 : 1.29;
    sun.color.setHex(wet ? 0xa3e9fb : 0xffefd5);
    sun.intensity = wet ? 2.82 : 2.37;
    rim.color.setHex(wet ? 0x40cde9 : 0xbfecff);
    rim.intensity = wet ? 2.25 : 1.28;
    const cue = ease(1.7, 2.9, t);
    const gobble = ease(2.84, 3.47, t);
    const spit = ease(4.92, 5.98, t);
    const fall = ease(6.0, 6.33, t);
    const departure = ease(7.06, 9.66, t);
    const breathe = 0.057 * Math.sin(t * 2.6);
    const dive = ease(6.05, 8.38, t);
    const crest = ease(1.89, 2.65, t) * (1 - ease(3.32, 4.05, t));
    whale.root.position.set(
      -5.82 + 4.45 * approach + 0.44 * ease(3.36, 4.4, t) - 1.51 * dive,
      (wet
        ? -2.26 + 0.34 * cue + 0.22 * crest - 0.25 * gobble + 1.93 * rise
        : -0.45 + 0.65 * ease(4.53, 4.91, t) + 0.13 * ease(4.91, 5.41, t) - 1.43 * dive) + breathe,
      wet ? -0.97 + 0.69 * bank : -0.28,
    );
    whale.root.rotation.set(
      wet ? 0.1 + 0.13 * Math.sin(t * 1.68) - 0.19 * cue : -0.04 + 0.042 * Math.sin(t * 3.32),
      wet ? -0.54 + 0.47 * bank - 0.19 * rise : -0.12,
      wet
        ? 0.018 + 0.067 * Math.sin(t * 1.7) + 0.27 * rise
        : 0.077 * (1 - ease(4.53, 5.12, t)) - 0.7 * Math.sin(Math.PI * dive),
    );
    whale.tail.rotation.z = 0.15 * Math.sin(t * 3.9) + 0.07 * cue - 0.17 * Math.sin(Math.PI * dive);
    whale.tail.rotation.x = 0.062 * Math.sin(t * 3.05);
    const gape = ease(2.13, 2.77, t) * (1 - ease(3.26, 3.6, t));
    whale.gape(gape);
    whale.root.name = "blue-whale-rorqual";
    whale.root.updateMatrixWorld(true);
    whale.vents.getWorldPosition(org);
    const arrival = ease(2.93, 4.77, t);
    chopper.root.position.set(
      org.x + 0.48 + 3.49 * (1 - arrival) + 4.0 * departure,
      3.78 + 0.52 * (1 - arrival) + 1.03 * departure + 0.065 * Math.sin(t * 6.7),
      org.z - 0.74 - 1.4 * departure,
    );
    chopper.root.rotation.set(
      0.018 * Math.sin(t * 5.6),
      -0.24 + 0.15 * departure,
      -0.069 * Math.sin(Math.PI * arrival) + 0.087 * departure,
    );
    chopper.root.visible = !wet;
    chopper.pose(t, 0.48 + 0.51 * ease(3.96, 4.75, t) - 0.72 * ease(6.53, 8.16, t));
    chopper.root.updateMatrixWorld(true);
    chopper.cradle.getWorldPosition(bowl);
    actor.visible = t < 3.42 || t > 4.91;
    scene.userData.whaleBeat = {
      time: t,
      wet,
      gape,
      swallowed: !actor.visible,
      spit,
      hoist: departure,
    };
    const capture = t < 3.42;
    if (capture) {
      actor.position.set(
        0.64 + 0.23 * approach - 0.49 * gobble,
        -1.82 + 0.1 * Math.sin(t * 4.71) - 0.24 * gobble,
        0.49 + 0.13 * gobble,
      );
      gulpMouth.set(1.55, -0.34, 0.23);
      whale.root.localToWorld(gulpMouth);
      actor.position.lerp(gulpMouth, gobble * 0.94);
      actor.rotation.set(
        -0.19 * gobble,
        -0.14 - 0.54 * cue,
        0.065 * Math.sin(t * 5.5) + 0.63 * gobble,
      );
      actor.scale.setScalar(1 - 0.46 * gobble);
      pose(t < 0.81 ? "Tumble" : t < 2.33 ? "Idle" : "Wave", 0.31 + 0.25 * Math.sin(t * 3.95));
    } else {
      const flight = t < 6.0;
      if (flight) {
        const fraction = spit;
        actor.position.copy(org).lerp(bowl, fraction);
        actor.position.y += 0.06 + Math.sin(fraction * Math.PI) * 0.31;
        actor.rotation.set(
          0.23 * Math.sin(fraction * Math.PI),
          0.2 * Math.sin(fraction * 5.0),
          -0.21 * Math.sin(fraction * Math.PI),
        );
        actor.scale.setScalar(0.64 + 0.36 * ease(4.94, 5.28, t));
        pose("SupermanBoth", 0.3 + 0.45 * fraction);
      } else {
        actor.position
          .copy(bowl)
          .add(frame.set(0.01, 0.068 + 0.14 * (1 - fall) * Math.sin(t * 9), 0.055));
        actor.rotation.set(
          0.15 * (1 - fall),
          0.058 - 0.11 * departure,
          0.056 * Math.sin(t * 9) * (1 - fall),
        );
        actor.scale.setScalar(1);
        pose(t < 6.35 ? "Land" : "Wave", t < 6.35 ? fall : 0.26 + 0.22 * Math.sin(t * 5.2));
      }
    }
    tube.visible = capture;
    tube.position.set(
      actor.position.x,
      actor.position.y + 0.35 + 0.05 * Math.sin(t * 5),
      actor.position.z,
    );
    tube.rotation.set(
      Math.PI / 2 + 0.14 * Math.sin(t * 5.5),
      0.21 + 0.11 * Math.sin(t * 4),
      -gobble * 0.43,
    );
    tube.scale.setScalar(1 - 0.72 * gobble);
    spout(t, org);
    const surfSplash = t < 4.18 ? 3.29 : 6.07;
    droplets(t, frame.set(0.61 - 0.25 * gobble, -0.04, 0.32), surfSplash);
    const tilt = ease(4.21, 5.79, t);
    const last = ease(6.55, 8.4, t);
    if (wet) {
      const track = ease(0.64, 3.0, t);
      const wide = ease(0.2, 0.92, t) * (1 - ease(1.63, 2.6, t));
      const swim = ease(3.42, 4.45, t);
      camera.position.set(
        1.92 - 1.19 * track - 1.88 * swim,
        -1.19 + 0.31 * track + 0.89 * swim,
        7.15 + 2.25 * wide - 0.95 * track + 2.4 * swim,
      );
      frame.set(
        -0.82 - 1.38 * wide + 0.96 * track - 1.6 * swim,
        -1.5 - 0.14 * track + 1.06 * swim,
        -0.2,
      );
      camera.fov = 39.2 - 7.2 * track + 4.9 * swim;
    } else {
      camera.position.set(
        0.42 + 0.79 * tilt + chopper.root.position.x * 0.72 * last,
        1.83 + 1.61 * tilt + 1.25 * last,
        6.69 + 0.56 * tilt - 0.9 * last,
      );
      frame.set(
        -0.68 + 1.06 * tilt + chopper.root.position.x * 0.87 * last,
        1.36 + 0.83 * tilt + (chopper.root.position.y - 1.49) * 0.8 * last,
        0.05,
      );
      camera.fov = 46 - 5.4 * last;
    }
    const compact = Math.max(0, 1.06 - camera.aspect);
    camera.fov += 19 * compact;
    camera.position.lerp(frame, -0.55 * compact);
    camera.near = 0.04;
    camera.far = 150;
    camera.lookAt(frame);
    camera.updateProjectionMatrix();
    wakePoint.copy(whale.root.position);
    driftField(t, wet, actor.position, whale.root.position);
    submerged.visible = wet;
    if (wet) ocean(t, wakePoint, camera.position);
    sea.update(t, !wet, camera, actor.position);
    return wet;
  };
}
