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

describe("launch beam comparison", () => {
  const shot = { ...launch, elevationDeg: 32 };
  const flight = simulatePhysicalShot(at(0), at(0.02), {
    ...shot,
    maxTunnelMeters: 20_000_000,
    maxSpeedMetersPerSecond: 95,
  });
  it("places the real fired pitch and solved reference above the horizon", () => {
    const view = renderToStaticMarkup(
      createElement(DigBeamComparison, {
        launch: shot,
        origin: at(0),
        target: at(0.02),
        raw: flight,
        idealLaunch: { heading: 72, elevation: 38, meters: 2226, pending: false },
      }),
    );
    expect(view).toContain("Launch beam comparison");
    expect(view).toContain("90.0° E · 32.0° up");
    expect(view).toContain("72.0° E · 38.0° up");
    expect(view.match(/class="dig-ray is-ideal"/g)).toHaveLength(2);
    expect(view).toContain('y1="145"');
  });

  it("shows the target bearing but does not invent a pitch if the planner has no solution", () => {
    const view = renderToStaticMarkup(
      createElement(DigBeamComparison, {
        launch: shot,
        origin: at(0),
        target: at(0.02),
        raw: flight,
        idealLaunch: { heading: 72, meters: 2226, pending: false },
      }),
    );
    expect(view).toContain("72.0° E · Loft unavailable");
    expect(view.match(/class="dig-ray is-ideal"/g)).toHaveLength(1);
  });
});
