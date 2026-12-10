/** Reuse the replay canvas; a late optional scene is released, never inserted mid-landing. */
import type { PerspectiveCamera } from "three";
import { optionalReplayGags } from "../sponsors/optionalReplayGags";
import { mountOptionalGag } from "../sponsors/mountOptionalGag";
import { type LandingCutId } from "../sponsors/landingGagPolicy";
import type { GopherModel } from "./gopherModel";

const titles = {
  volcano: "Volcanic landing",
  anthill: "Unexpected company",
  "ski-school": "Ski school",
  "whale-express": "Blue Whale Express",
  "yellow-submarine": "Yellow Submarine",
} as const;

export function optionalLandingCut(
  id: LandingCutId,
  timing: { at: number; from: number },
  gopher: GopherModel,
  camera: PerspectiveCamera,
  releaseScene: () => void,
) {
  const create = optionalReplayGags[id].peek();
  if (!create) return;
  const make = () => create(gopher);
  const activateAt = timing.at;
  type Cut = Awaited<ReturnType<typeof create>>;
  let prepared: Cut | undefined;
  let active: Cut | undefined;
  let requested = false;
  let missed = false;
  let disposed = false;

  function prepare(): void {
    requested = true;
    const choice = mountOptionalGag(make);
    if (!choice) return;
    if (!(choice instanceof Promise)) {
      prepared = choice;
      return;
    }
    void choice
      .then((ready) => {
        if (disposed || missed) ready.dispose();
        else prepared = ready;
      })
      .catch(() => undefined);
  }

  function take(seconds: number): Cut | undefined {
    if (!requested && seconds >= activateAt - 2.5) prepare();
    if (seconds < activateAt || missed) return;
    if (!active) {
      if (!prepared) {
        missed = true;
        return;
      }
      active = prepared;
      prepared = undefined;
      releaseScene();
    }
    return active;
  }

  return {
    get missed() {
      return missed;
    },
    update(seconds: number) {
      const cut = take(seconds);
      if (!cut) return;
      cut.update(timing.from + seconds - activateAt, camera);
      return {
        scene: cut.scene,
        title: titles[id],
        opacity: 0,
        veil: "#332429",
        arrival: { amount: 0, mayBegin: false },
      };
    },
    dispose(): boolean {
      disposed = true;
      prepared?.dispose();
      active?.dispose();
      return active !== undefined;
    },
  };
}
