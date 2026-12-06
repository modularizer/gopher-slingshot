/** A review-only Burrow Bar gag held at the apex of the actual flight replay. */
import {
  ACESFilmicToneMapping,
  Color,
  DirectionalLight,
  Group,
  Mesh,
  Points,
  ShaderMaterial,
  PerspectiveCamera,
  Scene,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
} from "three";
import { warmCinematicEarth } from "../../gopher/cinematicEarth";
import { fade } from "../../gopher/cinematicFlight";
import { createCinematicReplay } from "../../gopher/cinematicReplay";
import { loadGopher } from "../../gopher/gopherModel";
import { apexActing } from "./apexActing";
import { createBurrowProp } from "./burrowProp";

const duration = 8.5;

function lighting(scene: Scene, at: Vector3): void {
  const closeup = new DirectionalLight("#fff1d1", 1.65);
  closeup.position.copy(at).add(new Vector3(-1.3, 2.9, 3.8));
  closeup.target.position.copy(at);
  const edge = new DirectionalLight("#a9c8ff", 1.44);
  edge.position.copy(at).add(new Vector3(1.3, 1.4, -1.5));
  edge.target.position.copy(at);
  scene.add(closeup.target, closeup, edge.target, edge);
}

function adShot(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({ canvas, antialias: true, alpha: false });
  renderer.outputColorSpace = SRGBColorSpace;
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.07;
  const width = canvas.width || 960,
    height = canvas.height || 600;
  renderer.setSize(width, height, false);
  return { renderer, camera: new PerspectiveCamera(35, width / height, 0.045, 174) };
}

/** Reframe the authentic replay backdrop for a much longer editorial hold. */
function dressOrbitalCloseup(scene: Scene, at: Vector3) {
  const earth = scene.children.find(
    (node) =>
      node instanceof Mesh &&
      node.material instanceof ShaderMaterial &&
      "relief" in node.material.uniforms,
  );
  const stars = scene.children.find((node) => node instanceof Points && node.renderOrder === -70);
  return () => {
    if (earth) {
      earth.position.copy(at).add(new Vector3(0.6, -47, -8));
      earth.renderOrder = -69;
    }
    if (stars) stars.rotation.x = -0.91;
  };
}

function choreograph(gopher: Awaited<ReturnType<typeof loadGopher>>, scene: Scene, at: Vector3) {
  const props = createBurrowProp();
  const hero = createBurrowProp();
  hero.wrapper.name = "Commercial insert · unopened Burrow Bar";
  scene.add(props.bar, props.tab, props.wrapper, hero.wrapper, hero.tab, hero.bar);
  hero.bar.visible = false;
  hero.shape(0, 0);
  const rig = apexActing(gopher.root);
  const wrap = new Vector3();
  const cacao = new Vector3();
  const mouth = new Vector3();
  const tabPoint = new Vector3();
  const left = new Vector3();
  const right = new Vector3();
  const face = new Vector3();
  const grip = new Vector3();
  const cameraTarget = new Vector3();
  const orbit = new Vector3();
  return {
    update(t: number, camera: PerspectiveCamera): void {
      const tear = fade(1.36, 2.36, t);
      const escape = fade(2.21, 4.25, t);
      const missed = fade(3.2, 3.58, t) * (1 - fade(4.14, 4.56, t));
      const eat = fade(4.48, 5.65, t);
      const chew = fade(5.63, 5.78, t) * (1 - fade(6.37, 6.65, t));
      const crumple = fade(5.48, 6.08, t);
      const blank = fade(6.36, 6.6, t);
      const finish = fade(6.49, 7.42, t);
      const recoil = fade(5.73, 5.85, t) * (1 - fade(6.01, 6.34, t));
      const gulp = fade(6.13, 6.29, t) * (1 - fade(6.39, 6.62, t));
      const sway = Math.sin(t * 1.82);
      const bob = Math.sin(t * 2.1) * 0.024;
      const anchor = gopher.root.position
        .copy(at)
        .add(new Vector3(-0.102 * finish, bob + recoil * 0.075, -0.13 * recoil));
      const blink = Math.max(
        ...[0.64, 2.42, 4.12, 6.18, 7.83].map((beat) =>
          Math.max(0, 1 - Math.abs(t - beat) / 0.115),
        ),
      );
      gopher.pose("Idle", 0.23 + 0.08 * sway, undefined, blink);
      gopher.root.rotation.set(
        -0.19 - 0.14 * missed - 0.23 * recoil + 0.19 * gulp,
        0.04 + 0.16 * escape * (1 - eat),
        0.14 * sway * (1 - eat) - 0.2 * missed,
      );

      wrap.set(-0.01 + 0.054 * tear, 0.482 + bob * 0.5, 0.245 + 0.019 * tear).add(anchor);
      cacao.copy(wrap).add(new Vector3(0.95 * escape, 0.58 * escape, -0.24 * escape));
      const slide = fade(2.18, 2.76, t);
      cacao.x += 0.19 * slide;
      cacao.z -= 0.034 * (1 - slide);
      face.copy(cacao).lerp(at.clone().add(new Vector3(0.18, 1.3, 1.7)), fade(4, 4.63, t));
      rig.look(face, 0.68 * (1 - 0.72 * eat));
      rig.mouth(
        0.28 * missed +
          0.1 * recoil +
          0.49 * chew * Math.abs(Math.sin((t - 5.58) * 16)) +
          0.18 * (eat - crumple),
      );
      rig.mouthPoint(mouth);
      wrap.lerp(mouth, eat);
      wrap.y -= 0.014 * eat + Math.sin(t * 31) * chew * 0.006;
      const wrapper = props.wrapper;
      wrapper.position.copy(wrap);
      wrapper.rotation.set(-0.43 + 0.22 * tear, -0.05 + 0.17 * tear, -0.15 * tear + 0.63 * eat);
      wrapper.scale.setScalar(1 - blank * 0.92);
      wrapper.visible = blank < 0.985;

      const foil = props.tab;
      tabPoint
        .copy(wrap)
        .add(new Vector3(0.156 + 0.164 * tear, 0.021 + tear * 0.055, 0.008))
        .lerp(anchor.clone().add(new Vector3(0.68, -0.34, 0.3)), fade(2.65, 6.4, t));
      foil.position.copy(tabPoint);
      foil.rotation.copy(wrapper.rotation);
      foil.rotation.x -= 2.8 * fade(2.15, 6.4, t);
      foil.rotation.z += 2.1 * fade(2.15, 6.4, t);
      foil.visible = t < 6.39;

      const bar = props.bar;
      bar.position.copy(cacao);
      bar.rotation.set(-0.39 - escape * 2.4, -0.24 + escape * 1.8, escape * 1.91);
      bar.visible = t >= 2.19 && t < 6.49;
      props.shape(tear, crumple);
      // Grip targets follow the wrapper and the torn foil; an empty paw chases the runaway bar.
      grip.set(-0.114 * (1 - crumple * 0.35), -0.01, -0.018).applyQuaternion(wrapper.quaternion);
      left.copy(wrap).add(grip);
      right
        .copy(tabPoint)
        .add(new Vector3(-0.017, -0.025, -0.008))
        .lerp(cacao, missed * 0.7);
      right.lerp(anchor.clone().add(new Vector3(0.148, 0.407, 0.24)), fade(4.05, 4.73, t));
      left.lerp(anchor.clone().add(new Vector3(-0.185, 0.329, 0.202)), blank);
      rig.left(left, 1);
      rig.right(right, 1);

      // Deliberate commercial reveal after the double take: separate prop, same 3D scene.
      const reveal = hero.wrapper;
      const brandPosition = anchor.clone().add(new Vector3(0.47, 0.5, 0.58));
      reveal.position
        .copy(brandPosition)
        .add(new Vector3(0.2 * (1 - finish), -0.14 * (1 - finish), 0));
      reveal.rotation.set(-0.54, -0.38 * (1 - finish) + Math.sin(t * 1.9) * 0.08, -0.16);
      reveal.scale.setScalar(0.02 + 1.26 * finish);
      reveal.visible = finish > 0.005;
      hero.tab.position.set(0.156, 0, 0);
      if (hero.tab.parent !== reveal) reveal.add(hero.tab);

      // Wide orbital establishing camera eases into a readable asymmetric two-shot.
      const push = fade(0, 1.15, t);
      const linger = fade(2.48, 3.55, t) * (1 - fade(4.0, 4.68, t));
      orbit.set(0.16 - 0.66 * (1 - push) + 0.11 * linger, 1.94 - 0.56 * push, 2.58 - 0.92 * push);
      camera.position.copy(at).add(orbit);
      cameraTarget
        .copy(at)
        .add(
          new Vector3(
            0.055 + 0.16 * linger + 0.13 * finish,
            0.41 + 0.095 * linger + 0.129 * recoil,
            0,
          ),
        );
      camera.fov = 35.8 - push * 2.0 + finish * 1.6;
      camera.lookAt(cameraTarget);
      camera.updateProjectionMatrix();
    },
    dispose(): void {
      props.dispose();
      hero.dispose();
    },
  };
}

export async function mountApexCameo(canvas: HTMLCanvasElement) {
  const { camera, renderer } = adShot(canvas);
  const gopher = await loadGopher("classic", undefined, true);
  await warmCinematicEarth().catch(() => undefined);
  const launchScene = new Scene();
  launchScene.background = new Color("#0c2039");
  const launcher = new Group();
  const film = createCinematicReplay(
    gopher,
    {
      position: new Vector3(0, 1.25, 0),
      rotation: gopher.root.quaternion.clone(),
      velocity: new Vector3(0, 24, -17),
      cameraPosition: new Vector3(0, 3.2, 4),
      cameraDirection: new Vector3(0, -0.35, -1).normalize(),
    },
    { launcher: "planet", power: 0.98, elevation: 68, impact: "ground", scenery: "summit" },
    camera.fov,
    launchScene,
    launcher,
  );
  const hold = film.route.playbackTime(film.route.apex) + 0.3;
  const at = new Vector3();
  film.route.sample(film.route.apex, at, new Vector3());
  lighting(film.scene, at);
  const actors = choreograph(gopher, film.scene, at);
  const reframe = dressOrbitalCloseup(film.scene, at);
  return {
    duration,
    draw(seconds: number): void {
      const t = Math.max(0, Math.min(duration, seconds));
      film.update(hold, camera, "Side");
      actors.update(t, camera);
      reframe();
      renderer.render(film.scene, camera);
    },
    dispose(): void {
      actors.dispose();
      film.dispose();
      gopher.dispose();
      renderer.dispose();
    },
  };
}
