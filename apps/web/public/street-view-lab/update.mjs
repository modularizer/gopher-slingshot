/** Ask this browser to update its game without deleting offline data or player settings. */
const check = document.querySelector("#update-check");
const status = document.querySelector("#update-status");
const latestLabel = document.querySelector("#update-latest");
const query = new URLSearchParams(location.search);
const revisionPattern = /^[a-f0-9]{40,64}$/;
const displayed = query.get("from") ?? "";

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

async function newestBuild() {
  if (!revisionPattern.test(displayed)) return;
  // This page is never served from an old game worker's navigation cache.
  const response = await fetch(new URL("./play-online.html", import.meta.url), {
    cache: "no-store",
  });
  if (!response.ok) throw new Error("The latest game page is unavailable.");
  const html = new DOMParser().parseFromString(await response.text(), "text/html");
  const newest = html.querySelector("meta[name=gopher-build-revision]")?.content ?? "";
  if (!revisionPattern.test(newest)) throw new Error("The latest build could not be identified.");
  return { revision: newest, when: html.querySelector("#gopher-boot time")?.dateTime };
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
      status.textContent = "Downloading the update…";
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
  status.textContent = "Checking for updates…";
  const visibleCheck = new Promise((resolve) => window.setTimeout(resolve, 450));
  try {
    const [latest, installed] = await Promise.all([newestBuild(), installUpdate()]);
    await visibleCheck;
    const newer = latest ? latest.revision !== displayed : installed;
    if (latestLabel && latest?.when && Number.isFinite(Date.parse(latest.when))) {
      const date = new Intl.DateTimeFormat(undefined, {
        dateStyle: "medium",
        timeStyle: "short",
      }).format(new Date(latest.when));
      latestLabel.textContent = "Latest build: " + date;
      latestLabel.hidden = false;
    }
    if (newer)
      status.textContent =
        "Yes. A newer build is ready. Reopen the installed game, or open it online below.";
    else if (latest) status.textContent = "No. This is the latest build.";
    else
      status.textContent =
        "No new download was needed. If the installed game still looks old, reopen it or open the latest build online below.";
  } catch {
    await visibleCheck;
    status.textContent = "Couldn’t check for updates. Make sure you’re online and try again.";
  } finally {
    check.disabled = false;
  }
}
check.addEventListener("click", update);
if (query.get("check") === "1") void update();
