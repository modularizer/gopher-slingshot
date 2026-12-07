/** Only the signed-in viewer's route and matching name badge are emphasized. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { RoundGlobePlayerLabel } from "./RoundGlobePlayerLabel";
import { globeBeamStyle, globeShotColor } from "./matchGlobeScene";
import { markLocalRoundShot, type RoundGlobeShot } from "./roundGlobe";

const location = { latitudeDeg: 10, longitudeDeg: 15, heightMeters: 0 };
const others: RoundGlobeShot = {
  round: 1,
  playerId: "guest00001",
  player: "Hazel",
  fired: true,
  origin: location,
  originName: "Launch",
  target: location,
  targetName: "Target",
  score: 500,
  color: "#e297ff",
};
const mine: RoundGlobeShot = {
  ...others,
  round: 2,
  playerId: "guest00002",
  player: "Milo",
  color: "#75e6ff",
};

it("marks your shot by player ID without changing reveal order or color", () => {
  const reordered = markLocalRoundShot([mine, others], mine.playerId);
  const marked = markLocalRoundShot([others, mine], mine.playerId);
  expect(marked?.[0]).toBe(others);
  expect(marked?.[1]?.local).toBe(true);
  expect(reordered?.[0]).toEqual(marked?.[1]);
  expect(reordered?.[1]).toBe(others);
  expect(globeShotColor(marked?.[1] ?? others)).toBe(mine.color);
  expect(mine.local).toBeUndefined();
});

it("does not highlight someone else when watching or still identifying the viewer", () => {
  const shots = [others, mine];
  expect(markLocalRoundShot(shots, undefined)).toBe(shots);
  expect(markLocalRoundShot(shots, "observer")).toBe(shots);
});

it("preserves brightness and weight for others, but emphasizes your flight and tunnel", () => {
  expect(globeBeamStyle(false, false)).toMatchObject({
    linewidth: 2.1,
    opacity: 0.96,
    markerScale: 1,
  });
  expect(globeBeamStyle(false, true)).toMatchObject({ linewidth: 2.1, opacity: 0.67 });
  for (const underground of [false, true]) {
    const yours = globeBeamStyle(true, underground);
    const ordinary = globeBeamStyle(false, underground);
    expect(yours.linewidth).toBeGreaterThan(ordinary.linewidth);
    expect(yours.opacity).toBeGreaterThan(ordinary.opacity);
  }
});

it("labels only the viewer's row, with the same color as the beam", () => {
  const html = renderToStaticMarkup(
    createElement(RoundGlobePlayerLabel, { shot: { ...mine, local: true } }),
  );
  expect(html).toContain("Milo");
  expect(html).toContain('class="round-globe-you">You</span>');
  expect(html).toContain("color:#75e6ff");
  expect(
    renderToStaticMarkup(createElement(RoundGlobePlayerLabel, { shot: others })),
  ).not.toContain(">You<");
});
