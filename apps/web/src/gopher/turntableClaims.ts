/** Camera-facing player nameplates attached to the rotating character stops. */
import { CanvasTexture, Sprite, SpriteMaterial, SRGBColorSpace, type Group } from "three";
import { costumes } from "./costumes";

function nameplate(name: string): Sprite | undefined {
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");
  if (!ctx) return undefined;
  canvas.width = 384;
  canvas.height = 92;
  ctx.font = "bold 36px system-ui, sans-serif";
  let display = name;
  if (ctx.measureText(display).width > 338) {
    const chars = Array.from(name);
    while (chars.length && ctx.measureText(chars.join("") + "…").width > 338) {
      chars.pop();
    }
    display = chars.join("") + "…";
  }
  ctx.beginPath();
  ctx.roundRect(4, 4, 376, 84, 23);
  ctx.fillStyle = "#132526";
  ctx.fill();
  ctx.strokeStyle = "#ffd998";
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillStyle = "#fff2ca";
  ctx.fillText(display, 192, 46);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  const plaque = new Sprite(new SpriteMaterial({ map, depthWrite: false, toneMapped: false }));
  plaque.scale.set(1.04, 0.25, 1);
  plaque.position.y = 1.38;
  return plaque;
}

export function buildClaimPlaques(slots: readonly Group[]) {
  const plaques = new Map<number, { name: string; sprite: Sprite }>();
  function remove(index: number): void {
    const sprite = plaques.get(index)?.sprite;
    if (!sprite) return;
    sprite.removeFromParent();
    sprite.material.map?.dispose();
    sprite.material.dispose();
    plaques.delete(index);
  }
  function setName(index: number, name: string | undefined): void {
    if (plaques.get(index)?.name === name) return;
    remove(index);
    const slot = slots[index];
    const sprite = name && slot ? nameplate(name) : undefined;
    if (!name || !slot || !sprite) return;
    slot.add(sprite);
    plaques.set(index, { name, sprite });
  }
  return {
    setNames(names: ReadonlyMap<string, string>): void {
      costumes.forEach(({ id }, index) => {
        setName(index, names.get(id));
      });
    },
    show(index: number, visible: boolean): void {
      const sprite = plaques.get(index)?.sprite;
      if (sprite) sprite.visible = visible;
    },
    dispose(): void {
      for (const index of plaques.keys()) remove(index);
    },
  };
}
