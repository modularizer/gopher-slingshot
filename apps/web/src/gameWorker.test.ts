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
    controller: alreadyInstalled ? {} : null,
    register: vi.fn().mockResolvedValue(registration),
  });
  const reload = vi.fn();
  const body = new ElementStub();
  let phase = "lobby";
  const playing = vi.fn((selector: string) =>
    selector.includes(`[data-game-phase="${phase}"]`) ? body : null,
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
  function replaceController(controller = {}): void {
    worker.controller = controller;
    worker.dispatchEvent(new Event("controllerchange"));
  }
  function setPhase(next: string): void {
    phase = next;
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

afterEach(() => {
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

  it("hides while aiming, replaying or viewing final results, then offers restart in the lobby", async () => {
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
    expect(page.notice()?.children[0]?.textContent).toContain("Update ready");
    const restart = page.action(0);
    expect(restart?.textContent).toBe("Refresh game");
    restart?.dispatchEvent(new Event("click"));
    expect(page.reload).toHaveBeenCalledTimes(1);
    expect(page.stopped).toHaveBeenCalledTimes(1);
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

  it("dismisses only that update even when it later activates", async () => {
    const page = appPage(true);
    await boot();
    const first = waitingWorker("installed");
    page.registration.installing = first;
    page.registration.dispatchEvent(new Event("updatefound"));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(page.action(1)?.textContent).toBe("Dismiss");
    page.action(1)?.dispatchEvent(new Event("click"));
    expect(page.notice()).toBeUndefined();

    page.setPhase("aim");
    page.replaceController(first);
    page.setPhase("reveal");
    page.setPhase("lobby");
    expect(page.notice()).toBeUndefined();
    expect(page.reload).not.toHaveBeenCalled();

    const second = waitingWorker("installed");
    page.registration.installing = second;
    page.registration.dispatchEvent(new Event("updatefound"));
    await vi.advanceTimersByTimeAsync(1_000);
    expect(page.notice()?.children[0]?.textContent).toContain("Update ready");
    page.action(0)?.dispatchEvent(new Event("click"));
    expect(second.postMessage).toHaveBeenCalledWith("GOPHER_ACTIVATE_UPDATE");
    expect(first.postMessage).not.toHaveBeenCalled();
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
    expect(page.registration.update).toHaveBeenCalledTimes(2);
  });
});
