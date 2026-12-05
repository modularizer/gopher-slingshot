/** Wall-clock deadlines do not drift when frames are dropped or a tab is backgrounded. */
import { useEffect, useRef, useState } from "react";
import { turnHasEnded } from "./turnTiming";

export function useTurnExpiry(deadline: number | null | undefined, expire: () => void): void {
  const callback = useRef(expire);
  callback.current = expire;
  useEffect(() => {
    if (deadline == null) return;
    let alarm: number;
    function check(): void {
      window.clearTimeout(alarm);
      if (deadline == null) return;
      const wait = deadline - Date.now();
      if (wait > 0) alarm = window.setTimeout(check, wait);
      else callback.current();
    }
    check();
    return () => {
      window.clearTimeout(alarm);
    };
  }, [deadline]);
}

export function useTurnExpired(deadline: number | null | undefined): boolean {
  const [expired, setExpired] = useState<number>();
  useTurnExpiry(deadline, () => {
    if (deadline != null) setExpired(deadline);
  });
  return deadline != null && (expired === deadline || turnHasEnded(deadline, Date.now()));
}
