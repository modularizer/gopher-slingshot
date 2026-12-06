/** Let Jerry finish speaking, then offer a short, interruptible welcome-to-video handoff. */
import { useEffect, useRef, useState } from "react";

const welcomeDelayMs = 6_800; // 3.9s greeting, then roughly 3s to choose.
const handoffDelayMs = 1_500;

export function useGuideAutoplay(enabled: boolean, watch: () => void): boolean {
  const declined = useRef(false);
  const [announcing, setAnnouncing] = useState(false);
  useEffect(() => {
    if (!enabled || declined.current) return;
    let timer = 0;
    function cancel(): void {
      declined.current = true;
      window.clearTimeout(timer);
      setAnnouncing(false);
    }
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
    wait();
    window.addEventListener("pointerdown", cancel, true);
    window.addEventListener("keydown", cancel, true);
    document.addEventListener("visibilitychange", wait);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointerdown", cancel, true);
      window.removeEventListener("keydown", cancel, true);
      document.removeEventListener("visibilitychange", wait);
    };
  }, [enabled, watch]);
  return enabled && announcing;
}
