/** Passive recovery diagnostics, independent from running game code and update installation. */
const button = document.querySelector("#run-diagnostics");
const panel = document.querySelector("#update-diagnostics");
const status = document.querySelector("#diagnostics-status");
const results = document.querySelector("#diagnostics-results");
const scope = new URL("../", import.meta.url);
const notReported = "Not reported";
const revisionPattern = /^[a-f0-9]{40,64}$/;

function namedRevision(value) {
  return typeof value === "string" && revisionPattern.test(value) ? value.slice(0, 12) : undefined;
}

function baseRows() {
  const pageVersion = namedRevision(new URLSearchParams(location.search).get("from"));
  const installed =
    matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  return [
    ["Browser connection", navigator.onLine ? "Online" : "Offline"],
    ["Display mode", installed ? "Installed app" : "Browser"],
    ["Touch input", navigator.maxTouchPoints > 0 ? "Available" : "Not detected"],
    ["Secure context", isSecureContext ? "Yes" : "No"],
    ["Orientation API", typeof DeviceOrientationEvent === "function" ? "Available" : "Unavailable"],
    ["Motion API", typeof DeviceMotionEvent === "function" ? "Available" : "Unavailable"],
    ["Previous game build", pageVersion ?? notReported],
    ["Recent startup issue", startupIssue()],
  ];
}

function startupIssue() {
  try {
    return sessionStorage.getItem("gopher-diagnostic-boot") === "module-load"
      ? "Game module did not load"
      : "None known in this tab";
  } catch {
    return notReported;
  }
}

const permissions = [
  ["Location permission", "geolocation"],
  ["Camera permission", "camera"],
  ["Accelerometer permission", "accelerometer"],
  ["Gyroscope permission", "gyroscope"],
];

async function queryPermission(name) {
  try {
    const { state } = await navigator.permissions.query({ name });
    if (state === "granted") return "Granted";
    if (state === "denied") return "Denied";
    if (state === "prompt") return "Not yet decided";
  } catch {
    // No prompt: unsupported queries simply have no answer.
  }
  return notReported;
}

function workerState(registration) {
  if (!registration) return "Not registered";
  if (registration.installing) return "Installing";
  if (registration.waiting) return "Update waiting";
  if (registration.active) return "Active";
  return "Not active";
}

async function readWorker() {
  if (!navigator.serviceWorker) return [["Service worker", "Unavailable"]];
  try {
    const registration = await navigator.serviceWorker.getRegistration(scope.href);
    return [
      ["Service worker", workerState(registration)],
      ["Controls this tab", navigator.serviceWorker.controller ? "Yes" : "No"],
    ];
  } catch {
    return [["Service worker", notReported]];
  }
}

async function cachedRevision(cacheName) {
  const index = await caches.match(new URL("./index.html", scope).href, {
    cacheName,
    ignoreVary: true,
  });
  if (!index) return;
  const html = new DOMParser().parseFromString(await index.text(), "text/html");
  return namedRevision(html.querySelector("meta[name=gopher-build-revision]")?.content);
}

async function readCache() {
  if (typeof caches === "undefined") return [["Game offline caches", "Unavailable"]];
  try {
    // This is a summary of recent game caches, not a claim about which one the worker is using.
    const names = (await caches.keys()).filter((name) => /^gopher-[a-f0-9]{16}$/.test(name));
    const recent = await Promise.all(names.slice(-3).map(cachedRevision));
    const revisions = [...new Set(recent.reverse().filter(Boolean))];
    return [
      ["Game offline caches", String(names.length)],
      ["Recent cached game builds", revisions.join(", ") || "No cached build found"],
    ];
  } catch {
    return [["Game offline caches", notReported]];
  }
}

function limited(task, fallback) {
  let timer;
  const deadline = new Promise((resolve) => {
    timer = setTimeout(() => resolve(fallback), 2_500);
  });
  return Promise.race([task, deadline]).finally(() => clearTimeout(timer));
}

function renderRows(rows) {
  results.replaceChildren(
    ...rows.map(([label, value]) => {
      const wrapper = document.createElement("div");
      const term = document.createElement("dt");
      const definition = document.createElement("dd");
      term.textContent = label;
      definition.textContent = value;
      wrapper.append(term, definition);
      return wrapper;
    }),
  );
}

async function runDiagnostics() {
  button.disabled = true;
  void import("./recovery-telemetry.mjs")
    .then(({ countRecoveryUse }) => countRecoveryUse("recovery-diagnostics"))
    .catch(() => undefined);
  button.setAttribute("aria-expanded", "true");
  panel.hidden = false;
  status.textContent = "Checking this tab…";
  const basics = baseRows();
  renderRows(basics);
  try {
    const [allowed, worker, cache] = await Promise.all([
      Promise.all(
        permissions.map(async ([label, name]) => [
          label,
          await limited(queryPermission(name), notReported),
        ]),
      ),
      limited(readWorker(), [["Service worker", notReported]]),
      limited(readCache(), [["Game offline caches", notReported]]),
    ]);
    renderRows([...basics, ...allowed, ...worker, ...cache]);
    status.textContent = "Diagnostics complete.";
  } catch {
    status.textContent = "Some checks were unavailable in this browser.";
  } finally {
    button.disabled = false;
  }
}

button?.addEventListener("click", () => void runDiagnostics());
