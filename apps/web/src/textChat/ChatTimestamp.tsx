/** Show a message's age without reading out every clock tick in the chat live region. */
import { useEffect, useState } from "react";
import { chatAge } from "./chatTime";

export function useChatTime(open: boolean): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    if (!open) return;
    const refresh = (): void => {
      setNow(Date.now());
    };
    refresh();
    const timer = window.setInterval(refresh, 1000);
    return () => {
      window.clearInterval(timer);
    };
  }, [open]);
  return now;
}

export function ChatTimestamp({
  atMs,
  now,
  own,
}: {
  atMs: number;
  now: number;
  own: boolean;
}): React.JSX.Element {
  const exact = new Date(atMs);
  return (
    <time
      className="gopher-text-age"
      dateTime={exact.toISOString()}
      title={`${own ? "Sent" : "Received"} ${exact.toLocaleString()}`}
      aria-label={chatAge(atMs, now, true)}
      aria-live="off"
    >
      {chatAge(atMs, now)}
    </time>
  );
}
