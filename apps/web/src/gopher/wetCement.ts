/** Wet Cement sabotage decorates actual stage props and only samples visual poses. */
import { Vector3, type Group, type Object3D, type Scene } from "three";
import { playCue } from "../audio/gameAudio";
import { apexActing } from "../sponsors/apex/apexActing";
import { tunnelFade, tunnelPopSeconds } from "./cinematicTunnelPath";
import { disposeTurntableArt } from "./disposeTurntableArt";
import type { GopherModel } from "./gopherModel";
import type { LaunchPresentation } from "./launchPresentation";
import { oceanDigSurfaceSeconds } from "./oceanDigEmergence";
import type { StageInput } from "./stageInput";
import { makeCementBoots } from "./wetCementBoots";
import { makeCementBroom, makeCementGround } from "./wetCementGround";

export function createWetCement() {
  const ground = makeCementGround();
  const broom = makeCementBroom();
  ground.root.add(broom.root);
  let boots: ReturnType<typeof makeCementBoots> | undefined;
  let appearedAt: number | undefined;
  let sculptor: GopherModel | undefined;
  let gestures: ReturnType<typeof apexActing> | undefined;
  let brushed = false;
  let liftedDial: { dial: Object3D; base: number } | undefined;
  const tip = new Vector3();
  const hand = new Vector3();
  const gesture = new Vector3();
  const local = new Vector3();

  function wipe(gopher: GopherModel, t: number, enabled: boolean): void {
    if (sculptor !== gopher) {
      sculptor = gopher;
      gestures = apexActing(gopher.root);
    }
    const reach = enabled ? tunnelFade(0.38, 0.81, t) * (1 - tunnelFade(2.5, 3.05, t)) : 0;
    const stroke = 0.5 - 0.5 * Math.cos((t - 0.8) * 2 * Math.PI * 1.28);
    const x = 0.33 + stroke * 0.31;
    const z = 0.36 - stroke * 0.46;
    tip.set(x, 0.065, z);
    const broomHand = gopher.root.getObjectByName("Hand.L");
    if (reach > 0.001 && broomHand) {
      ground.root.updateWorldMatrix(true, false);
      const target = ground.root.localToWorld(gesture.set(x - 0.21, 0.62, z - 0.23));
      gestures?.left(target, 0.92 * reach);
      gestures?.look(ground.root.localToWorld(local.copy(tip)), 0.74 * reach);
      ground.root.worldToLocal(broomHand.getWorldPosition(hand));
    } else {
      tip.set(1.04, 0.065, 0.51);
      hand.set(1.38, 0.13, 0.16);
    }
    if (!brushed && reach > 0.9) {
      brushed = true;
      playCue("draw", { gain: 0.23 });
    }
    broom.pose(tip, hand);
  }

  function tracks(seconds: number, reduced: boolean): void {
    ground.prints.forEach((track, index) => {
      track.visible = reduced || index < 3 || seconds > 0.53 + (index - 3) * 0.49;
      const dryPrint = index >= 5;
      for (const piece of track.children) piece.visible = (piece.name === "mud") === dryPrint;
      track.position.y = dryPrint ? 0.036 : 0.067;
    });
    ground.scrapes.visible = reduced || seconds > 0.85;
    ground.streakMat.opacity = reduced ? 0.43 : 0.45 * tunnelFade(0.85, 2.08, seconds);
  }

  function selected(opts: StageInput): boolean {
    return (opts.presentation?.sabotage ?? opts.sabotage) === "wet-cement";
  }

  function restoreDial(): void {
    if (!liftedDial) return;
    liftedDial.dial.position.y = liftedDial.base;
    liftedDial = undefined;
  }

  function chooseDeck(scene: Scene, opts: StageInput): void {
    const dial = opts.compass ? scene.getObjectByName("Compass dial") : undefined;
    if (liftedDial && liftedDial.dial !== dial) restoreDial();
    if (!dial) {
      ground.root.position.y = 0.003;
      return;
    }
    // Art rests on the real compass pedestal. Keep all ticks and both bearings readable
    // at the same screen location, over the shallow cement rather than behind it.
    liftedDial ??= { dial, base: dial.position.y };
    ground.root.position.y = liftedDial.base - 0.003;
    dial.position.y = liftedDial.base + 0.065;
  }

  return {
    closeup(
      scene: Scene,
      props: Group,
      gopher: GopherModel,
      opts: StageInput,
      elapsed: number,
      sampled: number,
    ): void {
      if (boots) boots.root.visible = false;
      if (!selected(opts)) {
        ground.root.visible = false;
        restoreDial();
        appearedAt = undefined;
        return;
      }
      if (ground.root.parent !== props) props.add(ground.root);
      ground.root.visible = true;
      chooseDeck(scene, opts);
      appearedAt ??= elapsed;
      const t = opts.presentation ? 3.35 : Math.max(0, elapsed - appearedAt);
      const optionalAct = !opts.holding && !opts.reducedMotion && sampled === -1;
      wipe(gopher, t, optionalAct);
      tracks(t, opts.reducedMotion);
    },
    journey(_scene: Scene, shot: LaunchPresentation, gopher: GopherModel, seconds: number): void {
      const ocean = shot.arrivalTerrain === "ocean";
      const emerging = ocean ? oceanDigSurfaceSeconds - 0.21 : tunnelPopSeconds + 0.16;
      if (shot.sabotage !== "wet-cement" || shot.mode !== "tunnel" || seconds < emerging) {
        if (boots) boots.root.visible = false;
        return;
      }
      boots ??= makeCementBoots();
      boots.pose(gopher.root);
      boots.root.visible = true;
      boots.root.scale.setScalar(0.94 + 0.06 * tunnelFade(emerging, emerging + 0.25, seconds));
    },
    dispose(): void {
      restoreDial();
      ground.root.removeFromParent();
      disposeTurntableArt(ground.root);
      boots?.dispose();
    },
  };
}
