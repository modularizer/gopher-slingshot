/** Check visible pose timing and direction tracking without changing the shot simulation. */
import { Group, Quaternion, Vector3 } from "three";
import { describe, expect, it } from "vitest";
import { closeupDuration, flightDirection, flightRoutine } from "./gopherFlight";
import { headAim } from "./gopherHeadAim";
import { launchCue, launcherIds } from "./launcherMotion";

describe("flight close-up", () => {
  it("transitions from every launcher's signature through a tumble and into Superman", () => {
    for (const id of launcherIds) {
      const cue = launchCue(id);
      const airborne = closeupDuration(cue, "flight") - cue.detachSeconds;
      const opening = flightRoutine(cue, airborne * 0.12);
      const tumble = flightRoutine(cue, airborne * 0.42);
      const crossfade = flightRoutine(cue, airborne * 0.64);
      const hero = flightRoutine(cue, airborne * 0.83);
      expect(airborne).toBeGreaterThanOrEqual(1.64);
      expect(tooEarly(opening.clip)).toBe(false);
      expect(tumble.clip).toBe("Tumble");
      expect(crossfade.from?.clip).toBe("Tumble");
      expect(crossfade.tracking).toBeGreaterThan(0);
      expect(crossfade.tracking).toBeLessThan(1);
      expect(hero.clip).toMatch(/^Superman/);
      expect(hero.tracking).toBe(1);
      expect(closeupDuration(cue, "tunnel")).toBe(cue.duration);
    }
  });

  it("tracks the actual close-up direction and works with a rotated scene parent", () => {
    const parent = new Group();
    parent.rotation.y = 0.57;
    const root = new Group();
    const head = new Group();
    const hips = new Group();
    const neck = new Group();
    neck.position.y = 0.45;
    head.position.y = 0.19;
    head.rotation.set(-0.2, 0.14, 0.07);
    parent.add(root);
    root.add(hips, neck);
    neck.add(head);
    const aim = headAim(root, head, hips, neck);
    const target = new Vector3();
    const flat = flightDirection(target.clone(), 1.1, 0);
    expect(flat.y).toBeCloseTo(0);
    for (const pitch of [0, 25, 80]) {
      aim.restore();
      root.quaternion.identity();
      flightDirection(target, 1.1, pitch);
      aim.point(target, 1);
      const facing = new Vector3(0, 0, 1).applyQuaternion(
        head.getWorldQuaternion(new Quaternion()),
      );
      expect(facing.dot(target)).toBeCloseTo(1, 6);
      expect(facing.z).toBeLessThan(0);
      const spine = head
        .getWorldPosition(new Vector3())
        .sub(hips.getWorldPosition(new Vector3()))
        .normalize();
      expect(spine.dot(target)).toBeGreaterThan(0.95);
    }
  });
});

function tooEarly(clip: string): boolean {
  return clip === "Tumble" || clip.startsWith("Superman");
}
