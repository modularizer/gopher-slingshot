/** Start constructing the lightweight wardrobe as soon as the player lands. */
import { useEffect } from "react";
import { appleInstallHelp } from "./appleInstall";
import { costumeHistory } from "./gopher/costumeHistory";
import { costumes } from "./gopher/costumes";
import { urlCostume } from "./gopher/costumeUrl";
import { gameStageAsset } from "./gopher/stageAssets";
import { compactWardrobeQuery, turntableDetailWindow } from "./gopher/turntableMotion";
import { warmWardrobe } from "./gopher/wardrobeDock";

function warmPosters(index: number, compact: boolean): void {
  const folder = compact ? "wardrobe-posters/" : "wardrobe-posters/desktop/";
  const costume = costumes[index]?.id ?? "classic";
  const poster = new Image();
  poster.fetchPriority = "low";
  poster.src = gameStageAsset(folder + costume + ".webp");
}

function warmRigs(index: number): void {
  void import("./gopher/gopherModel")
    .then(async ({ warmStarterGopher }) => {
      const nearby = turntableDetailWindow(index, costumes.length, 2);
      for (const seat of nearby) {
        const costume = costumes[seat];
        if (costume) await warmStarterGopher(costume.id).catch(() => undefined);
      }
    })
    .catch(() => undefined);
}

function shouldParkWardrobe(): boolean {
  // iPhone and iPad can run the intro, location and camera alongside startup.
  // Keep the poster and preloaded starter bytes, but don't allocate an unseen GPU scene.
  return !appleInstallHelp(navigator.userAgent, navigator.maxTouchPoints, false);
}

export function useEntryWarmup(screen: string): void {
  useEffect(() => {
    if (screen === "controller" || screen === "telemetry") return;
    const costume = urlCostume() ?? costumeHistory()[0] ?? "classic";
    const index = Math.max(
      0,
      costumes.findIndex(({ id }) => id === costume),
    );
    if (screen !== "home" && screen !== "room") {
      warmRigs(index);
      return;
    }
    warmPosters(index, matchMedia(compactWardrobeQuery).matches);
    if (shouldParkWardrobe()) warmWardrobe(index);
  }, [screen]);
}
