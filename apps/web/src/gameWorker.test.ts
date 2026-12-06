/** The first offline install stays quiet; every later update can replace the open app. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { registerGameWorker } from "./gameWorker";

function appPage(alreadyInstalled: boolean) {
  const worker = Object.assign(new EventTarget(), {
    controller: alreadyInstalled ? {} : null,
    register: vi.fn(),
  });
  const reload = vi.fn();
  vi.stubGlobal("navigator", { serviceWorker: worker, onLine: true });
  vi.stubGlobal("document", { readyState: "loading" });
  vi.stubGlobal("window", new EventTarget());
  vi.stubGlobal("location", { reload });
  return { worker, reload };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("installed app controller changes", () => {
  it("does not reload on first install, but does on the second controller change", () => {
    const { worker, reload } = appPage(false);
    registerGameWorker("/game/");
    worker.dispatchEvent(new Event("controllerchange"));
    expect(reload).not.toHaveBeenCalled();
    worker.dispatchEvent(new Event("controllerchange"));
    worker.dispatchEvent(new Event("controllerchange"));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});
