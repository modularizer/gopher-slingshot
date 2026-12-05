/** The course seed an address carries: the first match uses it, then the address drops it. */
import { useRef } from "react";
import { seedParam } from "./courseSeed";

/** The seed once, then undefined, so a rematch in the same room is a new random course. */
export function useCourseSeed(seed: number | undefined): () => number | undefined {
  const pending = useRef(seed);
  return () => {
    const taken = pending.current;
    if (taken === undefined) return undefined;
    pending.current = undefined;
    const url = new URL(location.href);
    url.searchParams.delete(seedParam);
    history.replaceState(null, "", url.pathname + url.search + url.hash);
    return taken;
  };
}
