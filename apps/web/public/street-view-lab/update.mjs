/** Ask this browser to update its game without deleting offline data or player settings. */
const check = document.querySelector("#update-check");
const status = document.querySelector("#update-status");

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

async function update() {
  check.disabled = true;
  status.textContent = "Checking for a newer build…";
  try {
    if (!("serviceWorker" in navigator)) throw new Error("Offline updates are not available.");
    const registration = await navigator.serviceWorker.register(
      new URL("../sw.js", import.meta.url),
      {
        updateViaCache: "none",
      },
    );
    let pending = registration.installing ?? registration.waiting;
    if (!pending) {
      await registration.update();
      pending = registration.installing ?? registration.waiting;
    }
    if (pending) {
      status.textContent = "Downloading the update…";
      await waitForActivation(pending);
      status.textContent = "Update ready. Close and reopen the installed game.";
    } else {
      status.textContent = "No newer build found. If the game was open, close and reopen it.";
    }
  } catch {
    status.textContent = "The check didn’t finish. Stay online and try again.";
  } finally {
    check.disabled = false;
  }
}
check.addEventListener("click", update);
