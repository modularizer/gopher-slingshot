/** Launch scenery stays an independent visual preference with a stable default. */
import { describe, expect, it } from "vitest";
import { launchScene, launchScenes } from "./launchScenes";

describe("launch diorama choices", () => {
  it("offers only the four themed locations", () => {
    expect(launchScenes.map(({ id }) => id)).toEqual(["street", "forest", "empire", "summit"]);
    for (const { id } of launchScenes) expect(launchScene(id)).toBe(id);
  });
  it("renames the residential scenery without breaking saved street selections", () => {
    const id = launchScene("street");
    expect(id).toBe("street");
    expect(launchScenes.find((scene) => scene.id === id)?.label).toBe("Residential Park");
  });
  it("defaults retired, missing, and unrecognized scenery to Residential Park", () => {
    expect(launchScene(null)).toBe("street");
    expect(launchScene("field")).toBe("street");
    expect(launchScene("plumber")).toBe("street");
  });
});
