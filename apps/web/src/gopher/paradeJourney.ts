/** Attach optional parade theater without changing the base replay's physical timeline. */
import type { PerspectiveCamera } from "three";
import { allowOptionalGag } from "../sponsors/gagBudget";
import { planBullseyeLanding } from "./bullseyeLanding";
import { paradeScratchAt } from "./bullseyeLandingTiming";
import type { CinematicAngle } from "./cinematicFlight";
import type { mountJourney } from "./cinematicDirector";
import type { LaunchPresentation } from "./launchPresentation";

/** Approaches, landing cut gags and rescue animations remain the base film's responsibility. */
export function addLandingParade(
  base: ReturnType<typeof mountJourney>,
  shot: LaunchPresentation,
  camera: PerspectiveCamera,
  reducedMotion: boolean,
  renderPressure: boolean,
  panoramaPainted: () => boolean,
) {
  const anchor = base.paradeAnchor;
  const gag = shot.bullseye;
  const parade =
    anchor && gag && !renderPressure && allowOptionalGag(reducedMotion)
      ? planBullseyeLanding(anchor.scene, anchor.point, anchor.at, gag, anchor.ocean)
      : undefined;
  let performing = false;
  return {
    get clockStep() {
      return performing ? 0.2 : 0.05;
    },
    get missedOptionalLanding() {
      return base.missedOptionalLanding;
    },
    get extraSeconds() {
      return parade?.extraSeconds ?? 0;
    },
    update(seconds: number, angle: CinematicAngle) {
      const insert = parade?.time(seconds, panoramaPainted());
      performing = insert?.playing === true;
      const result = base.update(insert?.replaySeconds ?? seconds, angle);
      if (insert) parade?.update(camera, insert);
      return {
        ...result,
        markParade(canvas: HTMLCanvasElement) {
          if (insert?.playing) {
            canvas.dataset.landingParade = insert.age < paradeScratchAt ? "bullseye" : "kidding";
            canvas.dataset.landingParadeAge = insert.age.toFixed(2);
          } else if (canvas.dataset.landingParade) {
            delete canvas.dataset.landingParade;
            delete canvas.dataset.landingParadeAge;
          }
        },
      };
    },
    dispose() {
      parade?.dispose();
      base.dispose();
    },
  };
}
