/** Local dashboard affordances that survive refreshes without exposing rows outside the browser. */
const text = (node) => node?.textContent?.trim() ?? "";
const count = (value) => Number(value.replace(/[^\d]/g, ""));
const queryState = new Map();

function element(tag, label, className) {
  const node = document.createElement(tag);
  if (label) node.textContent = label;
  if (className) node.className = className;
  return node;
}

function addFunnel(section) {
  if (section.querySelector(".install-funnel")) return;
  const values = new Map(
    Array.from(section.querySelectorAll(".cards > div"), (card) => [
      text(card.querySelector("span")),
      count(text(card.querySelector("strong"))),
    ]),
  );
  const seen = values.get("Installs ever seen");
  if (!seen) return;
  const played = values.get("Installs ever played") ?? 0;
  const finished = values.get("Installs ever finished") ?? 0;
  const funnel = element("div", "", "install-funnel");
  funnel.setAttribute("aria-label", "All-time enrolled install funnel");
  for (const [label, value] of [
    ["Visited", seen],
    ["Played", played],
    ["Finished", finished],
  ]) {
    const row = element("div", "", "funnel-step");
    const ratio = Math.round((100 * value) / seen);
    const meter = element("progress");
    meter.max = seen;
    meter.value = value;
    meter.setAttribute("aria-label", `${label}: ${ratio}% of installs seen`);
    row.append(element("span", label), meter, element("strong", `${ratio}%`));
    funnel.append(row);
  }
  section.append(funnel);
}

function readRows(table) {
  return [...(table.tBodies[0]?.rows ?? [])].map((row) => ({
    row,
    term: text(row).toLocaleLowerCase(),
  }));
}

function labelColumns(table) {
  const metrics =
    /^(installs seen|played|finished|finished \/ played|games|failures|shots|reached|scored|fired|reports|opened|exit signals)$/i;
  const labels = [...(table.tHead?.rows[0]?.cells ?? [])];
  for (const [index, header] of labels.entries())
    if (metrics.test(text(header))) {
      header.classList.add("metric-cell");
      for (const row of table.tBodies[0]?.rows ?? [])
        row.cells[index]?.classList.add("metric-cell");
    }
  return labels.map(text);
}

function addFilter(table, key) {
  const frame = table.parentElement;
  if (!frame || frame.querySelector(".dashboard-filter")) return false;
  const rows = readRows(table);
  if (!rows.length) return false;
  const labels = labelColumns(table);
  if (
    ![
      "Browser installs",
      "Completion by browser",
      "Install",
      "Recent failures",
      "Setup and screen timing",
    ].some((prefix) => key.startsWith(prefix))
  )
    return false;
  const failures = labels.indexOf("Failures");
  const bar = element("div", "", "dashboard-filter");
  const form = element("label", "Filter");
  const search = element("input");
  search.type = "search";
  search.placeholder = key.startsWith("Recent failures")
    ? "Permission, browser, screen, or build"
    : failures >= 0
      ? "Browser, device, state, or install ID"
      : "Search rows";
  search.autocomplete = "off";
  search.dataset.dashboardFocus = key;
  const note = element("span", "", "filter-count");
  note.setAttribute("role", "status");
  const errors = element("input");
  errors.type = "checkbox";
  errors.dataset.dashboardFocus = key + ":errors";
  const errorLabel = element("label", "", "show-failures");
  errorLabel.append(errors, document.createTextNode("Failures only"));
  form.append(search);
  bar.append(form);
  if (failures >= 0) bar.append(errorLabel);
  bar.append(note);
  frame.prepend(bar);
  const current = queryState.get(key);
  search.value = current?.query ?? "";
  errors.checked = current?.errors ?? false;

  function update() {
    const value = search.value.trim().toLocaleLowerCase();
    queryState.set(key, { query: search.value, errors: errors.checked });
    let shown = 0;
    for (const { row, term } of rows) {
      row.hidden =
        !term.includes(value) || (errors.checked && count(text(row.cells[failures])) === 0);
      if (!row.hidden) shown++;
    }
    note.textContent = shown ? `${shown} of ${rows.length}` : "No matches";
  }
  bar.addEventListener("input", update);
  update();
  return true;
}

export function enhanceDashboard() {
  document.querySelectorAll(".private-history-cards").forEach(addFunnel);
  for (const [index, table] of [...document.querySelectorAll(".private-table > table")].entries()) {
    const section = table.closest("section");
    const title = text(section?.querySelector("h2"));
    addFilter(table, `${title}:${index}`);
  }
  for (const section of document.querySelectorAll("#dashboard-data > section")) {
    if (text(section.querySelector("h2")) === "Live now")
      section.classList.add("live-session-summary");
  }
}

enhanceDashboard();
let restoreFocus;
document.addEventListener("dashboard-before-refresh", () => {
  const entry = document.activeElement;
  const key = entry?.dataset.dashboardFocus;
  restoreFocus = key
    ? {
        key,
        start: entry.selectionStart,
        end: entry.selectionEnd,
        direction: entry.selectionDirection,
      }
    : undefined;
});
const main = document.querySelector("main");
if (main)
  new MutationObserver(() => {
    enhanceDashboard();
    if (!restoreFocus) return;
    const { key, start, end, direction } = restoreFocus;
    restoreFocus = undefined;
    if (document.activeElement !== document.body) return;
    const entry = document.querySelector(`[data-dashboard-focus="${CSS.escape(key)}"]`);
    entry?.focus({ preventScroll: true });
    if (start !== null && start !== undefined) entry?.setSelectionRange(start, end, direction);
  }).observe(main, { childList: true });
