/** The comparison uses the submitted pitch and the real ideal chord in the same units as results. */
import { createElement } from "react";
import { simulatePhysicalShot } from "@gopher/engine";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DigBeamComparison } from "./DigBeamComparison";

const at = (longitudeDeg: number) => ({ latitudeDeg: 0, longitudeDeg, heightMeters: 0 });
const launch = { launcherId: "sapling", azimuthDeg: 90, elevationDeg: -45, power: 1 };
const raw = (target: number) =>
  simulatePhysicalShot(at(0), at(target), {
    ...launch,
    maxSpeedMetersPerSecond: 95,
    maxTunnelMeters: 20_000_000,
    completeTunnel: true,
  });

describe("dig beam comparison", () => {
  it("draws both beams in compass and profile and describes both to screen readers", () => {
    const view = renderToStaticMarkup(
      createElement(DigBeamComparison, { launch, origin: at(0), target: at(60), raw: raw(60) }),
    );
    expect(view.match(/class="dig-ray"/g)).toHaveLength(2);
    expect(view.match(/class="dig-ray is-ideal"/g)).toHaveLength(2);
    expect(view).toContain("90.0° E · 45.0° down");
    expect(view).toContain("90.0° E · 30.0° down");
    expect(view).toContain("3,963 mi");
  });

  it("does not invent a compass arrow for straight-down ideal digs", () => {
    const view = renderToStaticMarkup(
      createElement(DigBeamComparison, { launch, origin: at(0), target: at(180), raw: raw(180) }),
    );
    expect(view.match(/class="dig-ray is-ideal"/g)).toHaveLength(1);
    expect(view).toContain("Any heading · 90.0° down");
  });
});
