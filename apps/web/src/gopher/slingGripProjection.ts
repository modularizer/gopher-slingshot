/** Follow the rider in the view actually painted, including sensor-driven phone cameras. */
import { Vector3, type Object3D, type PerspectiveCamera } from "three";

export function createSlingGripProjection(canvas: HTMLCanvasElement) {
  const frame = canvas.closest<HTMLElement>(".aim-scene");
  const point = new Vector3();
  let lastX = "";
  let lastY = "";
  return (
    rider: Object3D,
    camera: PerspectiveCamera | undefined,
    replay: boolean,
    studio: boolean,
  ): void => {
    if (!frame || !camera || replay || studio) return;
    rider.getWorldPosition(point);
    point.y += 0.32;
    point.project(camera);
    const percent = (value: number) => Math.max(8, Math.min(92, value)).toFixed(1) + "%";
    const x = percent((1 + point.x) * 50);
    const y = percent((1 - point.y) * 50);
    if (x !== lastX) frame.style.setProperty("--sling-grip-x", (lastX = x));
    if (y !== lastY) frame.style.setProperty("--sling-grip-y", (lastY = y));
  };
}
