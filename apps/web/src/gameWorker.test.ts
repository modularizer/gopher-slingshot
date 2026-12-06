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
  const playing = vi.fn().mockReturnValue(null);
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
  function replaceController(): void {
    worker.controller = {};
    worker.dispatchEvent(new Event("controllerchange"));
  }
  function notice(): ElementStub | undefined {
    return body.children.find((item) => item.isConnected);
  }
  return {
    registration,
    worker,
    reload,
    playing,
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

  it("keeps a match open, shows the restart action, and reloads when the match ends", async () => {
    const page = appPage(true);
    page.playing.mockReturnValue({});
    await boot();
    page.replaceController();
    expect(page.reload).not.toHaveBeenCalled();
    expect(page.notice()?.children[0]?.textContent).toContain("after this match");
    expect(page.notice()?.children[1]?.textContent).toBe("Restart now");
    page.playing.mockReturnValue(null);
    page.observerHooks[0]?.();
    expect(page.reload).toHaveBeenCalledTimes(1);
    expect(page.stopped).toHaveBeenCalledTimes(1);
  });

  it("only offers restart for a finished wait, then asks that worker to activate", async () => {
    const page = appPage(true);
    page.playing.mockReturnValue({});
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
    page.notice()?.children[1]?.dispatchEvent(new Event("click"));
    expect(incoming.postMessage).toHaveBeenCalledWith("GOPHER_ACTIVATE_UPDATE");
    expect(page.reload).not.toHaveBeenCalled();
    page.replaceController();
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
    expect(page.registration.update).toHaveBeenCalledTimes(2);
  });
});
