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
window.setInterval(() => void refresh(), 12_000);
