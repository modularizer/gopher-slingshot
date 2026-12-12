/** Own one cancellable glasses-free flyby on a live results globe. */
import type { GeoPoint } from "@gopher/engine";
import { type Group, type PerspectiveCamera, type Scene, type Vector3 } from "three";
import type { OrbitControls } from "three/addons/controls/OrbitControls.js";
import { surface } from "./matchGlobeArt";
import { allowOptionalGag } from "./sponsors/gagBudget";

import type { beginGlobeLanding } from "./globeLandingFlyby";
type Flyby = ReturnType<typeof beginGlobeLanding>;

export function makeLandingFinder(
  canvas: HTMLCanvasElement,
  scene: Scene,
  camera: PerspectiveCamera,
  orbit: OrbitControls,
  tracks: Group,
  wake: () => void,
  enabled: boolean,
) {
  if (!enabled)
    return { find: undefined, stop: () => undefined, draw: () => false, dispose: () => undefined };
  let token = 0;
  let active: { film: Flyby; previous: number; seconds: number; point: Vector3 } | undefined;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const focus = (point: Vector3) => {
    orbit.target.set(0, 0, 0);
    camera.position.copy(point).normalize().multiplyScalar(1.73);
    orbit.update();
    wake();
  };

  function stop(): void {
    token++;
    if (!active) return;
    const { film, point } = active;
    active = undefined;
    film.dispose();
    tracks.visible = true;
    orbit.enabled = true;
    focus(point);
    delete canvas.dataset.landingFlyby;
  }

  async function find(landing: GeoPoint, costume: string): Promise<void> {
    stop();
    const current = token;
    const point = surface(landing);
    if (!allowOptionalGag(motion.matches)) {
      focus(point);
      return;
    }
    try {
      const module = await import("./globeLandingFlyby");
      if (current !== token) return;
      const model = await module.prepareGlobeGopher(costume);
      if (current !== token) {
        model.dispose();
        return;
      }
      if (!allowOptionalGag(motion.matches)) {
        model.dispose();
        focus(point);
        return;
      }
      const film = module.beginGlobeLanding(scene, camera, point, model);
      active = { film, previous: performance.now(), seconds: 0, point };
      orbit.enabled = false;
      wake();
    } catch (error) {
      if (current !== token) return;
      console.debug("Gopher close-up unavailable", error);
      focus(point);
    }
  }

  const focusChanged = (event: KeyboardEvent) => {
    if (event.key === "Escape") stop();
  };
  const fullscreenChanged = () => {
    if (!document.fullscreenElement && active) stop();
  };
  document.addEventListener("fullscreenchange", fullscreenChanged);
  canvas.addEventListener("pointerdown", stop, true);
  canvas.addEventListener("wheel", stop, { capture: true, passive: true });
  window.addEventListener("keydown", focusChanged);
  motion.addEventListener("change", stop);
  document.addEventListener("visibilitychange", stop);

  return {
    find,
    stop,
    draw(now: number): boolean {
      if (!active) return false;
      active.seconds += Math.max(0, Math.min(0.09, (now - active.previous) / 1000));
      active.previous = now;
      const t = active.seconds;
      canvas.dataset.landingFlyby =
        t < 2.12 ? "approach" : t < 3.79 ? "nose" : t < 5.16 ? "wipe" : "pullback";
      tracks.visible = t < 1.75 || t > 5.66;
      if (active.film.draw(t)) return true;
      stop();
      return false;
    },
    dispose() {
      stop();
      canvas.removeEventListener("pointerdown", stop, true);
      canvas.removeEventListener("wheel", stop, true);
      window.removeEventListener("keydown", focusChanged);
      document.removeEventListener("fullscreenchange", fullscreenChanged);
      motion.removeEventListener("change", stop);
      document.removeEventListener("visibilitychange", stop);
    },
  };
}
