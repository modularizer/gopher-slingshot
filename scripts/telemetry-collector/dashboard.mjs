/** Refresh only the data, preserving the selected range and keyboard focus. */
async function refresh() {
  try {
    if (document.hidden) return;
    const response = await fetch("/snapshot" + location.search);
    if (!response.ok) return;
    const page = new DOMParser().parseFromString(await response.text(), "text/html");
    const data = page.getElementById("dashboard-data");
    if (data) document.getElementById("dashboard-data")?.replaceWith(data);
  } catch {
    // Keep the last good snapshot visible when the local collector restarts.
  }
}
const activeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
const view = new URL(location.href);
if (activeZone && view.searchParams.get("tz") !== activeZone) {
  view.searchParams.set("tz", activeZone);
  location.replace(view.href);
}
window.setInterval(() => void refresh(), 12_000);
