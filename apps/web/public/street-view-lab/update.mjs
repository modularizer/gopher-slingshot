/** Ask this browser to update its game without deleting offline data or player settings. */
const check = document.querySelector("#update-check");
const status = document.querySelector("#update-status");
const detail = document.querySelector("#update-detail");
const latestLabel = document.querySelector("#update-latest");
const query = new URLSearchParams(location.search);
const revisionPattern = /^[a-f0-9]{40,64}$/;
const displayed = query.get("from") ?? "";

function show(title, message = "") {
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
  const scope = new URL("../", import.meta.url);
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
      show("Downloading the update…");
      await waitForActivation(pending);
    }
    return Boolean(pending || (before && registration.active !== before));
  } finally {
    old?.removeEventListener("updatefound", remember);
  }
}

async function update() {
  if (check.disabled) return;
  check.disabled = true;
  show("Looking for an update…");
  const visibleCheck = new Promise((resolve) => window.setTimeout(resolve, 450));
  try {
    const [onlineCheck, installCheck] = await Promise.allSettled([newestBuild(), installUpdate()]);
    const latest = onlineCheck.status === "fulfilled" ? onlineCheck.value : undefined;
    const installed = await installedBuild();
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
        show("You’re playing the latest version.", "The offline copy is still catching up.");
      } else show("You’re up to date.");
    } else if (installed?.revision === latest.revision && revisionPattern.test(displayed)) {
      show("Update ready.", "Return to the game. It usually refreshes on its own.");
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
    check.disabled = false;
  }
}
check.addEventListener("click", update);
if (query.get("check") === "1") void update();
