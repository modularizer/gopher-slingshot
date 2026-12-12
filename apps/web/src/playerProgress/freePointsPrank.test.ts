/** The unclicked easter egg is a dormant button, not an always-running render. */
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { FreePointsPrank } from "./FreePointsPrank";

describe("Shotbook free points prank", () => {
  it("renders no vending animation or punchline until the player opts in", () => {
    const html = renderToStaticMarkup(createElement(FreePointsPrank));
    expect(html).toContain('type="button"');
    expect(html).toContain('aria-expanded="false"');
    expect(html).toContain("Get free points");
    expect(html).not.toContain("free-points-scene");
    expect(html).not.toContain("Traffic cones");
  });
});
