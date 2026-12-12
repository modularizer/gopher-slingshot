/** Limit room creation to local play while Offline only mode is enabled. */
import { useState } from "react";
import { useOfflinePlay } from "./offlinePlay";

/** Private rooms get a random code; public ones are the shared lobby for their player limits. */
const visibilityChoices = [
  { id: "private", label: "Private (random code)", shortLabel: "Private" },
  { id: "public", label: "Public" },
  { id: "solo", label: "Just me (offline)", shortLabel: "Just me" },
] as const;
export type Visibility = (typeof visibilityChoices)[number]["id"];

export function useRoomVisibility(initial: Visibility) {
  const { offline } = useOfflinePlay();
  const [selected, setVisibility] = useState(initial);
  const options = offline ? visibilityChoices.filter(({ id }) => id === "solo") : visibilityChoices;
  const visibility = offline ? "solo" : selected;
  return { options, visibility, setVisibility } as const;
}
