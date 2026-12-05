/** The rescue runs after impact through the actual scored replay entry point. */
import { Group, PerspectiveCamera, Scene } from "three";
import { describe, expect, it, vi } from "vitest";
import { mountJourney, presentationSeconds, spliceSeconds } from "./cinematicDirector";
import { digRescueContact } from "./cinematicTunnel";
import { tunnelPopSeconds } from "./cinematicTunnelPath";
import type * as DioramaFloor from "./dioramaFloor";
import { cinematicFlightSeconds } from "./cinematicFlight";
import { flightPhotoContact } from "./landingPhotoFrame";
import type { EngineFlightTrack } from "./engineFlightTrack";
import type { GopherModel } from "./gopherModel";
import type { LaunchPresentation } from "./launchPresentation";
import { launchCue } from "./launcherMotion";
import { rescueEpilogue } from "./terrainRescue";
import type { WildTerrain } from "./wildLandingTerrain";

// Leave canvas textures to the browser smoke test; these tests exercise the shared film timeline.
vi.mock("./cinematicWeather", () => ({
  cinematicWeather: () => ({ update: () => 0, dispose: () => undefined }),
}));
vi.mock("./cinematicTunnelGround", () => ({
  createTunnelGround: () => ({ root: new Group(), update: () => undefined }),
}));
vi.mock("./cinematicTunnelEffects", () => ({
  createTunnelEffects: () => ({ root: new Group(), update: () => undefined }),
}));
vi.mock("./dioramaFloor", async (importOriginal) => ({
  ...(await importOriginal<typeof DioramaFloor>()),
  contactShadow: () => () => undefined,
}));

const track: EngineFlightTrack = {
  durationSeconds: 8,
  points: [
    { seconds: 0, eastMeters: 0, forwardMeters: 0, heightMeters: 1 },
    { seconds: 4, eastMeters: 0, forwardMeters: 18, heightMeters: 14 },
    { seconds: 8, eastMeters: 0, forwardMeters: 36, heightMeters: 0 },
  ],
};
const actors = {
  forest: "Forest ranger rescue ATV",
  dry: "dry-rescue-medic-jeep",
  open: "open-rescue-farm-tractor",
  mountain: "Mountain rope rescue litter",
  snow: "ski-patrol-snowmobile",
};

function startShot(
  terrain?: WildTerrain,
  studio = false,
  mode: LaunchPresentation["mode"] = "flight",
) {
  const launch: LaunchPresentation = {
    launcher: "neighborhood",
    power: 0.62,
    elevation: 48,
    mode,
    cinematic: {
      impact: "ground",
      angle: "Auto",
      ...(studio || mode === "tunnel" ? {} : { track }),
    },
    ...(terrain ? { arrivalTerrain: terrain, rescuePreview: studio } : {}),
    ...(!studio && mode === "tunnel"
      ? { arrival: { latitudeDeg: 44, longitudeDeg: -122, heightMeters: 0 } }
      : {}),
  };
  const cue = launchCue(launch.launcher);
  const camera = new PerspectiveCamera(39);
  camera.position.set(-3, 3, 8);
  camera.lookAt(0, 1, 0);
  const rider: GopherModel = {
    root: new Group(),
    pose: vi.fn(),
    aimHeadAlong: vi.fn(),
    expressSulk: vi.fn(),
    seatLift: () => 0,
    dispose: vi.fn(),
  };
  rider.root.position.y = 1;
  const scene = new Scene();
  const launcher = new Group();
  scene.add(launcher);
  const journey = mountJourney(camera, rider, launch, cue, 0, scene, launcher);
  return { journey, rider, camera, cue, launch };
}

function flightRoute(journey: ReturnType<typeof mountJourney>) {
  const route = journey.route;
  if (!route) throw new Error("Missing flight route");
  return route;
}

describe("terrain-specific flight rescues", () => {
  for (const terrain of Object.keys(actors) as Array<keyof typeof actors>) {
    it(`stages a ${terrain} pickup after the original scored contact`, () => {
      const { journey, rider, camera, cue, launch } = startShot(terrain);
      const route = flightRoute(journey);
      const at = flightPhotoContact(route);
      const impact = journey.update(at, "Auto");
      expect(impact.title).toBe("Impact");
      expect(impact.scene.getObjectByName(actors[terrain])).toBeUndefined();
      expect(rider.root.position.distanceTo(route.touchdown)).toBeCloseTo(0);
      const rescue = journey.update(at + 4.6, "Auto");
      expect(rescue.title).toBe(rescueEpilogue(true, terrain)?.chapter);
      expect(rescue.scene.getObjectByName(actors[terrain])).toBeDefined();
      expect(rider.root.position.distanceTo(route.touchdown)).toBeGreaterThan(0.28);
      expect(camera.position.distanceTo(rider.root.position)).toBeLessThan(16);
      expect(presentationSeconds(cue, launch) - spliceSeconds(cue, launch)).toBeCloseTo(
        route.playbackTime(cinematicFlightSeconds) + 4.65,
      );
      expect(journey.update(at - 0.1, "Auto").title).not.toBe(rescue.title);
      journey.dispose();
    });
  }

  it("does not extend a regular shot and still allows no-score Studio staging", () => {
    const regular = startShot();
    const preview = startShot("forest", true);
    expect(presentationSeconds(regular.cue, regular.launch)).toBeCloseTo(
      spliceSeconds(regular.cue, regular.launch) +
        flightRoute(regular.journey).playbackTime(cinematicFlightSeconds),
    );
    const flightTime = flightPhotoContact(flightRoute(preview.journey));
    expect(preview.journey.update(flightTime + 2.5, "Auto").title).toBe("Forest ranger rescue");
    expect(preview.journey.update(flightTime - 1, "Auto").arrival.anchor).toBeDefined();
    preview.journey.dispose();
    regular.journey.dispose();
  });

  it("shows the same forest pickup after popping through the photographed ground", () => {
    const { journey, launch, cue } = startShot("forest", false, "tunnel");
    const pop = journey.update(tunnelPopSeconds + 0.4, "Auto");
    expect(pop.title).toBe("Pop out");
    expect(pop.arrival.anchor?.hole).toBeDefined();
    expect(pop.arrival.amount).toBeGreaterThan(0.5);
    const finish = journey.update(digRescueContact("forest") + 4.6, "Auto");
    expect(finish.title).toBe("Forest ranger rescue");
    expect(finish.scene.getObjectByName(actors.forest)).toBeDefined();
    expect(presentationSeconds(cue, launch) - spliceSeconds(cue, launch)).toBeCloseTo(
      digRescueContact("forest") + 6.1,
    );
    journey.dispose();
  });

  it("holds back the ocean panorama and helicopter until the swimmer reaches the surface", () => {
    const { journey, rider } = startShot("ocean", false, "tunnel");
    const surfaceTime = digRescueContact("ocean");
    const swimming = journey.update(surfaceTime - 1, "Auto");
    const submergedY = rider.root.position.y;
    expect(swimming.title).toBe("Swimming up");
    expect(swimming.arrival.amount).toBe(0);
    const surfaced = journey.update(surfaceTime + 0.25, "Auto");
    expect(surfaced.title).toBe("At the surface");
    expect(surfaced.arrival.amount).toBe(1);
    expect(rider.root.position.y).toBeGreaterThan(submergedY);
    expect(journey.update(surfaceTime + 2, "Auto").title).toBe("Ocean rescue");
    journey.dispose();
  });
});
