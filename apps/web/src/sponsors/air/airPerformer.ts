/** Selected cameos can share one warmed starter-tier pilot/astronaut, owned by their mount. */
import type { Group } from "three";
import { loadStarterGopher, type GopherModel } from "../../gopher/gopherModel";

export function loadAirPerformer(outfit: string, slot: Group) {
  let live = true;
  let performer: GopherModel | undefined;
  void loadStarterGopher(outfit)
    .then((actor) => {
      if (!live) {
        actor.dispose();
        return;
      }
      performer = actor;
      slot.add(actor.root);
    })
    .catch(() => undefined);
  return {
    actor: () => performer,
    dispose() {
      live = false;
      performer?.root.removeFromParent();
      performer?.dispose();
      performer = undefined;
    },
  };
}
