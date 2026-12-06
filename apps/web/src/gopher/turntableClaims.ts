/** Project names above the real gophers, then draw crisp browser text outside the GPU canvas. */
import { Vector3, type Group, type PerspectiveCamera } from "three";
import { costumes } from "./costumes";

const baseHeight = 1.38;
const figureHeight = 0.89;

/** Position editable, resolution-independent name tags from the same world-space seats. */
export function buildClaimPlaques(
  canvas: HTMLCanvasElement,
  slots: readonly Group[],
  camera: PerspectiveCamera,
) {
  const layer = document.createElement("div");
  layer.className = "wardrobe-claims";
  layer.setAttribute("aria-hidden", "true");
  canvas.parentElement?.append(layer);
  const tags = new Map<number, HTMLSpanElement>();
  const point = new Vector3();

  function setName(index: number, name: string | undefined): void {
    const existing = tags.get(index);
    if (!name) {
      existing?.remove();
      tags.delete(index);
      return;
    }
    const tag = existing ?? document.createElement("span");
    tag.className = "wardrobe-claim";
    tag.textContent = name;
    tag.title = name;
    if (existing) return;
    tag.hidden = true;
    tags.set(index, tag);
    layer.append(tag);
  }

  return {
    setNames(names: ReadonlyMap<string, string>): void {
      costumes.forEach(({ id }, index) => {
        setName(index, names.get(id));
      });
    },
    show(index: number, visible: boolean, scale: number): void {
      const tag = tags.get(index);
      const slot = slots[index];
      if (!tag || !slot) return;
      tag.hidden = !visible;
      if (!visible) return;
      slot.getWorldPosition(point);
      point.y += baseHeight + (scale - 1) * figureHeight;
      point.project(camera);
      tag.style.left = ((point.x + 1) * 50).toFixed(3) + "%";
      tag.style.top = ((1 - point.y) * 50).toFixed(3) + "%";
    },
    dispose(): void {
      tags.clear();
      layer.remove();
    },
  };
}
