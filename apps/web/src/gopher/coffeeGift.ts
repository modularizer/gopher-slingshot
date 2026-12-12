/** A warm takeaway cup, delivered on the real launcher deck without touching a shot. */
import {
  BoxGeometry,
  CanvasTexture,
  CatmullRomCurve3,
  CircleGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  SRGBColorSpace,
  TorusGeometry,
  TubeGeometry,
  Vector3,
  type Scene,
} from "three";
import { apexActing } from "../sponsors/apex/apexActing";
import { tunnelFade } from "./cinematicTunnelPath";
import { disposeTurntableArt } from "./disposeTurntableArt";
import type { GopherModel } from "./gopherModel";
import type { StageInput } from "./stageInput";

const finish = 3.3;
const amber = (color: number, roughness = 0.88) => new MeshStandardMaterial({ color, roughness });

function coffeeSleeve(): CanvasTexture {
  const image = document.createElement("canvas");
  image.width = 768;
  image.height = 128;
  const ctx = image.getContext("2d");
  if (ctx) {
    ctx.fillStyle = "#31604a";
    ctx.fillRect(0, 0, image.width, image.height);
    for (let x = 1; x < image.width; x += 5) {
      ctx.fillStyle = x % 3 ? "#244938" : "#608770";
      ctx.globalAlpha = 0.2;
      ctx.fillRect(x, 0, 2, 128);
    }
    ctx.globalAlpha = 1;
    ctx.strokeStyle = "#e5c38a";
    ctx.lineWidth = 2;
    for (const middle of [96, 288, 480, 672]) {
      ctx.beginPath();
      ctx.roundRect(middle - 69, 25, 138, 78, 7);
      ctx.stroke();
      ctx.fillStyle = "#f6dfaf";
      ctx.textAlign = "center";
      ctx.font = "bold 26px Georgia";
      ctx.fillText("BURROW", middle, 59);
      ctx.font = "800 16px system-ui";
      ctx.fillText("C O F F E E", middle, 83);
    }
  }
  const texture = new CanvasTexture(image);
  texture.colorSpace = SRGBColorSpace;
  return texture;
}

function takeaway(): Group {
  const cup = new Group();
  cup.name = "Burrow Coffee";
  const paper = amber(0xcb9e62, 0.91);
  const lid = amber(0xffe9bd, 0.57);
  const walls = new Mesh(new CylinderGeometry(0.13, 0.087, 0.267, 36), paper);
  walls.position.y = 0.14;
  const sleeve = new Mesh(
    new CylinderGeometry(0.123, 0.105, 0.115, 36, 1, true),
    new MeshStandardMaterial({ map: coffeeSleeve(), roughness: 0.98 }),
  );
  sleeve.position.y = 0.133;
  const top = new Mesh(new CylinderGeometry(0.141, 0.137, 0.038, 36), lid);
  top.position.y = 0.281;
  const collar = new Mesh(new TorusGeometry(0.135, 0.009, 8, 36), lid);
  collar.rotation.x = Math.PI / 2;
  collar.position.y = 0.267;
  const slot = new Mesh(new CircleGeometry(0.025, 16), amber(0x3a241b));
  slot.rotation.x = -Math.PI / 2;
  slot.scale.y = 0.56;
  slot.position.set(0.046, 0.301, 0.077);
  cup.add(walls, sleeve, top, collar, slot);
  return cup;
}

function tray(): Group {
  const root = new Group();
  const cork = amber(0x9b6a42);
  const clay = amber(0xe6bf8a, 0.69);
  const disc = new Mesh(new CylinderGeometry(0.192, 0.177, 0.029, 34), cork);
  disc.position.y = 0.017;
  const lip = new Mesh(new TorusGeometry(0.181, 0.011, 8, 34), clay);
  lip.rotation.x = -Math.PI / 2;
  lip.position.y = 0.032;
  const napkin = new Mesh(new BoxGeometry(0.205, 0.008, 0.176), amber(0xded2af));
  napkin.position.set(0.024, 0.038, 0.017);
  napkin.rotation.y = 0.24;
  root.add(disc, lip, napkin);
  return root;
}

function steam(cup: Group) {
  const vapour = new Group();
  vapour.position.set(0.046, 0.308, 0.077);
  cup.add(vapour);
  const wisps = Array.from({ length: 3 }, (_, index) => {
    const spread = (index - 1) * 0.027;
    const curl = new CatmullRomCurve3([
      new Vector3(spread, 0, 0),
      new Vector3(spread * 1.9 - 0.012, 0.054, 0.014),
      new Vector3(spread * 2.4 + 0.015, 0.112, 0.024),
      new Vector3(spread * 2.9 + 0.009, 0.18, -0.023),
    ]);
    const line = new Mesh(
      new TubeGeometry(curl, 12, 0.0052 - index * 0.001, 5, false),
      new MeshBasicMaterial({
        color: 0xffeed2,
        transparent: true,
        opacity: 0.42 - index * 0.09,
        depthWrite: false,
      }),
    );
    vapour.add(line);
    return line;
  });
  return (time: number, calm: boolean) => {
    wisps.forEach((wisp, i) => {
      const cycle = calm ? 0.38 : (time * 0.5 + i * 0.23) % 1;
      wisp.position.y = cycle * 0.074;
      wisp.scale.setScalar(0.76 + cycle * 0.35);
      wisp.rotation.y = 0.28 * Math.sin(time * 10 + i);
      wisp.material.opacity = 0.36 * Math.sin(cycle * Math.PI);
    });
  };
}

function stageDeck(scene: Scene, opts: StageInput): number {
  return opts.compass ? (scene.getObjectByName("Compass dial")?.position.y ?? 0.34) + 0.016 : 0.007;
}

function selected(opts: StageInput): boolean {
  return (opts.presentation?.sabotage ?? opts.sabotage) === "coffee-gift";
}

export function createCoffeeGift() {
  const root = new Group();
  root.name = "Coffee delivery";
  const cup = takeaway();
  const coaster = tray();
  const haze = steam(cup);
  root.add(coaster, cup);
  let actor: GopherModel | undefined;
  let pose: ReturnType<typeof apexActing> | undefined;
  let last: number | undefined;
  let beat = 0;
  let active = false;
  const world = new Vector3();
  const sip = new Vector3();
  const target = new Vector3();
  const grip = new Vector3(-0.103, 0.147, 0.016);

  function placement(gopher: GopherModel, deck: number, settled: boolean): void {
    const slide = settled ? 1 : tunnelFade(0, 0.69, beat);
    coaster.position.set(1.73 - 1.0 * slide, deck, 0.52);
    coaster.rotation.y = 0.2 * (1 - slide);
    const lift = settled ? 0 : tunnelFade(0.7, 1.19, beat) * (1 - tunnelFade(2.24, 2.94, beat));
    cup.position.copy(coaster.position);
    cup.position.y += 0.048;
    cup.rotation.set(-0.32 * lift, -0.34, -0.38 * lift);
    if (lift > 0.001 && pose) {
      // Animated paw and cup move to the actual muzzle, returned to the same saucer.
      root.updateWorldMatrix(true, false);
      const jaw = gopher.root.getObjectByName("Jaw");
      if (jaw?.parent) {
        gopher.root.worldToLocal(jaw.getWorldPosition(sip));
        gopher.root.localToWorld(sip.set(sip.x - 0.155, sip.y - 0.21, sip.z + 0.135));
      } else {
        gopher.root.localToWorld(sip.set(-0.155, 0.42, 0.3));
      }
      const muzzle = root.worldToLocal(sip);
      cup.position.lerp(muzzle, 0.92 * lift);
      pose.left(root.localToWorld(target.copy(cup.position).add(grip)), 0.9 * lift);
      gopher.root.localToWorld(world.set(-0.22, 0.63, 0.58));
      pose.look(world, 0.52 * lift);
      pose.mouth(0.18 * lift);
    }
    haze(beat, settled);
  }

  return {
    closeup(
      scene: Scene,
      props: Group,
      gopher: GopherModel,
      opts: StageInput,
      elapsed: number,
      sampled: number,
    ): void {
      if (!selected(opts)) {
        root.visible = false;
        active = false;
        beat = 0;
        last = undefined;
        return;
      }
      if (actor !== gopher) {
        actor = gopher;
        pose = apexActing(gopher.root);
      }
      if (root.parent !== props) props.add(root);
      root.visible = true;
      const settled = opts.reducedMotion || opts.holding || sampled >= 0;
      // A late first paint must not skip the delivery on a slower phone.
      if (!settled && last !== undefined) beat += Math.max(0, Math.min(0.125, elapsed - last));
      last = elapsed;
      active = !settled && beat < finish;
      placement(gopher, stageDeck(scene, opts), settled);
    },
    playing(): boolean {
      return active;
    },
    dispose(): void {
      root.removeFromParent();
      disposeTurntableArt(root);
    },
  };
}
