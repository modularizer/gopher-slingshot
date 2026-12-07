/** Moving a prepared turntable must keep its HTML nameplates with its canvas. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { takeWardrobe, warmWardrobe } from "./wardrobeDock";

class TestElement {
  readonly childNodes: TestElement[] = [];
  readonly dataset: Record<string, string> = {};
  className = "";
  parent: TestElement | undefined;

  constructor(readonly tagName: string) {}

  setAttribute(): void {
    // The canvas attributes do not affect adoption.
  }

  append(...children: TestElement[]): void {
    for (const node of children) {
      node.remove();
      node.parent = this;
      this.childNodes.push(node);
    }
  }

  remove(): void {
    if (!this.parent) return;
    this.parent.childNodes.splice(this.parent.childNodes.indexOf(this), 1);
    this.parent = undefined;
  }
}

vi.mock("./turntableScene", () => ({
  mountTurntable(canvas: TestElement) {
    const labels = new TestElement("div");
    labels.className = "wardrobe-claims";
    canvas.parent?.append(labels);
    return {
      reveal: vi.fn(),
      dispose() {
        labels.remove();
      },
    };
  },
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("wardrobe dock", () => {
  it.each([false, true])(
    "moves the canvas and its overlays together (prewarmed: %s)",
    async (warm) => {
      const body = new TestElement("body");
      const host = new TestElement("section");
      vi.stubGlobal("document", {
        body,
        createElement: (tagName: string) =>
          tagName === "section" ? host : new TestElement(tagName),
      });
      if (warm) warmWardrobe(0);
      const dock = await takeWardrobe(0);
      dock.attach(document.createElement("section"), 0, {
        select: vi.fn(),
        status: vi.fn(),
        spinRandomly: vi.fn(),
      });
      expect(host.childNodes.map(({ tagName, className }) => [tagName, className])).toEqual([
        ["canvas", ""],
        ["div", "wardrobe-claims"],
      ]);
      expect(body.childNodes).toEqual([]);
      dock.dispose();
      expect(host.childNodes).toEqual([]);
    },
  );
});
