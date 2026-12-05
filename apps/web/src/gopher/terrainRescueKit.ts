/** Contract for one terrain's deterministic, touchdown-local rescue choreography. */
import type { Group } from "three";

export interface RescueAct {
  root: Group;
  /** Time since the impact, independent of playback speed or earlier camera cuts. */
  update(elapsed: number, rider: Group): void;
}
