/** Original fictional candy identity, printed onto the actual geometry of the flow-wrap. */
import { CanvasTexture, SRGBColorSpace } from "three";

const copper = "#dfaa63";
const cream = "#ffe4ae";

export function burrowBrand(front = true): CanvasTexture {
  const page = document.createElement("canvas");
  page.width = 1024;
  page.height = 432;
  const ctx = page.getContext("2d");
  if (!ctx) throw new Error("Burrow Bar label needs a drawing surface");
  baseStock(ctx);
  if (front) frontPrint(ctx);
  else backPrint(ctx);
  const map = new CanvasTexture(page);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 8;
  return map;
}

function baseStock(ctx: CanvasRenderingContext2D): void {
  const ink = ctx.createLinearGradient(0, 0, 1024, 380);
  ink.addColorStop(0, "#430e20");
  ink.addColorStop(0.2, "#621732");
  ink.addColorStop(0.56, "#852a3f");
  ink.addColorStop(0.79, "#5d182f");
  ink.addColorStop(1, "#320917");
  ctx.fillStyle = ink;
  ctx.fillRect(0, 0, 1024, 432);
  ctx.save();
  ctx.globalAlpha = 0.12;
  ctx.strokeStyle = copper;
  ctx.lineWidth = 2;
  for (let i = -5; i < 33; i++) {
    ctx.beginPath();
    ctx.moveTo(i * 42, 0);
    ctx.bezierCurveTo(i * 42 + 250, 260, i * 42 - 110, 230, i * 42 + 330, 432);
    ctx.stroke();
  }
  ctx.restore();
  ctx.lineWidth = 2;
  ctx.strokeStyle = copper;
  ctx.strokeRect(20, 20, 984, 392);
  ctx.strokeRect(30, 30, 964, 372);
  ctx.fillStyle = copper;
  for (const x of [41, 983]) {
    for (const y of [41, 391]) {
      ctx.beginPath();
      ctx.ellipse(x, y, 4, 4, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

function frontPrint(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = cream;
  ctx.textAlign = "center";
  ctx.fillStyle = "#59162a";
  ctx.beginPath();
  ctx.ellipse(174, 209, 98, 119, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 4;
  ctx.strokeStyle = copper;
  ctx.stroke();
  printMascot(ctx);
  const x = 655;
  ctx.fillStyle = copper;
  ctx.font = "700 24px sans-serif";
  ctx.fillText("•   D A R K   C H O C O L A T E   •", x, 104);
  ctx.shadowColor = "#280811";
  ctx.shadowOffsetY = 5;
  ctx.shadowBlur = 6;
  ctx.fillStyle = cream;
  ctx.font = "900 110px Georgia, serif";
  ctx.fillText("BURROW", x, 215);
  ctx.font = "900 102px Georgia, serif";
  ctx.fillText("BAR", x, 307);
  ctx.shadowBlur = ctx.shadowOffsetY = 0;
  ctx.fillStyle = copper;
  ctx.font = "700 21px sans-serif";
  ctx.fillText("F U E L  F O R  Q U E S T I O N A B L E  D E C I S I O N S", x, 358);
}

function printMascot(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = copper;
  ctx.beginPath();
  ctx.moveTo(106, 251);
  ctx.bezierCurveTo(106, 150, 135, 130, 174, 130);
  ctx.bezierCurveTo(213, 130, 242, 150, 242, 251);
  ctx.bezierCurveTo(251, 288, 97, 288, 106, 251);
  ctx.fill();
  ctx.fillStyle = "#fff0be";
  ctx.beginPath();
  ctx.ellipse(174, 230, 48, 29, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#581825";
  for (const x of [146, 201]) {
    ctx.beginPath();
    ctx.ellipse(x, 193, 8, 11, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.ellipse(174, 222, 13, 8, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fff9d5";
  ctx.fillRect(165, 235, 8, 14);
  ctx.fillRect(176, 235, 8, 14);
}

function backPrint(ctx: CanvasRenderingContext2D): void {
  ctx.fillStyle = cream;
  ctx.font = "900 58px Georgia, serif";
  ctx.fillText("BURROW BAR", 98, 141);
  ctx.font = "700 23px sans-serif";
  ctx.fillText("FIRST RULE OF WEIGHTLESS SNACKING:", 98, 208);
  ctx.font = "400 25px sans-serif";
  ctx.fillText("Unwrap it. Hold on to it. Eat the chocolate.", 98, 254);
  ctx.fillText("Suggested serving: one sensible gravity.", 98, 294);
  for (let i = 0; i < 34; i++) {
    const width = 2 + ((i * 17) % 5);
    ctx.fillRect(708 + i * 6, 238, width, 76);
  }
  ctx.font = "600 16px monospace";
  ctx.fillText("0 0 0 4 4  B U R R O W", 708, 340);
}
