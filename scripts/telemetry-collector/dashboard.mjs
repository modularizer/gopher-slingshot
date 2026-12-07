/** Refresh the current view when the loopback collector commits a new snapshot. */
const activeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const view = new URL(location.href);
if (activeZone && view.searchParams.get("tz") !== activeZone) {
  view.searchParams.set("tz", activeZone);
  location.replace(view.href);
} else {
  const status = document.getElementById("dashboard-live-status");
  const setStatus = (message) => {
    if (status && status.textContent !== message) status.textContent = message;
  };
  let socket;
  let retry;
  let delay = 500;
  let seen = 0;
  let fetching = false;
  let dirty = false;
  let composing = false;
  let previous = "";
  async function refresh() {
    dirty = true;
    if (fetching || document.hidden || composing) return;
    fetching = true;
    try {
      do {
        dirty = false;
        const response = await fetch("/snapshot" + view.search, {
          cache: "no-store",
          signal: AbortSignal.timeout(7000),
        });
        if (!response.ok) return;
        const html = await response.text();
        if (html === previous) continue;
        const page = new DOMParser().parseFromString(html, "text/html");
        const data = page.getElementById("dashboard-data");
        if (data && !composing) {
          document.dispatchEvent(new Event("dashboard-before-refresh"));
          document.getElementById("dashboard-data")?.replaceWith(data);
          previous = html;
        }
      } while (dirty && !document.hidden && !composing);
    } catch {
      // Keep the last good snapshot visible when the local collector restarts.
    } finally {
      fetching = false;
    }
  }
  function connect() {
    if (socket || !("WebSocket" in window)) return;
    const url = new URL("/live", location.href);
    url.protocol = location.protocol === "https:" ? "wss:" : "ws:";
    try {
      socket = new WebSocket(url);
    } catch {
      setStatus("Live connection unavailable · refreshing periodically");
      return;
    }
    seen = Date.now();
    socket.addEventListener("open", () => {
      seen = Date.now();
      delay = 500;
      setStatus("Live updates on");
    });
    socket.addEventListener("message", ({ data }) => {
      seen = Date.now();
      if (data === "refresh") void refresh();
    });
    socket.addEventListener("close", () => {
      socket = undefined;
      setStatus("Reconnecting live updates…");
      clearTimeout(retry);
      retry = setTimeout(connect, delay);
      delay = Math.min(delay * 2, 12_000);
      void refresh();
    });
  }
  document.addEventListener("compositionstart", () => {
    composing = true;
  });
  document.addEventListener("compositionend", () => {
    composing = false;
    void refresh();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      connect();
      void refresh();
    }
  });
  window.setInterval(() => {
    if (socket && Date.now() - seen > 45_000) socket.close();
    if (socket?.readyState !== window.WebSocket?.OPEN || !socket) void refresh();
  }, 12_000);
  // Relative date ranges still move when nobody sends events.
  window.setInterval(() => void refresh(), 60_000);
  if (!("WebSocket" in window)) setStatus("Live connection unavailable · refreshing periodically");
  connect();
}
