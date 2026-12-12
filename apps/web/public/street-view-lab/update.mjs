/** Ask this browser to update its game without deleting offline data or player settings. */
const check = document.querySelector("#update-check");
const actions = document.querySelector(".update-actions");
const utility = document.querySelector(".update-tools");
const status = document.querySelector("#update-status");
const detail = document.querySelector("#update-detail");
const lookout = document.querySelector(".update-lookout");
const latestLabel = document.querySelector("#update-latest");
const query = new URLSearchParams(location.search);
const revisionPattern = /^[a-f0-9]{40,64}$/;
const displayed = query.get("from") ?? "";
const returnLink = document.querySelector("#return-to-game");
const scope = new URL("../", import.meta.url);
const returnKey = "gopher-update-return-v1";
const expectedKey = "gopher-update-expected-v1";

function safeGameRoute(value) {
  if (typeof value !== "string" || value.length > 20_000 || !value.startsWith("/")) return;
  // Never allow a scheme-relative URL, URL normalizations via backslashes, or literal whitespace.
  if (value.startsWith("//") || /[\\\s]/.test(value)) return;
  const pathname = value.split(/[?#]/, 1)[0];
  if (!pathname.startsWith(scope.pathname)) return;
  const path = pathname.slice(scope.pathname.length);
  if (path && !/^[A-Za-z0-9_-]+(?:\/[A-Za-z0-9_-]+)*\/?$/.test(path)) return;
  if (/^(street-view-lab|assets|vendor)(\/|$)/i.test(path)) return;
  try {
    const address = new URL(value, scope);
    if (address.origin !== scope.origin || address.pathname !== pathname) return;
    address.searchParams.delete("expectedBuild");
    return address;
  } catch {
    // A malformed or unrelated saved route is not a return destination.
  }
}

function returnDestination() {
  if (query.get("return") !== "1") return new URL(scope.href);
  try {
    const saved = safeGameRoute(sessionStorage.getItem(returnKey));
    if (saved) return saved;
  } catch {
    // The same-origin referrer can still help when session storage is disabled.
  }
  try {
    const previous = new URL(document.referrer);
    if (previous.origin === scope.origin) {
      const address = safeGameRoute(previous.pathname + previous.search);
      if (address) return address;
    }
  } catch {
    // Direct visits may not have a referring page.
  }
  return new URL(scope.href);
}

const destination = returnDestination();
let expectedBuild;
function expectedReturn(revision) {
  expectedBuild = revision;
  const address = new URL(destination.href);
  if (expectedBuild) address.searchParams.set("expectedBuild", expectedBuild);
  returnLink.href = address.pathname + address.search + address.hash;
}

expectedReturn();
returnLink.addEventListener("click", () => {
  try {
    if (expectedBuild) sessionStorage.setItem(expectedKey, expectedBuild);
    else sessionStorage.removeItem(expectedKey);
  } catch {
    // Return works without storage; the game cannot independently confirm a mismatch then.
  }
});

function show(title, message = "", phase = "idle") {
  if (lookout) lookout.dataset.phase = phase;
  status.textContent = title;
  detail.textContent = message;
  detail.hidden = !message;
}

function waitForActivation(worker) {
  return new Promise((resolve, reject) => {
    const timeout = window.setTimeout(
      () => complete(new Error("Update still downloading.")),
      35_000,
    );
    function complete(error) {
      window.clearTimeout(timeout);
      worker.removeEventListener("statechange", next);
      if (error) reject(error);
      else resolve();
    }
    function next() {
      if (worker.state === "activated") complete();
      if (worker.state === "redundant") complete(new Error("The update could not install."));
    }
    worker.addEventListener("statechange", next);
    next();
  });
}

async function readBuild(address) {
  const response = await fetch(address, { cache: "no-store" });
  if (!response.ok) throw new Error("The game page is unavailable.");
  const html = new DOMParser().parseFromString(await response.text(), "text/html");
  const revision = html.querySelector("meta[name=gopher-build-revision]")?.content ?? "";
  if (!revisionPattern.test(revision)) throw new Error("The build could not be identified.");
  return { revision, when: html.querySelector("#gopher-boot time")?.dateTime };
}

async function newestBuild() {
  // The service worker excludes this path, so it identifies the published release.
  return readBuild(new URL("./play-online.html", import.meta.url));
}

async function installedBuild() {
  if (!navigator.serviceWorker?.controller) return;
  // This path is served through the active game worker, unlike the online recovery page.
  return readBuild(new URL("../index.html", import.meta.url)).catch(() => undefined);
}

async function installUpdate() {
  if (!("serviceWorker" in navigator)) throw new Error("Offline updates are not available.");
  const old = await navigator.serviceWorker.getRegistration(scope.href);
  const before = old?.active;
  let observed;
  const remember = () => {
    observed = old?.installing ?? old?.waiting ?? observed;
  };
  old?.addEventListener("updatefound", remember);
  try {
    const registration = await navigator.serviceWorker.register(new URL("sw.js", scope), {
      updateViaCache: "none",
    });
    let pending = registration.installing ?? registration.waiting ?? observed;
    if (!pending) {
      await registration.update();
      pending = registration.installing ?? registration.waiting ?? observed;
    }
    if (pending) {
      show("Downloading the update…", "", "downloading");
      await waitForActivation(pending);
    }
    return Boolean(pending || (before && registration.active !== before));
  } finally {
    old?.removeEventListener("updatefound", remember);
  }
}

function prioritizeReturn() {
  if (returnLink.classList.contains("update-primary")) return;
  const returnHadFocus = document.activeElement === returnLink;
  actions.prepend(returnLink);
  utility.prepend(check);
  returnLink.classList.add("update-primary");
  check.classList.remove("update-primary");
  check.textContent = "Check again";
  if (returnHadFocus) returnLink.focus({ preventScroll: true });
}

function updatePaused() {
  try {
    const preference = JSON.parse(localStorage.getItem("gopher.offline-play.v1"));
    return preference?.offline === true && preference?.allowUpdates !== true;
  } catch {
    return false;
  }
}

async function update() {
  if (check.disabled) return;
  if (updatePaused()) {
    show("Game updates are paused.", "Turn on Allow game updates in Settings to check.");
    prioritizeReturn();
    return;
  }
  check.disabled = true;
  void import("./recovery-telemetry.mjs")
    .then(({ countRecoveryUse }) => countRecoveryUse("update-check"))
    .catch(() => undefined);
  show("Looking for an update…");
  expectedReturn();
  const visibleCheck = new Promise((resolve) => window.setTimeout(resolve, 450));
  try {
    const [onlineCheck, installCheck] = await Promise.allSettled([newestBuild(), installUpdate()]);
    const latest = onlineCheck.status === "fulfilled" ? onlineCheck.value : undefined;
    const installed = await installedBuild();
    // Only ask the game to verify a build we know is present in this browser.
    if (latest && installed?.revision === latest.revision) expectedReturn(installed.revision);
    await visibleCheck;
    if (latestLabel && latest?.when && Number.isFinite(Date.parse(latest.when))) {
      const date = new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(latest.when));
      latestLabel.textContent = "Latest build: " + date;
      latestLabel.hidden = false;
    }
    if (!latest) {
      show("Couldn’t verify the latest version.", "Check your connection and try again.");
    } else if (revisionPattern.test(displayed) && latest.revision === displayed) {
      if (installed && installed.revision !== latest.revision) {
        show("The game you left was up to date.", "The offline copy is still catching up.");
      } else show("You’re up to date.");
    } else if (installed?.revision === latest.revision && revisionPattern.test(displayed)) {
      show("Update ready.", "Return to the game to open the verified build.");
    } else if (installed?.revision === latest.revision) {
      show("This install is up to date.");
    } else {
      show(
        "A newer version is online.",
        installCheck.status === "rejected"
          ? "This install couldn’t finish updating. Try again or play online."
          : "This install is still catching up. Check again in a moment.",
      );
    }
  } catch {
    await visibleCheck;
    show("Couldn’t check for updates.", "Check your connection and try again.");
  } finally {
    prioritizeReturn();
    check.disabled = false;
  }
}
check.addEventListener("click", update);
if (query.get("check") === "1") void update();
