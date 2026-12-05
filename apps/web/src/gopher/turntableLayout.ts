/** Project the full costume roster onto a five-seat front arc on small screens. */
import type { Group } from "three";
import { turntableRadius, type buildTurntable } from "./turntableArt";
import { compactSeatOffset } from "./turntableMotion";

const compactRadius = 2.6;
const compactStep = 0.425;
const twoPi = 2 * Math.PI;
const mobileQuery =
  "(max-width: 600px), (pointer: coarse) and (max-width: 950px)";

export function turntableLayout(
  art: ReturnType<typeof buildTurntable>,
  operator: Group,
) {
  const media = matchMedia(mobileQuery);
  const { camera, deck, slots, table } = art;

  function placeDesktop(): void {
    deck.scale.set(1, 1, 1);
    table.position.z = 0;
    operator.position.set(4.53, 0, 0.57);
    for (const [i, slot] of slots.entries()) {
      const angle = (i * twoPi) / slots.length;
      slot.visible = true;
      slot.position.set(
        Math.sin(angle) * turntableRadius,
        0,
        Math.cos(angle) * turntableRadius,
      );
      slot.rotation.y = angle;
    }
  }

  function placeCompact(position: number): void {
    table.rotation.y = 0;
    // Keep the front seat centered on the unchanged spotlight.
    for (const [index, slot] of slots.entries()) {
      const offset = compactSeatOffset(position, index, slots.length);
      slot.visible = offset !== undefined;
      if (offset === undefined) continue;
      const angle = offset * compactStep;
      slot.position.set(
        Math.sin(angle) * compactRadius,
        0,
        Math.cos(angle) * compactRadius,
      );
      slot.rotation.y = angle;
    }
  }

  return {
    isCompact: (): boolean => media.matches,
    resize(width: number, height: number): void {
      const compact = media.matches;
      if (compact) {
        const scale = compactRadius / turntableRadius;
        deck.scale.set(scale, 1, scale);
        table.position.z = turntableRadius - compactRadius;
        operator.position.set(3.22, 0, 1.14);
      } else placeDesktop();
      camera.position.set(0.48, 2.2, 9.1);
      camera.lookAt(compact ? 0.29 : 0.44, 0.66, compact ? 1.64 : 1.25);
      camera.aspect = Math.max(1, width) / Math.max(1, height);
      const half = Math.atan(
        Math.max(
          Math.tan((39 * Math.PI) / 360),
          (compact ? 0.52 : 0.61) / camera.aspect,
        ),
      );
      camera.fov = (half * 360) / Math.PI;
      camera.updateProjectionMatrix();
    },
    place(position: number): void {
      if (media.matches) placeCompact(position);
      else table.rotation.y = (-position * twoPi) / slots.length;
    },
    watch(change: () => void): () => void {
      media.addEventListener("change", change);
      return () => {
        media.removeEventListener("change", change);
      };
    },
  };
}
