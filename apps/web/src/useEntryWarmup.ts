/** Warm just one poster and the compact selected rig while the guide or room chooser is up. */
import { useEffect } from "react";
import { backgroundAssetPolicy } from "./backgroundAssetPolicy";
import { costumeHistory } from "./gopher/costumeHistory";
import { urlCostume } from "./gopher/costumeUrl";
import { gameStageAsset } from "./gopher/stageAssets";
import { compactWardrobeQuery } from "./gopher/turntableMotion";
import { runIdleAssetQueue } from "./idleAssetQueue";

export function useEntryWarmup(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return;
    let started = false;
    return runIdleAssetQueue((signal) => {
      if (signal.aborted || started) return;
      const policy = backgroundAssetPolicy();
      if (policy === "off") return;
      started = true;
      const costume = urlCostume() ?? costumeHistory()[0] ?? "classic";
      const layout = matchMedia(compactWardrobeQuery).matches ? "" : "desktop/";
      const poster = new Image();
      poster.fetchPriority = "low";
      poster.src = gameStageAsset("wardrobe-posters/" + layout + costume + ".webp");
      if (policy !== "full") return;
      void import("./gopher/gopherModel")
        .then(async ({ warmStarterGopher }) => {
          if (!signal.aborted) await warmStarterGopher(costume);
        })
        .catch((error: unknown) => {
          console.debug("Starter wardrobe not preloaded.", error);
        });
    }, 180);
  }, [enabled]);
}
