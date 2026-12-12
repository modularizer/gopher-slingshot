/** Copy the real WebGL frame into a stable 16:9 video surface and keep scenery attribution. */
const width = 854;
const height = 480;
const intervalMs = 1000 / 24;

export function createReplayFrameCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d", { alpha: false });
  if (!ctx) throw new Error("Couldn’t make a recording surface.");
  let last = -Infinity;
  return {
    canvas,
    paint(source: HTMLCanvasElement, credit: string, now = performance.now()): boolean {
      if (now - last < intervalMs - 1 || !source.width || !source.height) return false;
      last = now;
      const scale = Math.min(width / source.width, height / source.height);
      const w = source.width * scale;
      const h = source.height * scale;
      ctx.fillStyle = "#091614";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(source, (width - w) / 2, (height - h) / 2, w, h);
      if (credit) paintCredit(ctx, credit);
      return true;
    },
  };
}

function paintCredit(ctx: CanvasRenderingContext2D, credit: string): void {
  const text = credit.trim().slice(0, 160);
  ctx.font = "13px system-ui";
  const nameWidth = Math.min(width - 24, ctx.measureText(text).width + 18);
  ctx.fillStyle = "#081816db";
  ctx.fillRect(width - nameWidth - 10, height - 33, nameWidth, 23);
  ctx.fillStyle = "#edf8ec";
  ctx.textAlign = "right";
  ctx.fillText(text, width - 19, height - 17, width - 40);
}
