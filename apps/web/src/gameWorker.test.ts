/** Cover fresh install, in-match deferral, explicit restart, and background update polling. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerGameWorker } from "./gameWorker";

class ElementStub extends EventTarget {
  isConnected = false;
  textContent = "";
  children: ElementStub[] = [];
  setAttribute = vi.fn();
  append(...nodes: ElementStub[]): void {
    this.children.push(...nodes);
    for (const node of nodes) node.isConnected = true;
  }
  remove(): void {
    this.isConnected = false;
  }
}

function appPage(alreadyInstalled: boolean) {
  vi.useFakeTimers();
  const registration = Object.assign(new EventTarget(), {
    installing: null as ReturnType<typeof waitingWorker> | null,
    waiting: null as ReturnType<typeof waitingWorker> | null,
    active: alreadyInstalled ? {} : null,
    update: vi.fn().mockResolvedValue(undefined),
  });
  const worker = Object.assign(new EventTarget(), {
    controller: alreadyInstalled ? { postMessage: vi.fn() } : null,
    register: vi.fn().mockResolvedValue(registration),
  });
  const reload = vi.fn();
  const body = new ElementStub();
  let phase = "lobby";
  let setupOpen = false;
  let challengeScreen = "";
  const playing = vi.fn((selector: string) =>
    selector.includes(`[data-game-phase="${phase}"]`) ||
    (setupOpen && selector.includes(".room-setup")) ||
    (challengeScreen !== "" && selector.includes(challengeScreen))
      ? body
      : null,
  );
  const stopped = vi.fn();
  const observerHooks: (() => void)[] = [];
  const windowStub = Object.assign(new EventTarget(), { setTimeout, clearTimeout, setInterval });
  const doc = Object.assign(new EventTarget(), {
    readyState: "loading",
    visibilityState: "visible",
    querySelector: playing,
    getElementById: () => body,
    createElement: () => new ElementStub(),
    body,
  });
  vi.stubGlobal("navigator", { serviceWorker: worker, onLine: true });
  vi.stubGlobal("document", doc);
  vi.stubGlobal("window", windowStub);
  vi.stubGlobal("location", { reload });
  vi.stubGlobal(
    "MutationObserver",
    class {
      constructor(work: () => void) {
        observerHooks.push(work);
      }
      observe = vi.fn();
      disconnect = stopped;
    },
  );
  function replaceController(controller = { postMessage: vi.fn() }): void {
    worker.controller = controller;
    worker.dispatchEvent(new Event("controllerchange"));
  }
  function setPhase(next: string): void {
    phase = next;
    for (const observe of observerHooks) observe();
  }
  function setSetup(open: boolean): void {
    setupOpen = open;
    for (const observe of observerHooks) observe();
  }
  function setChallenge(screen: string): void {
    challengeScreen = screen;
    for (const observe of observerHooks) observe();
  }
  function notice(): ElementStub | undefined {
    return body.children.find((item) => item.isConnected);
  }
  function action(index: number): ElementStub | undefined {
    return notice()?.children[1]?.children[index];
  }
  return {
    action,
    registration,
    worker,
    reload,
    setPhase,
    setSetup,
    setChallenge,
    stopped,
    observerHooks,
    replaceController,
    notice,
  };
}

function waitingWorker(state: ServiceWorkerState) {
  return Object.assign(new EventTarget(), { state, postMessage: vi.fn() });
}

async function boot(): Promise<void> {
  registerGameWorker("/game/");
  await Promise.resolve();
}

afterEach(async () => {
  await vi.advanceTimersByTimeAsync(0);
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("installed app controller changes", () => {
  it("does not reload on first install, but does on the second controller change", () => {
    const page = appPage(false);
    registerGameWorker("/game/");
    page.replaceController();
    expect(page.reload).not.toHaveBeenCalled();
    page.replaceController();
    page.replaceController();
    expect(page.reload).toHaveBeenCalledTimes(1);
  });

  it("does not register or poll while reopening directly into an active round", async () => {
    const page = appPage(true);
    page.setPhase("aim");
    await boot();
    expect(page.worker.register).not.toHaveBeenCalled();
    expect(page.registration.update).not.toHaveBeenCalled();
    page.setPhase("lobby");
    await Promise.resolve();
    expect(page.worker.register).toHaveBeenCalledTimes(1);
    expect(page.registration.update).toHaveBeenCalledTimes(1);
  });

  it("skips timed and resume checks in every gameplay phase and checks immediately in the lobby", async () => {
    const page = appPage(true);
    await boot();
    expect(page.registration.update).toHaveBeenCalledTimes(1);
    for (const phase of ["aim", "reveal", "complete"]) {
      page.setPhase(phase);
      await vi.advanceTimersByTimeAsync(120_000);
      for (const event of ["focus", "online", "pageshow"]) window.dispatchEvent(new Event(event));
      document.dispatchEvent(new Event("visibilitychange"));
      expect(page.registration.update).toHaveBeenCalledTimes(1);
    }
    page.setPhase("lobby");
    expect(page.registration.update).toHaveBeenCalledTimes(2);
  });

  it("checks immediately once for each entry from a safe landing page into the lobby", async () => {
    const page = appPage(true);
    page.setPhase("home");
    await boot();
    expect(page.registration.update).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(0);
    page.setPhase("lobby");
    expect(page.registration.update).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(0);
    page.setPhase("lobby");
    expect(page.registration.update).toHaveBeenCalledTimes(2);
    page.setPhase("home");
    expect(page.registration.update).toHaveBeenCalledTimes(2);
    page.setPhase("lobby");
    expect(page.registration.update).toHaveBeenCalledTimes(3);
  });

  it("defers a lobby-entry check until the foreground tab is back online", async () => {
    const page = appPage(true);
    page.setPhase("home");
    await boot();
    await vi.advanceTimersByTimeAsync(0);
    Object.defineProperty(document, "visibilityState", { value: "hidden", configurable: true });
    Object.defineProperty(navigator, "onLine", { value: false, configurable: true });
    page.setPhase("lobby");
    expect(page.registration.update).toHaveBeenCalledTimes(1);
    Object.defineProperty(document, "visibilityState", { value: "visible" });
    document.dispatchEvent(new Event("visibilitychange"));
    expect(page.registration.update).toHaveBeenCalledTimes(1);
    Object.defineProperty(navigator, "onLine", { value: true });
    window.dispatchEvent(new Event("online"));
    expect(page.registration.update).toHaveBeenCalledTimes(2);
  });

  it("hides while aiming, replaying or viewing final results, then refreshes automatically in the lobby", async () => {
    const page = appPage(true);
    await boot();
    page.setPhase("aim");
    page.replaceController();
    for (const phase of ["aim", "reveal", "aim", "reveal", "complete"]) {
      page.setPhase(phase);
      expect(page.notice()).toBeUndefined();
      expect(page.reload).not.toHaveBeenCalled();
    }
    page.setPhase("lobby");
    expect(page.notice()).toBeUndefined();
    expect(page.reload).toHaveBeenCalledTimes(1);
    expect(page.stopped).toHaveBeenCalledTimes(1);
  });

  it("defers a controller replacement during challenge playback through the comparison", async () => {
    const page = appPage(true);
    await boot();
    page.setChallenge(".challenge-replay");
    page.replaceController();
    expect(page.reload).not.toHaveBeenCalled();
    page.setChallenge(".challenge-results");
    expect(page.reload).not.toHaveBeenCalled();
    page.setChallenge("");
    expect(page.reload).toHaveBeenCalledTimes(1);
  });

  it.each([".challenge-loading", ".challenge-start", ".challenge-play"])(
    "defers update traffic while on %s",
    async (screen) => {
      const page = appPage(true);
      page.setChallenge(screen);
      await boot();
      expect(page.registration.update).not.toHaveBeenCalled();
      page.setChallenge("");
      await Promise.resolve();
      expect(page.registration.update).toHaveBeenCalledTimes(1);
    },
  );

  it("does not reload during permissions setup, including when returning from a system prompt", async () => {
    const page = appPage(true);
    await boot();
    page.setSetup(true);
    page.replaceController();
    document.dispatchEvent(new Event("visibilitychange"));
    window.dispatchEvent(new Event("focus"));
    expect(page.notice()).toBeUndefined();
    expect(page.reload).not.toHaveBeenCalled();
    page.setSetup(false);
    expect(page.reload).toHaveBeenCalledTimes(1);
  });

  it("hides a waiting notice when the game starts, and restores it on return to the lobby", async () => {
    const page = appPage(true);
    await boot();
    const incoming = waitingWorker("installing");
    page.registration.installing = incoming;
    page.registration.dispatchEvent(new Event("updatefound"));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(page.notice()).toBeUndefined();
    incoming.state = "installed";
    incoming.dispatchEvent(new Event("statechange"));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(page.notice()?.children[0]?.textContent).toContain("Update ready");
    for (const phase of ["aim", "reveal", "complete"]) {
      page.setPhase(phase);
      expect(page.notice()).toBeUndefined();
      expect(page.reload).not.toHaveBeenCalled();
    }
    page.setPhase("lobby");
    page.action(0)?.dispatchEvent(new Event("click"));
    expect(incoming.postMessage).toHaveBeenCalledWith("GOPHER_ACTIVATE_UPDATE");
    expect(page.reload).not.toHaveBeenCalled();
    page.replaceController(incoming);
    expect(page.reload).toHaveBeenCalledTimes(1);
  });

  it("dismisses the notice, not the eventual automatic update", async () => {
    const page = appPage(true);
    await boot();
    const incoming = waitingWorker("installed");
    page.registration.installing = incoming;
    page.registration.dispatchEvent(new Event("updatefound"));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(page.action(1)?.textContent).toBe("Dismiss");
    page.action(1)?.dispatchEvent(new Event("click"));
    expect(page.notice()).toBeUndefined();
    page.setPhase("aim");
    page.replaceController(incoming);
    page.setPhase("reveal");
    expect(page.reload).not.toHaveBeenCalled();
    page.setPhase("lobby");
    expect(page.reload).toHaveBeenCalledTimes(1);
  });

  it("never shows a failed update as ready and still checks while the window stays open", async () => {
    const page = appPage(true);
    await boot();
    const incoming = waitingWorker("installing");
    page.registration.installing = incoming;
    page.registration.dispatchEvent(new Event("updatefound"));
    incoming.state = "redundant";
    incoming.dispatchEvent(new Event("statechange"));
    await vi.advanceTimersByTimeAsync(120_000);
    expect(page.notice()).toBeUndefined();
    expect(page.registration.update).toHaveBeenCalledTimes(3);
  });
});
