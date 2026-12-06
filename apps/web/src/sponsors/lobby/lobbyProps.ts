/** Use the chosen lobby gopher itself as the actor; all placement edits are reversible. */
import { CanvasTexture, Group, MathUtils, Sprite, SpriteMaterial, Vector3 } from "three";
import { disposeTurntableArt } from "../../gopher/disposeTurntableArt";
import type { GopherModel } from "../../gopher/gopherModel";
import { moonLoamShoe } from "../sneakers/moonLoamShoe";
import { buildRainHat } from "./rainHat";
import { lobbyGagSeconds, type LobbyFight, type LobbyGag } from "./lobbyCadence";
import { createPlayFight, fightPose, type FightKind } from "./fights/lobbyFight";

const curve = MathUtils.smoothstep;
const clamp = (x: number): number => MathUtils.clamp(x, 0, 1);
const at = new Vector3();

function headTop(model: GopherModel): number {
  const head = model.root.getObjectByName("Head");
  if (!head) return 0.86;
  model.root.worldToLocal(head.getWorldPosition(at));
  return Math.max(0.84, at.y + 0.2);
}

function dustCloud() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 64;
  const ink = canvas.getContext("2d");
  if (!ink) throw new Error("Dust cloud requires 2D canvas");
  const wash = ink.createRadialGradient(32, 32, 4, 32, 32, 32);
  wash.addColorStop(0, "#ecc28ac4");
  wash.addColorStop(0.56, "#dab28558");
  wash.addColorStop(1, "#b19b7a00");
  ink.fillStyle = wash;
  ink.fillRect(0, 0, 64, 64);
  const texture = new CanvasTexture(canvas);
  const root = new Group();
  const puffs = Array.from({ length: 17 }, () => {
    const puff = new Sprite(new SpriteMaterial({ map: texture, depthWrite: false }));
    root.add(puff);
    return puff;
  });
  return {
    root,
    render(t: number): void {
      root.visible = t >= 0 && t < 1;
      if (!root.visible) return;
      for (const [i, puff] of puffs.entries()) {
        const w = i * 2.399;
        const wave = clamp((t - 0.008 * i) * 1.2);
        const radius = 0.07 + (0.1 + (i % 5) * 0.039) * wave;
        puff.position.set(
          Math.cos(w) * radius,
          0.024 + wave * (0.15 + 0.012 * i),
          Math.sin(w) * radius,
        );
        puff.scale.setScalar(0.04 + wave * (0.22 + 0.007 * i));
        puff.material.opacity = 0.64 * Math.sin(Math.PI * wave) * (1 - 0.32 * wave);
      }
    },
    dispose(): void {
      for (const puff of puffs) puff.material.dispose();
      texture.dispose();
      root.removeFromParent();
    },
  };
}

export function rainAct(model: GopherModel) {
  const position = model.root.position.clone();
  const original = model.root.quaternion.clone();
  const hat = buildRainHat();
  const cloud = dustCloud();
  const head = headTop(model);
  model.root.add(hat.root, cloud.root);
  return {
    draw(t: number, authored = false): void {
      const up = curve(t, 1.3, 2.62);
      const fall = curve(t, 2.89, 3.61);
      const flip = curve(t, 2.66, 2.98) * (1 - curve(t, 3.69, 4.25));
      const gone = curve(t, 3.73, 5.3);
      const tall = up * (1 - fall);
      const show = curve(t, 0.04, 0.58);
      const open = curve(t, 0.63, 1.52) * (1 - 0.98 * gone);
      const drop = Math.sin(Math.PI * curve(t, 3.5, 3.95)) * 0.045;
      const fail = 1 - curve(t, 4.89, 5.65);
      model.root.position.copy(position);
      model.root.position.y += tall * 0.37 + drop;
      model.root.rotation.z = Math.sin(t * 47) * tall * 0.037 + flip * 0.23;
      const sulk = curve(t, 3.6, 4.2) * fail * 0.86;
      if (sulk > 0) {
        if (!authored) model.pose("Idle", 0.15);
        model.expressSulk(sulk);
      }
      hat.root.visible = gone < 0.98;
      hat.root.scale.setScalar(Math.max(0.001, show));
      hat.root.position.set(0.37 * gone, head + 0.04 * tall - 0.41 * gone, 0.04);
      hat.root.rotation.set(0.055 * tall, t * 0.12, -3.4 * gone + flip * 0.39);
      hat.reef(0.31 + open * 0.69, flip);
      cloud.render(t - 3.56);
    },
    dispose(): void {
      model.root.position.copy(position);
      model.root.quaternion.copy(original);
      model.pose("Idle", 0.15);
      hat.root.removeFromParent();
      disposeTurntableArt(hat.root);
      cloud.dispose();
    },
  };
}

function hideRealPaws(model: GopherModel): () => void {
  const hidden: Group["children"] = [];
  model.root.traverse((node) => {
    if (
      node.visible &&
      /Fused[_ ]foot[_ ]fur|Low[_ ]warm[_ ]rear[_ ]claw|Painted[_ ]cinnamon[_ ]and[_ ]cream[_ ]coat/.test(
        node.name,
      )
    ) {
      hidden.push(node);
      node.visible = false;
    }
  });
  return () => {
    for (const node of hidden) node.visible = true;
  };
}

export function moonLoamAct(model: GopherModel) {
  const position = model.root.position.clone();
  const rotation = model.root.quaternion.clone();
  const unhide = hideRealPaws(model);
  const shoes = [-1, 1].map((side) => {
    const shoe = moonLoamShoe(side);
    shoe.scale.setScalar(0.63);
    model.root.add(shoe);
    return { shoe, side };
  });
  return {
    draw(t: number): void {
      const turn = curve(t, 0.9, 1.85) * (1 - curve(t, 4.23, 5.43));
      const slide = curve(t, 1.52, 3.78) * (1 - curve(t, 4.19, 5.4));
      const lurch = Math.sin(Math.PI * curve(t, 3.54, 4.32));
      model.root.position.copy(position);
      model.root.position.x += 0.46 * slide;
      model.root.position.y += 0.15 * lurch;
      model.root.rotation.y = -1.18 * turn;
      model.root.rotation.z = -0.3 * lurch;
      for (const { shoe, side } of shoes) {
        const step = Math.sin(t * 13 + (side > 0 ? 0 : Math.PI)) * turn;
        shoe.position.set(side * 0.127, 0.035 * Math.max(0, step), -step * 0.085 + 0.015);
        shoe.rotation.x = -step * 0.27;
      }
    },
    dispose(): void {
      unhide();
      model.root.position.copy(position);
      model.root.quaternion.copy(rotation);
      for (const { shoe } of shoes) {
        shoe.removeFromParent();
        disposeTurntableArt(shoe);
      }
    },
  };
}

const other = new Vector3();

function fightActor(model: GopherModel, rival: GopherModel) {
  const position = model.root.position.clone();
  const rotation = model.root.quaternion.clone();
  const yaw = model.root.rotation.y;
  const local = rival.root.getWorldPosition(other);
  model.root.parent?.worldToLocal(local);
  local.sub(position);
  const turn = MathUtils.clamp(Math.atan2(local.x, local.z), -1.48, 1.48);
  const side = Math.sign(local.x);
  return {
    draw(pose: ReturnType<typeof fightPose>): void {
      model.root.position.y = position.y + pose.lift;
      model.root.rotation.y = yaw + turn * pose.turn;
      model.root.rotation.z = -side * 0.26 * pose.lean;
      // Clear the prior sulk before layering this frame's flinch.
      model.pose("Idle", 0.15);
      if (pose.flinch > 0.001) model.expressSulk(pose.flinch * 0.66);
    },
    dispose(): void {
      model.root.position.copy(position);
      model.root.quaternion.copy(rotation);
      model.pose("Idle", 0.15);
    },
  };
}

function playFight(model: GopherModel, rival: GopherModel, gag: LobbyFight) {
  const layer = new Group();
  const board = model.root.parent?.parent?.parent;
  board?.add(layer);
  const effects = createPlayFight(layer);
  const kind: FightKind = gag === "snow" ? "snowball" : gag;
  const thrower = fightActor(model, rival);
  const receiver = fightActor(rival, model);
  return {
    draw(t: number): void {
      const progress = clamp(t / lobbyGagSeconds[gag]);
      thrower.draw(fightPose(kind, progress, "thrower"));
      receiver.draw(fightPose(kind, progress, "receiver"));
      effects.update(kind, progress, model.root, rival.root);
    },
    dispose(): void {
      effects.dispose();
      layer.removeFromParent();
      thrower.dispose();
      receiver.dispose();
    },
  };
}

export function mountLobbyProp(model: GopherModel, gag: LobbyGag, rival?: GopherModel) {
  if (gag === "sneakers") return moonLoamAct(model);
  if (gag === "rain-hat" || !rival) return rainAct(model);
  return playFight(model, rival, gag);
}
