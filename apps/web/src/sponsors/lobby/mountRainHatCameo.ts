/** Dry Dirt alternate lobby cameo, rendered with Jerry on the actual wardrobe stage. */
import {
  ACESFilmicToneMapping,
  DirectionalLight,
  Mesh,
  ShaderMaterial,
  Vector3,
  WebGLRenderer,
} from "three";
import { loadGopher } from "../../gopher/gopherModel";
import { buildTurntable, podiumHeight } from "../../gopher/turntableArt";
import { disposeTurntableArt } from "../../gopher/disposeTurntableArt";
import { rainAct } from "./lobbyProps";

export async function mountRainHatCameo(canvas: HTMLCanvasElement) {
  const jerry = await loadGopher("classic", undefined, true);
  const art = buildTurntable(20);
  // The wardrobe beam shell assumes the standard lobby camera stays outside its cone.
  for (const item of art.scene.children) {
    if (item instanceof Mesh && item.material instanceof ShaderMaterial) item.visible = false;
  }
  const seat = art.slots[0];
  const shadow = art.shadows[0];
  if (!seat || !shadow) throw new Error("The front wardrobe pedestal is missing");
  shadow.visible = false;
  seat.add(jerry.root);
  jerry.root.position.y = podiumHeight;
  jerry.pose("Idle", 0.15);
  art.scene.updateMatrixWorld(true);
  const act = rainAct(jerry);
  const key = new DirectionalLight(0xffbd8c, 1.12);
  key.position.set(-1.8, 2.3, 4.7);
  art.scene.add(key);
  const renderer = new WebGLRenderer({ canvas, antialias: true });
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.88;
  const aim = new Vector3();
  const duration = 6.4;
  return {
    duration,
    draw(t: number): void {
      const height = canvas.height;
      const width = canvas.width;
      renderer.setViewport(0, 0, width, height);
      const camera = art.camera;
      camera.aspect = width / Math.max(1, height);
      const close = Math.max(0, 1 - Math.max(0, t - 1.04) * 0.8);
      const cameraT = Math.min(1, t / duration);
      const lift = Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 1.16) / 2.63)));
      camera.position.set(0.55 - cameraT * 0.81, 1.16 + close * 0.17, 5.9 - close * 0.82);
      camera.fov = 39;
      aim.set(0, 0.79 + close * 0.29 + lift * 0.14, 3.43);
      camera.lookAt(aim);
      camera.updateProjectionMatrix();
      const gasp = Math.sin(Math.PI * Math.min(1, Math.max(0, (t - 1.18) / 2.69)));
      if (gasp > 0.02) jerry.pose("Cheer", 0.22 + gasp * 0.35);
      else jerry.pose("Idle", 0.11 + 0.035 * Math.sin(t * 2.8));
      act.draw(t, true);
      renderer.render(art.scene, camera);
    },
    dispose(): void {
      act.dispose();
      jerry.root.removeFromParent();
      jerry.dispose();
      disposeTurntableArt(art.scene);
      renderer.dispose();
    },
  };
}
