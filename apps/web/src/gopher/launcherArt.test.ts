/** Verify launcher roster parity, fully real geometry, separate release cues and replay. */
import { Box3, Mesh, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { launchers } from "../locations";
import { cradleClearanceSurface, cradleWing } from "./launcherCradle";
import { createLauncher } from "./launcherArt";
import { launchCue, launcherIds, launcherPose } from "./launcherMotion";

function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("Elastic segment missing");
  return value;
}

describe("illustrated launcher art and release motion", () => {
  it("has a unique 3D frame for every launcher in the game", () => {
    expect(launcherIds).toEqual(launchers.map(({ id }) => id));
    const silhouettes = launcherIds.map((id) => {
      const art = createLauncher(id);
      const body = art.root.getObjectByName("Launcher body");
      expect(body).toBeDefined();
      if (body === undefined) throw new Error("Launcher body missing");
      const bounds = new Box3().setFromObject(body);
      const size = bounds.getSize(new Vector3());
      expect(size.x).toBeGreaterThan(0.75);
      expect(size.y).toBeGreaterThan(1.4);
      expect(size.z).toBeGreaterThan(0.3);
      let meshCount = 0;
      body.traverse((item) => {
        if (item instanceof Mesh) meshCount++;
      });
      expect(meshCount).toBeGreaterThan(18);
      return [size.x, size.y, size.z, meshCount].join("/");
    });
    expect(new Set(silhouettes).size).toBe(launcherIds.length);
  });

  it("reserves most visual travel for high pull, across all nine tiers", () => {
    for (const id of launcherIds) {
      const cue = launchCue(id);
      const depth = (pull: number) => launcherPose(cue, pull, -1).pouchZ;
      expect(depth(0.2) - depth(0)).toBeLessThan(0.15);
      expect(depth(1) - depth(0.2)).toBeGreaterThan(1);
    }
  });

  it("bends only flexible forks and keeps the elastic sewn to each moving tie", () => {
    const start = (id: string) => {
      const art = createLauncher(id);
      const tie = required(art.root.getObjectByName("Left fork tie"));
      const segment = required(art.root.getObjectByName("Left saddle elastic")?.children[0]);
      const lowZ = tie.position.z;
      art.update(1, -1);
      const tipTravel = tie.position.z - lowZ;
      const tetherStart = segment.localToWorld(new Vector3(0, -0.5, 0));
      const tieTip = tie.localToWorld(new Vector3(0, 0.03617, 0));
      expect(tetherStart.distanceTo(tieTip)).toBeLessThan(0.003);
      art.update(0, -1);
      expect(tie.position.z).toBeCloseTo(lowZ, 6);
      return tipTravel;
    };
    expect(start("toothpick")).toBeGreaterThan(0.3);
    expect(start("sapling")).toBeGreaterThan(0.2);
    expect(start("planet")).toBe(0);
  });

  it("keeps the saddle low and connects the bands to its two fixed eyelets", () => {
    const art = createLauncher("planet");
    const cradle = art.root.getObjectByName("Low butt sling");
    const seat = cradle?.getObjectByName("Pelvis saddle");
    if (!cradle || !seat) throw new Error("Saddle missing");
    const bounds = new Box3().setFromObject(seat.clone());
    expect(bounds.max.y).toBeLessThan(0.04);
    expect(bounds.min.y).toBeGreaterThan(-0.045);
    expect(bounds.max.x - bounds.min.x).toBeGreaterThan(0.49);
    expect(cradleClearanceSurface(0.5, 0)).toBeUndefined();
    expect(cradleClearanceSurface(0, 0.11)).toBeUndefined();
    for (const [side, name] of [
      [-1, "Left saddle elastic"],
      [1, "Right saddle elastic"],
    ] as const) {
      const last = art.root.getObjectByName(name)?.children.at(-1);
      if (!last) throw new Error("Elastic end missing");
      for (const [pull, time] of [
        [0, -1],
        [1, -1],
        [1, 0.45],
        [1, 0.48],
      ] as const) {
        art.update(pull, time);
        const end = last.localToWorld(new Vector3(0, 0.5, 0));
        const eye = cradle.localToWorld(new Vector3(...cradleWing(side)));
        expect(end.distanceTo(eye)).toBeLessThan(0.004);
      }
    }
  });

  it("draws straight tensioned spans and lets slack bend without an elbow", () => {
    for (const id of launcherIds) {
      const art = createLauncher(id);
      const band = required(art.root.getObjectByName("Left saddle elastic"));
      const centers = (): Vector3[] =>
        band.children.map((piece) => piece.getWorldPosition(new Vector3()));
      const relaxed = centers();
      art.update(1, -1);
      const pulled = centers();
      const a = required(pulled[0]);
      const b = required(pulled.at(-1));
      const start = required(relaxed[0]);
      const finish = required(relaxed.at(-1));
      const length = a.distanceTo(b);
      const direction = b.clone().sub(a).normalize();
      expect(length).toBeGreaterThan(start.distanceTo(finish) + 0.12);
      for (const center of pulled) {
        expect(center.clone().sub(a).cross(direction).length()).toBeLessThan(0.001);
      }
      const detach = launchCue(id).detachSeconds;
      for (const t of [-1, detach, detach + 0.1, detach + 0.3]) {
        art.update(0, t);
        const vectors = centers();
        for (let i = 2; i < vectors.length; i++) {
          const p0 = required(vectors[i - 2]);
          const p1 = required(vectors[i - 1]);
          const p2 = required(vectors[i]);
          const step1 = p1.clone().sub(p0);
          const step2 = p2.clone().sub(p1);
          expect(step1.angleTo(step2)).toBeLessThan(0.16);
        }
      }
    }
  });

  it("stretches the pouch toward the camera and replays deterministically", () => {
    for (const id of launcherIds) {
      const art = createLauncher(id);
      const cue = launchCue(id);
      const relaxed = art.seat.clone();
      art.update(0.92, -1);
      // The relaxed fabric now starts farther back to clear the fork while occupied.
      expect(art.seat.z).toBeGreaterThan(relaxed.z + 0.06);
      expect(art.seat.y).toBeLessThan(relaxed.y - 0.1);
      art.update(0.92, cue.detachSeconds);
      const detached = art.seat.clone();
      art.update(0.92, cue.detachSeconds + Math.PI / (2 * cue.frequency));
      expect(art.seat.distanceTo(detached)).toBeGreaterThan(0.005);
      art.update(0.92, cue.detachSeconds);
      expect(art.seat.distanceTo(detached)).toBeLessThan(0.000001);
    }
  });

  it("sends the empty sling past the fork and rebounds across it repeatedly", () => {
    for (const id of launcherIds) {
      const art = createLauncher(id);
      const pouch = required(art.root.getObjectByName("Low butt sling"));
      const detach = launchCue(id).detachSeconds;
      let previous = 1;
      let crossings = 0;
      let leadingEdge = 0;
      for (let i = 0; i <= 130; i++) {
        art.update(1, detach + i * 0.005, 0);
        const delta = pouch.position.z - art.forkDepth;
        leadingEdge = Math.min(leadingEdge, delta);
        if (Math.abs(delta) < 0.003) continue;
        if (Math.sign(delta) !== previous) crossings += 1;
        previous = Math.sign(delta);
      }
      expect(leadingEdge).toBeLessThan(-0.07);
      expect(crossings).toBeGreaterThanOrEqual(5);
    }
  });

  it("changes the sling line substantially more than the fork tilt", () => {
    const art = createLauncher("planet");
    const body = required(art.root.getObjectByName("Launcher body"));
    const draw = (angle: number): Vector3 => {
      art.update(0, -1, angle);
      const resting = art.seat.clone();
      art.update(1, -1, angle);
      expect(Math.abs(body.rotation.x)).toBeLessThan(0.25);
      return art.seat.clone().sub(resting);
    };
    const down = draw(-67);
    const level = draw(0);
    const up = draw(83);
    expect(down.y).toBeGreaterThan(level.y + 0.3);
    expect(level.y).toBeGreaterThan(up.y + 0.2);
    expect(up.z).toBeLessThan(level.z * 0.85);
  });

  it("rotates the same fabric from the hips to the back and shoulders", () => {
    const art = createLauncher("planet");
    const sample = (elevation: number) => {
      art.update(0.9, -1, elevation);
      return {
        center: art.contactCenter.clone(),
        normal: new Vector3(0, 1, 0).applyQuaternion(art.contactTilt),
      };
    };
    const up = sample(82);
    const level = sample(0);
    const down = sample(-75);
    expect(up.center.y).toBeCloseTo(0);
    expect(up.normal.y).toBeGreaterThan(0.99);
    expect(level.center.y).toBeGreaterThan(0.25);
    expect(level.normal.z).toBeGreaterThan(0.99);
    expect(down.center.y).toBeGreaterThan(level.center.y + 0.15);
    expect(down.normal.y).toBeLessThan(-0.15);
    for (let angle = -89; angle < 89; angle++) {
      expect(sample(angle).center.distanceTo(sample(angle + 1).center)).toBeLessThan(0.014);
      expect(sample(angle).normal.angleTo(sample(angle + 1).normal)).toBeLessThan(0.06);
    }
  });

  it("keeps the pouch above the stage floor even at full vertical draw", () => {
    for (const id of launcherIds) {
      const art = createLauncher(id);
      const pad = required(art.root.getObjectByName("Pelvis saddle"));
      art.update(1, -1, 90);
      const bounds = new Box3().setFromObject(pad);
      expect(bounds.min.y).toBeGreaterThan(0.05);
    }
  });

  it("uses a separate spring or charge timing trajectory for every launcher", () => {
    const signatures = launcherIds.map((id) => {
      const cue = launchCue(id);
      expect(cue.duration).toBeGreaterThan(cue.detachSeconds);
      expect(cue.detachSeconds).toBeGreaterThan(cue.windup);
      expect(launcherPose(cue, 1, cue.detachSeconds - 0.04).action).toBeLessThan(0);
      expect(launcherPose(cue, 1, cue.detachSeconds + 0.04).action).toBeGreaterThan(0);
      return JSON.stringify([
        cue.detachSeconds,
        ...[0.12, 0.24, 0.4, 0.66].map((s) => launcherPose(cue, 0.83, s)),
      ]);
    });
    expect(new Set(signatures).size).toBe(launcherIds.length);
    expect(launchCue("unrecognized")).toEqual(launchCue("neighborhood"));
  });
});
