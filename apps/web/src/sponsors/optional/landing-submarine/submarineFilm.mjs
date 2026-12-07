/** Independent, deterministic storyboard rendered with the actual in-game Jerry glTF. */
import * as T from "three";
import { rescueSub } from "./hull.mjs";
import { ease, searchlight, water } from "./water.mjs";
/** Direct the approved panels using the current replay actor and camera. */
export function makeSubmarineFilm(scene, gopher, stock) {
  const actor = gopher.root;
  const world = water(scene);
  const sub = rescueSub(scene);
  const search = searchlight(scene);
  const sky = new T.HemisphereLight(0xb0efff, 0x123b4e, 2.21);
  scene.add(sky);
  const key = new T.DirectionalLight(0xd0f9ff, 2.44);
  key.position.set(-2, 5, 4.9);
  scene.add(key);
  const pale = new T.DirectionalLight(0xfff2c1, 1.39);
  pale.position.set(-4.3, 3.7, -3.4);
  scene.add(pale);
  const cockpit = new T.PointLight(0xffdfad, 3.1, 1.42, 1.3);
  cockpit.position.set(0.09, 0.41, 1.01);
  sub.root.add(cockpit);
  const ring = new T.Mesh(
    new T.TorusGeometry(0.32, 0.079, 19, 48),
    new T.MeshStandardMaterial({ color: 0xff7021, roughness: 0.39 }),
  );
  ring.rotation.x = Math.PI / 2;
  scene.add(ring);
  for (let i = 0; i < 4; i++) {
    const white = new T.Mesh(
      new T.TorusGeometry(0.32, 0.082, 13, 16, Math.PI * 0.095),
      new T.MeshStandardMaterial({ color: 0xffe7c2, roughness: 0.53 }),
    );
    white.rotation.z = (i * Math.PI) / 2 + 0.59;
    ring.add(white);
  }
  const inverse = new T.Matrix4();
  const innerHead = actor.getObjectByName("Head");
  const restored = [];
  let inCabin = false;
  function prepareCabin() {
    actor.traverse((obj) => {
      if (!obj.isMesh) return;
      const original = obj.material;
      const wrap = (src) => {
        const material = src.clone();
        material.onBeforeCompile = (shader) => {
          shader.uniforms.portInv = { value: inverse };
          shader.vertexShader = shader.vertexShader
            .replace(
              "#include <common>",
              "#include <common>\nuniform mat4 portInv; varying vec3 cp;",
            )
            .replace(
              "#include <skinning_vertex>",
              "#include <skinning_vertex>\ncp=(portInv*modelMatrix*vec4(transformed,1.)).xyz;",
            );
          shader.fragmentShader = shader.fragmentShader
            .replace("#include <common>", "#include <common>\nvarying vec3 cp;")
            .replace(
              "#include <clipping_planes_fragment>",
              `#include <clipping_planes_fragment>
          if(length(cp.xy-vec2(${sub.port.x},${sub.port.y}))>.382 || cp.z>.665) discard;`,
            );
        };
        return material;
      };
      const clipped = Array.isArray(original) ? original.map(wrap) : wrap(original);
      obj.material = clipped;
      restored.push(() => {
        obj.material = original;
        for (const mat of Array.isArray(clipped) ? clipped : [clipped]) mat.dispose();
      });
    });
  }
  function leaveCabin() {
    for (const restore of restored) restore();
    restored.length = 0;
    if (innerHead) innerHead.scale.setScalar(1);
  }
  function setCabin(inside) {
    if (inside === inCabin) return;
    if (inside) {
      sub.root.add(actor);
      prepareCabin();
    } else {
      leaveCabin();
      scene.add(actor);
    }
    inCabin = inside;
  }
  const target = new T.Vector3(),
    beam = new T.Vector3(),
    pickup = new T.Vector3();
  const look = new T.Vector3();

  /** A rescue platform catches the gopher; use a soft cut on escaping air as the vessel breaks water. */
  function seek(t, camera) {
    const surfaceShot = t >= 5.61;
    const close = ease(6.3, 8.22, t);
    const emerge = ease(5.61, 6.91, t);
    const enter = ease(1.13, 3.66, t);
    const slide = ease(3.7, 4.44, t);
    const board = ease(4.12, 4.9, t);
    const ascend = ease(4.63, 5.61, t);
    const roll = ease(3.03, 3.65, t);
    const deckOpen = ease(3.13, 3.7, t) * (1 - ease(4.34, 4.93, t));
    const mask = 1 - ease(4.35, 4.81, t);
    sub.root.position.set(
      surfaceShot ? -0.2 + 0.68 * ease(6.77, 9.1, t) : -3.48 + 3.12 * enter - 0.29 * slide,
      surfaceShot
        ? -0.47 + 0.94 * emerge + 0.082 * Math.sin(t * 3.24) * emerge
        : -1.39 - 0.23 * enter + 1.23 * ascend + Math.sin(t * 3.5) * 0.033,
      surfaceShot ? 0 : -0.81 + 0.66 * enter,
    );
    sub.root.rotation.set(
      surfaceShot ? 0.085 * Math.sin(t * 4.8) * (1 - 0.63 * close) : -0.07 + 0.09 * roll,
      surfaceShot ? -0.37 + 0.43 * close : -0.38 + 0.21 * roll,
      surfaceShot ? -0.055 + 0.125 * Math.sin(emerge * Math.PI) : -0.06 + 0.13 * ascend,
    );
    sub.deck.scale.setScalar(0.13 + 0.87 * deckOpen);
    sub.deck.visible = deckOpen > 0.025;
    sub.prop.rotation.x = -t * 39;
    sub.glass.uniforms.time.value = t;
    sub.root.updateMatrixWorld(true);
    inverse.copy(sub.root.matrixWorld).invert();
    const aboardNow = t >= 4.63;
    setCabin(aboardNow);
    actor.visible = true;
    if (!aboardNow) {
      const drift = 1 - ease(0, 0.81, t);
      const wave = 0.043 * Math.sin(5.54 * t);
      actor.position.set(
        1.07 + 0.17 * drift - 0.21 * slide,
        -1.03 + 0.55 * drift + wave,
        0.19 + 0.059 * Math.cos(t * 2.35),
      );
      actor.rotation.set(
        -0.4 - 0.26 * drift,
        0.12 - 0.39 * roll,
        0.18 * Math.sin(3.8 * t) * (1 - 0.72 * roll) - drift * 0.18,
      );
      const contact = deckOpen * 0.65;
      pickup.set(1.44, -0.47, 0.06);
      sub.root.localToWorld(pickup);
      actor.position.lerp(pickup, contact);
      actor.position.y += 0.12 * slide;
      const aboard = new T.Vector3(1.05, -0.17, -0.04);
      sub.root.localToWorld(aboard);
      actor.position.lerp(aboard, board);
      actor.scale.setScalar(0.62 + 0.38 * mask);
      gopher.pose(
        t < 0.51 ? "Tumble" : t < 3.9 ? "SupermanBoth" : "Land",
        t < 0.51 ? 0.25 + t * 0.88 : t < 3.9 ? 0.32 + 0.19 * Math.sin(t * 2.76) : board,
      );
    } else {
      actor.position.set(sub.port.x - 0.007, sub.port.y - 0.581, 0.368 + 0.042 * close);
      actor.rotation.set(0.02 - 0.08 * close, 0.17 - 0.17 * close, 0.037 * Math.sin(t * 7.9));
      actor.scale.setScalar(0.844 + 0.082 * close);
      const press = ease(7.93, 8.4, t) * (1 - 0.49 * ease(8.66, 8.93, t));
      gopher.pose(
        "Wave",
        0.21 + 0.42 * ease(7.48, 8.32, t) + 0.1 * Math.sin(t * 6.1) * ease(7.65, 8.75, t),
      );
      if (innerHead) innerHead.scale.set(1 + 0.082 * press, 1 + 0.036 * press, 1 - 0.14 * press);
      actor.position.z += 0.029 * press;
    }
    const idle = 1 - ease(3.46, 4.73, t);
    ring.visible = !surfaceShot && idle > 0.001;
    ring.position.set(
      1.15,
      -0.74 + 0.09 * Math.sin(t * 4.17) - 0.11 * slide,
      0.17 + 0.033 * Math.sin(3 * t),
    );
    ring.rotation.set(Math.PI / 2 + 0.18 * Math.sin(t * 5.9), 0.06, 0.04);
    ring.scale.setScalar(0.92 * idle);
    target.copy(actor.position);
    target.y += 0.38;
    beam.set(0, 0, 0.1);
    sub.flood.localToWorld(beam);
    search(beam, target, ease(1.83, 2.15, t) * (1 - ease(4.36, 4.92, t)));
    if (surfaceShot) {
      const after = 1 - close;
      camera.position.set(
        -1.5 * after + sub.root.position.x + 0.3,
        1.23 + 0.44 * after,
        3.17 + 3.54 * after,
      );
      look.set(sub.root.position.x + 0.41 * close, 0.43 + 0.12 * close, 0);
      camera.fov = 35 - 6 * close;
      sky.color.setHex(0xe1f4ff);
      sky.groundColor.setHex(0x346177);
      sky.intensity = 2.12;
      key.color.setHex(0xffefd7);
      key.intensity = 2.95;
      pale.intensity = 1.63;
    } else {
      const follow = ease(2.62, 4.48, t);
      camera.position.set(
        0.32 - 0.93 * follow,
        -0.79 + 0.14 * ascend,
        4.58 + 0.74 * enter - 1.13 * ascend,
      );
      look.set(0.72 - 0.82 * follow, -0.88 - 0.37 * enter + 0.81 * ascend, 0.19);
      camera.fov = 35 + 3 * enter;
      sky.color.setHex(0x9ce7fa);
      sky.groundColor.setHex(0x204b5e);
      sky.intensity = 1.91;
      key.color.setHex(0xc0f0ff);
      key.intensity = 2.07;
      pale.intensity = 1.42;
    }
    camera.lookAt(look);
    camera.updateProjectionMatrix();
    world(t, surfaceShot ? 0 : 1, sub.root.position, camera.position);
    stock.update(t, surfaceShot, camera, sub.root.position);
    scene.userData.submarine = { surface: surfaceShot, aboard: aboardNow };
    return surfaceShot;
  }
  return {
    seek,
    dispose() {
      if (inCabin) leaveCabin();
    },
  };
}
