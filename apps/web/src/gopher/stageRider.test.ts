/** Aiming never waits for full detail, and a late upgrade cannot interrupt a pull. */
import { Group } from "three";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  loadGopher,
  loadReplayGopher,
  loadStageGopher,
  loadStarterGopher,
  type GopherModel,
} from "./gopherModel";
import type { LaunchPresentation } from "./launchPresentation";
import { stageRider } from "./stageRider";

vi.mock("./gopherModel", () => ({
  loadGopher: vi.fn(),
  loadReplayGopher: vi.fn(),
  loadStageGopher: vi.fn(),
  loadStarterGopher: vi.fn(),
}));

function rig() {
  return {
    root: new Group(),
    pose: vi.fn(),
    aimHeadAlong: vi.fn(),
    expressSulk: vi.fn(),
    seatLift: vi.fn(() => 0),
    dispose: vi.fn(),
  } satisfies GopherModel;
}

function fixture(presentation?: LaunchPresentation) {
  const props = new Group();
  const dataset: DOMStringMap = {};
  const scene = stageRider({
    initial: { costume: "classic", presentation },
    view: undefined,
    props,
    canvas: { dataset },
    scenery: new Promise(() => undefined),
    wake: vi.fn(),
    unavailable: vi.fn(),
  });
  return { props, dataset, scene };
}

describe("starter-first aim", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.stubGlobal("document", { hidden: false });
    vi.stubGlobal("navigator", { onLine: true, hardwareConcurrency: 8 });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("renders while scenery is pending and applies detail only after release", async () => {
    const light = rig();
    const full = rig();
    vi.mocked(loadStarterGopher).mockResolvedValue(light);
    vi.mocked(loadGopher).mockResolvedValue(full);
    const { props, dataset, scene } = fixture();
    await vi.waitFor(() => {
      expect(scene.current()).toBe(light);
    });
    expect(dataset.riderTier).toBe("starter");
    expect(loadStageGopher).not.toHaveBeenCalled();
    expect(loadGopher).not.toHaveBeenCalled();

    scene.afterPaint(true);
    expect(loadGopher).not.toHaveBeenCalled();
    scene.afterPaint(false);
    await Promise.resolve();
    expect(loadGopher).toHaveBeenCalledOnce();
    expect(scene.current(true)).toBe(light);
    light.root.position.y = 4;
    expect(scene.current(false)).toBe(full);
    expect(full.root.position.y).toBe(4);
    expect(dataset.riderTier).toBe("detailed");
    expect(props.children).toEqual([full.root]);
    expect(light.dispose).toHaveBeenCalledOnce();
    scene.dispose();
    expect(full.dispose).toHaveBeenCalledOnce();
  });

  it("opens a game film with the compact animated rig, not the Studio GLB", async () => {
    const animated = rig();
    vi.mocked(loadReplayGopher).mockResolvedValue(animated);
    const { scene, dataset } = fixture({
      mode: "flight",
      power: 0.5,
      elevation: 40,
      launcher: "toothpick",
    });
    await vi.waitFor(() => {
      expect(scene.current()).toBe(animated);
    });
    expect(dataset.riderTier).toBe("replay");
    expect(loadStageGopher).not.toHaveBeenCalled();
    expect(loadGopher).not.toHaveBeenCalled();
    scene.dispose();
  });

  it("keeps a compact rider on phones even when the connection is fast", async () => {
    vi.stubGlobal("window", { matchMedia: () => ({ matches: true }) });
    const light = rig();
    vi.mocked(loadStarterGopher).mockResolvedValue(light);
    const { scene } = fixture();
    await vi.waitFor(() => {
      expect(scene.current()).toBe(light);
    });
    scene.afterPaint(false);
    expect(loadGopher).not.toHaveBeenCalled();
    scene.dispose();
  });

  it("keeps the lightweight rig on a slow connection", async () => {
    vi.stubGlobal("navigator", {
      onLine: true,
      hardwareConcurrency: 8,
      connection: { effectiveType: "3g" },
    });
    const light = rig();
    vi.mocked(loadStarterGopher).mockResolvedValue(light);
    const { scene } = fixture();
    await vi.waitFor(() => {
      expect(scene.current()).toBe(light);
    });
    scene.afterPaint(false);
    expect(loadGopher).not.toHaveBeenCalled();
    scene.dispose();
  });
});
