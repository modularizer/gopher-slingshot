/** Let Jerry finish speaking, then offer a short, interruptible welcome-to-video handoff. */
import { useEffect, useRef, useState } from "react";

const welcomeDelayMs = 6_800; // 3.9s greeting, then roughly 3s to choose.
const handoffDelayMs = 1_500;

export function useGuideAutoplay(enabled: boolean, watch: () => void): boolean {
  const declined = useRef(false);
  const visitedWelcome = useRef(false);
  const [announcing, setAnnouncing] = useState(false);
  useEffect(() => {
    if (!enabled) {
      // Leaving the welcome by choice also prevents a later Back tap from restarting autoplay.
      if (visitedWelcome.current) declined.current = true;
      return;
    }
    if (declined.current) return;
    visitedWelcome.current = true;
    let timer = 0;
    function wait(): void {
      window.clearTimeout(timer);
      setAnnouncing(false);
      if (document.hidden || declined.current) return;
      timer = window.setTimeout(() => {
        setAnnouncing(true);
        timer = window.setTimeout(() => {
          declined.current = true;
          setAnnouncing(false);
          watch();
        }, handoffDelayMs);
      }, welcomeDelayMs);
    }
    // Tapping Jerry or enabling sound is not a request to skip the video.
    wait();
    document.addEventListener("visibilitychange", wait);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", wait);
    };
  }, [enabled, watch]);
  return enabled && announcing;
}
