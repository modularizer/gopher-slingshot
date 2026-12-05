/** Starts a player on their detected location until they pick another launch origin. */
import { useEffect, useRef } from "react";
import { readDeviceOrigin } from "./deviceOrigin";

/** Launch from the player's detected location unless they chose one; a refusal keeps the preset. */
export function useDetectedOrigin(
  chosen: string | undefined,
  choose: (originId: string) => void,
): void {
  const asked = useRef(false);
  useEffect(() => {
    if (chosen !== undefined || asked.current) return;
    asked.current = true;
    readDeviceOrigin().then(
      ({ place }) => {
        choose(place.id);
      },
      () => undefined,
    );
  }, [chosen, choose]);
}
