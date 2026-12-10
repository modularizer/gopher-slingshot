/** Prepare only the selected gag's code. Factories never hold rigs, textures, or scene meshes. */
import { pocketMapCameo } from "./apex/apexGagTiming";
import type { ReplayCameo } from "./cameoSchedule";

interface LazyFactory<T> {
  prepare(): Promise<T | undefined>;
  peek(): T | undefined;
}

export function optionalFactory<T>(load: () => Promise<T>): LazyFactory<T> {
  let value: T | undefined;
  let pending: Promise<T | undefined> | undefined;
  return {
    prepare() {
      if (value !== undefined) return Promise.resolve(value);
      pending ??= Promise.resolve()
        .then(load)
        .then((factory) => (value = factory))
        .catch(() => undefined)
        .finally(() => {
          pending = undefined;
        });
      return pending;
    },
    peek: () => value,
  };
}

async function loadDinosaurGag() {
  const mod = await import("./optional/flight-dinosaur/dinosaurGag");
  await mod.warmDinosaurModels();
  return mod;
}
export const dinosaurLandingAct = optionalFactory(() =>
  loadDinosaurGag().then((mod) => mod.createDinosaurLanding),
);

export const optionalReplayGags = {
  fizz: optionalFactory(() => import("./apex/fizzAct").then((module) => module.createFizzAct)),
  burrow: optionalFactory(() =>
    import("./apex/burrowAct").then((module) => module.createBurrowAct),
  ),
  sandwich: optionalFactory(() =>
    import("./rescue/stageSandwich").then((module) => module.stageSandwich),
  ),
  rind: optionalFactory(() => import("./rescue/stageRind").then((module) => module.stageRind)),
  mint: optionalFactory(() => import("./dig/mintCameo").then((module) => module.createMintCameo)),
  "tunnel-work-crew": optionalFactory(() =>
    import("./dig/tunnelWorkCrew").then((module) => module.createTunnelWorkCrew),
  ),
  "tunnel-wrong-turn": optionalFactory(() =>
    import("./dig/tunnelWrongTurn").then((module) => module.createTunnelWrongTurn),
  ),
  "tunnel-minecart": optionalFactory(() =>
    import("./dig/tunnelMinecart").then((module) => module.createTunnelMinecart),
  ),
  anthill: optionalFactory(() =>
    import("./optional/landing-anthill/createAnthillLanding").then(
      (module) => module.createAnthillLanding,
    ),
  ),
  "ski-school": optionalFactory(() =>
    import("./optional/landing-ski-school/createSkiSchoolLanding").then(
      (module) => module.createSkiSchoolLanding,
    ),
  ),
  "ufo-rescue": optionalFactory(() =>
    import("./optional/landing-ufo/ufoRescue").then((module) => module.createUfoRescue),
  ),
  blackberry: optionalFactory(() =>
    import("./optional/landing-blackberry/blackberryRescue").then(
      (module) => module.createBlackberryRescue,
    ),
  ),
  "cloud-cup": optionalFactory(async () => {
    const mod = await import("./optional/flight-coffee/coffeeAct");
    await mod.warmCloudCup();
    return mod.createCloudCup;
  }),
  "orbital-sandwich": optionalFactory(() =>
    import("./optional/flight-orbital-sandwich/orbitalSandwich").then(
      (mod) => mod.createOrbitalSandwich,
    ),
  ),
  "carry-on-bird": optionalFactory(() =>
    import("./optional/flight-carry-on-bird/carryOnBird").then((mod) => mod.createCarryOnBird),
  ),
  "dinosaur-carry": optionalFactory(() =>
    loadDinosaurGag().then((mod) => mod.createDinosaurFlight),
  ),
  "broom-chase": optionalFactory(() =>
    import("./optional/flight-broom-chase/broomChase").then((mod) => mod.createBroomChase),
  ),
  "window-seat": optionalFactory(async () => {
    const mod = await import("./optional/flight-window-seat/windowSeat");
    await mod.warmWindowSeat();
    return mod.createWindowSeat;
  }),
  "space-window-wash": optionalFactory(async () => {
    const mod = await import("./optional/flight-space-window-wash/spaceWindowWash");
    await mod.warmSpaceWindowWash();
    return mod.createSpaceWindowWash;
  }),
  "yellow-submarine": optionalFactory(() =>
    import("./optional/landing-submarine/createSubmarineLanding").then(
      (mod) => mod.createSubmarineLanding,
    ),
  ),
  "whale-express": optionalFactory(() =>
    import("./optional/landing-whale/createWhaleLanding").then((mod) => mod.createWhaleLanding),
  ),
  volcano: optionalFactory(() =>
    import("./optional/volcano/createVolcanoLanding").then((module) => module.createVolcanoLanding),
  ),
};

export async function prepareReplayGag(id: ReplayCameo): Promise<boolean> {
  if (id === "dinosaur-carry") {
    const [flight, landing] = await Promise.all([
      optionalReplayGags[id].prepare(),
      dinosaurLandingAct.prepare(),
    ]);
    return flight !== undefined && landing !== undefined;
  }
  return id === pocketMapCameo || (await optionalReplayGags[id].prepare()) !== undefined;
}

export function replayGagReady(id: ReplayCameo): boolean {
  if (id === "dinosaur-carry" && !dinosaurLandingAct.peek()) return false;
  return id === pocketMapCameo || optionalReplayGags[id].peek() !== undefined;
}
