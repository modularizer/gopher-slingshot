/** Cloud Cup integrates the approved props and choreography into the active daylight flight. */
import {
  CanvasTexture,
  DirectionalLight,
  Group,
  MeshBasicMaterial,
  PointLight,
  SRGBColorSpace,
  Vector3,
} from "three";
import { warmStarterGopher, type GopherModel } from "../../../gopher/gopherModel";
import { soundTimeline } from "../../../audio/replaySound";
import type { AirActFactory } from "../../air/airAct";
import { loadAirPerformer } from "../../air/airPerformer";
import { disposeAirProp } from "../../air/airProps";
import { apexActing } from "../../apex/apexActing";
import { box, buildCup, buildKiosk, coat, foamParts } from "./coffeeCraft";

function ease(a: number, b: number, t: number) {
  const v = Math.min(1, Math.max(0, (t - a) / (b - a)));
  return v * v * (3 - 2 * v);
}
const rnd = (i: number) => Math.abs(Math.sin(i * 12.9898 + 8.7) * 43758.5453) % 1;
function ornaments(root: Group) {
  const dark = coat("#284b50"),
    cream = coat("#f6e2b3");
  box(root, [0.62, 0.075, 0.34], dark, -1.27, 1.34, 0.12, 0.03);
  for (let i = 0; i < 4; i++) {
    const spare = buildCup();
    spare.position.set(-1.51 + i * 0.145, 1.37, 0.09);
    spare.scale.setScalar(0.49);
    root.add(spare);
  }
  const labels = new CanvasTexture(document.createElement("canvas"));
  const cvs = labels.image as HTMLCanvasElement;
  cvs.width = 340;
  cvs.height = 250;
  const ctx = cvs.getContext("2d");
  if (!ctx) return labels;
  ctx.fillStyle = "#2f4d55";
  ctx.fillRect(0, 0, 340, 250);
  ctx.lineWidth = 7;
  ctx.strokeStyle = "#d6a87e";
  ctx.strokeRect(12, 12, 316, 226);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffe8c3";
  ctx.font = "700 26px Georgia";
  ctx.fillText("TODAY", 170, 60);
  ctx.font = "600 25px sans-serif";
  ctx.fillText("CIRRUS LATTE", 170, 111);
  ctx.fillText("JET FUEL", 170, 152);
  ctx.fillText("EXTRA FOAM", 170, 196);
  labels.colorSpace = SRGBColorSpace;
  const board = box(root, [0.62, 0.45, 0.033], cream, -1.43, 2.03, -0.85, 0.03);
  const front = box(
    root,
    [0.57, 0.42, 0.009],
    new MeshBasicMaterial({ map: labels, toneMapped: false }),
    -1.43,
    2.03,
    -0.825,
    0.025,
  );
  front.rotation.copy(board.rotation);
  return labels;
}

/** A single shared starter-tier outfit, fetched only for the selected scene. */
export const warmCloudCup = (): Promise<void> => warmStarterGopher("chef");

export const createCloudCup: AirActFactory = (jerry, scene, at) => {
  const props = new Group();
  props.name = "Cloud Cup · replay prop group";
  const booth = buildKiosk(),
    cup = buildCup();
  const bubbles = foamParts(props),
    menu = ornaments(booth.root);
  const cafe = new Group();
  cafe.position.copy(at);
  cafe.add(booth.root);
  props.add(cafe, cup);
  scene.add(props);
  const performer = loadAirPerformer("chef", booth.root);
  const outside = apexActing(jerry.root);
  cup.scale.setScalar(0.85);
  const interior = new PointLight("#ffd18c", 8, 3.1, 1.4);
  interior.position.set(0, 2.36, -0.2);
  booth.root.add(interior);
  const key = new DirectionalLight("#ffe1b5", 0.84);
  key.target.position.copy(at);
  key.position.copy(at).add(new Vector3(-3, 5, 6));
  props.add(key, key.target);
  const jerryHand = jerry.root.getObjectByName("HandR") ?? jerry.root.getObjectByName("Hand.R");
  const cupPosition = new Vector3(),
    sharedCup = new Vector3(),
    carry = new Vector3(),
    muzzle = new Vector3();
  const aim = new Vector3(),
    wink = new Vector3(),
    steamStart = new Vector3(),
    spot = new Vector3();
  const passed = new Vector3(),
    received = new Vector3();
  let chefActing: ReturnType<typeof apexActing> | undefined;
  const sound = soundTimeline();
  function prepareBarista(barista: GopherModel, handshake: number, t: number) {
    barista.root.scale.setScalar(1.03);
    barista.root.position.set(0.07 - 0.37 * handshake, 1.27, -0.05 + 0.41 * handshake);
    barista.root.rotation.y = -0.29;
    barista.pose(
      "Idle",
      0.24 + 0.1 * Math.sin(t * 3),
      undefined,
      Math.max(0, 1 - Math.abs(t - 5.03) / 0.1),
    );
    return {
      acting: (chefActing ??= apexActing(barista.root)),
      hand: barista.root.getObjectByName("HandR") ?? barista.root.getObjectByName("Hand.R"),
    };
  }
  function playCoffeeCues(t: number): void {
    if (!sound.step(t)) return;
    sound.at(1.75, "home_greet", { gain: 0.42 });
    sound.at(2.62, "weightless_bell", { gain: 0.38 });
    sound.at(4.07, "sea_hit", { gain: 0.34 });
    sound.at(4.28, "tumble_gasp", { gain: 0.48 });
    sound.at(4.82, "grip", { gain: 0.26 });
    sound.at(5.01, "wobble_sustain", { gain: 0.23 });
    sound.at(5.67, "air_rush", { gain: 0.36 });
  }
  return {
    hide() {
      props.visible = false;
    },
    update(t, camera, weight) {
      props.visible = weight > 0.004;
      playCoffeeCues(t);
      const dock = ease(0.15, 2, t),
        leave = ease(5.48, 6.91, t),
        close = ease(0.75, 2.08, t);
      const offer = ease(1.54, 2.69, t),
        take = ease(2.62, 3.13, t),
        sip = ease(3.17, 3.58, t) * (1 - ease(4.12, 4.46, t));
      const surprise = ease(4.1, 4.32, t) * (1 - ease(4.59, 5.71, t));
      // Two small caffeine shivers after the swallow, then the sudden getaway.
      const jit = ease(4.62, 4.81, t) * (1 - ease(5.92, 6.24, t));
      const bursts = (0.47 + 0.53 * (0.5 + 0.5 * Math.cos((t - 4.84) * 16)) ** 3) * jit;
      const twitch = Math.sin(t * 67) * bursts;
      const quiver = Math.cos(t * 58.2) * bursts;
      const hop = 0.08 * ease(5.21, 5.34, t) * (1 - ease(5.37, 5.51, t));

      booth.root.position.set(-0.14 + 0.13 * Math.sin(t * 0.87), 0.055 * Math.sin(t * 1.8), 0);
      booth.root.rotation.set(-0.015, 0.1 - 0.17 * dock, 0.018 * Math.sin(t * 2.1));
      booth.spin(t);
      const handshake = ease(1.63, 2.54, t) * (1 - ease(3.06, 3.41, t));

      const barista = performer.actor();
      const staff = barista && prepareBarista(barista, handshake, t);
      const jr = jerry.root.position;
      jr.set(
        -4.67 + 3.7 * dock + 6.28 * leave + 0.32 * handshake + 0.045 * twitch,
        1.16 + 0.18 * dock + 1.22 * leave + 0.025 * Math.sin(t * 7) + 0.047 * quiver + hop,
        2.63 - 1.02 * dock + 1.43 * leave - 0.25 * handshake,
      );
      jr.add(at);
      jerry.pose(
        "Idle",
        0.18 + 0.13 * Math.sin(t * 3),
        undefined,
        Math.max(0, 1 - Math.abs(t - 4.13) / 0.115),
      );
      jerry.root.rotation.set(
        0.32 * (1 - dock) - surprise * 0.2 + 0.067 * twitch,
        0.72 - 0.91 * sip + 0.35 * leave + 0.06 * quiver - 0.45 * jit,
        -0.54 * (1 - dock) - surprise * 0.18 - 0.65 * leave + 0.105 * twitch,
      );
      booth.root.localToWorld(sharedCup.set(-0.4, 1.47, 0.43 + 0.63 * offer));
      outside.mouth(0.16 * surprise);
      outside.mouthPoint(muzzle);
      carry.copy(jr).add(spot.set(0.38, 0.37, -0.16));
      carry.lerp(spot.copy(muzzle).add(new Vector3(0.06, -0.12, 0.17)), sip * 0.95);
      staff?.acting.right(sharedCup, offer * (1 - ease(2.92, 3.24, t)));
      outside.right(wink.copy(sharedCup).lerp(carry, take), dock * ease(2.24, 2.79, t));
      passed.copy(sharedCup);
      received.copy(carry);
      staff?.hand?.getWorldPosition(passed);
      jerryHand?.getWorldPosition(received);
      const arriveAtPaw = ease(1.54, 1.92, t);
      cupPosition.copy(sharedCup).lerp(passed.add(spot.set(-0.03, -0.1, 0.06)), arriveAtPaw);
      cupPosition.lerp(received.add(spot.set(0.045, -0.09, 0.05)), take);
      cup.position.copy(cupPosition);
      cup.rotation.set(
        0.06 - 0.64 * sip + 0.15 * leave + 0.055 * quiver,
        -0.16 + take * 0.74,
        -0.05 - 0.42 * sip + 0.25 * surprise,
      );
      if (sip > 0.001) {
        cup.localToWorld(spot.set(0.02, 0.274, -0.075));
        const lip = wink
          .copy(muzzle)
          .add(new Vector3(0.009, -0.023, 0.031))
          .sub(spot);
        cup.position.addScaledVector(lip, 0.87 * sip);
        cupPosition.copy(cup.position);
        outside.right(spot.copy(cupPosition).add(new Vector3(-0.05, 0.1, -0.018)), 0.89 * sip);
      }
      cup.visible = t > 1.05;
      staff?.acting.look(jr, 0.48);
      staff?.acting.mouth(0.105 * surprise);
      const farewell = ease(4.76, 5.05, t) * (1 - ease(5.66, 6.05, t));
      staff?.acting.left(
        booth.root.localToWorld(wink.set(0.51, 2.0 + 0.07 * Math.sin(t * 15), 0.16)),
        farewell * 0.74,
      );
      outside.look(
        wink.copy(cupPosition).lerp(camera.position, surprise * 0.75 + leave * 0.23),
        0.43 + 0.3 * dock,
      );
      outside.mouthPoint(muzzle);
      steamStart.copy(cupPosition).add(spot.set(0, 0.24, 0));
      bubbles.forEach((bubble, i) => {
        const delay = i * 0.012,
          u = (t - 4.02 - delay) / 0.24,
          settled = u >= 1;
        bubble.visible = u > 0 && t < (i > 8 ? 4.62 + 0.023 * i : 5.42 + 0.08 * i);
        if (!bubble.visible) return;
        const p = Math.min(1, u);
        const gather = 0.035 + 0.073 * Math.sin(Math.PI * p);
        const spread = i > 8 && settled ? ease(4.21, 4.9, t) * (0.38 + 0.55 * rnd(i + 5)) : 0;
        const a = i * 2.39996;
        bubble.position.copy(steamStart).lerp(muzzle, p);
        bubble.position.add(
          spot.set(
            (gather + spread) * Math.cos(a) * (0.5 + rnd(i) * 0.57),
            (gather + spread) * Math.sin(a) * 0.72 + 0.03 + 0.09 * Math.sin(p * Math.PI),
            0.095 + 0.11 * rnd(i + 3) + spread * 0.34,
          ),
        );
        const size = (0.012 + 0.028 * rnd(i + 9)) * (0.65 + 0.35 * p);
        bubble.scale.set(
          size * (1.25 - surprise * 0.1),
          size * (0.62 + 0.26 * rnd(93 + i)),
          size * 0.65,
        );
      });
      const hero = ease(4.38, 5.22, t),
        exit = ease(6.19, 7.15, t);
      camera.position.set(
        -5.9 + 5.7 * close + 1.86 * hero,
        4.14 - 1.98 * close + 0.8 * hero,
        7.55 - 3.22 * close + 1.2 * hero,
      );
      camera.position.add(at);
      camera.position.lerp(spot.copy(jr).add(new Vector3(1.23, 1.05, 3.59)), hero * 0.87);
      aim.set(-0.41 - 0.24 * close, 0.1 + 1.6 * close, 0.15 + 0.3 * close);
      aim.add(at);
      aim.lerp(spot.copy(jr).add(new Vector3(0, 0.48, 0)), hero * 0.96);
      camera.position.x -= exit * 2.25;
      aim.x -= exit * 2.9;
      camera.lookAt(aim);
      camera.fov = 42 - 5.3 * close + 4.2 * hero;
      camera.updateProjectionMatrix();
    },
    dispose() {
      performer.dispose();
      booth.texture.dispose();
      menu.dispose();
      disposeAirProp(props);
    },
  };
};
