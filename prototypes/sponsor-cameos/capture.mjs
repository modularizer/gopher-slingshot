/** Capture every timeline frame from the exact WebGL code used by the review page. */
import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import { once } from "node:events";

const [clip, output, ...stills] = process.argv.slice(2);
if (!["apex", "fizz", "sneakers", "rain", "rescue", "rind", "mint"].includes(clip) || !output)
  throw Error(
    "Usage: node capture.mjs apex|fizz|sneakers|rain|rescue|rind|mint output-directory [still-seconds…]",
  );
if (!process.env.PUPPETEER_MODULE || !process.env.CHROME_BIN)
  throw Error("Set PUPPETEER_MODULE and CHROME_BIN; see README.");
const { default: puppeteer } = await import(pathToFileURL(process.env.PUPPETEER_MODULE).href);
const path = resolve(output);
await mkdir(path, { recursive: true });
const browser = await puppeteer.launch({
  executablePath: process.env.CHROME_BIN,
  headless: true,
  args: [
    "--no-sandbox",
    "--disable-dev-shm-usage",
    "--use-gl=angle",
    "--use-angle=swiftshader",
    "--enable-unsafe-swiftshader",
    "--hide-scrollbars",
  ],
  defaultViewport: { width: 960, height: 600, deviceScaleFactor: 1 },
});
const fps = Number(process.env.CAMEO_FPS ?? "24");
if (!Number.isFinite(fps) || fps <= 0) throw Error("Capture frame rate must be positive.");
try {
  const page = await browser.newPage();
  page.on("pageerror", (error) => console.error("Scene error:", error));
  page.on("requestfailed", (r) => console.error("Failed:", r.url(), r.failure()?.errorText));
  page.on("console", (entry) => {
    if (entry.type() === "error") console.error(entry.text());
  });
  const url = process.env.CAMEO_ROOT ?? "http://127.0.0.1:4178";
  await page.goto(url + "/street-view-lab/sponsor-cameos.html?capture=1&clip=" + clip);
  await page.waitForFunction(() => window.commercial || document.querySelector("[data-failed]"), {
    timeout: 75_000,
  });
  const duration = await page.evaluate(() => window.commercial?.duration);
  if (!duration) throw Error("Could not mount scene for " + clip);
  const viewport = { x: 0, y: 0, width: 960, height: 600 };
  async function frame(seconds) {
    await page.evaluate(async (t) => {
      window.commercial.seek(t);
      await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)));
    }, seconds);
    return page.screenshot({ type: "jpeg", quality: 94, clip: viewport });
  }
  if (stills.length) {
    const { writeFile } = await import("node:fs/promises");
    for (const s of stills) {
      await writeFile(
        resolve(path, clip + "-" + Number(s).toFixed(2) + ".jpg"),
        await frame(Number(s)),
      );
    }
  } else {
    const record = spawn(
      "ffmpeg",
      [
        "-y",
        "-loglevel",
        "error",
        "-f",
        "image2pipe",
        "-framerate",
        String(fps),
        "-c:v",
        "mjpeg",
        "-i",
        "pipe:0",
        "-an",
        "-c:v",
        "libx264",
        "-crf",
        "16",
        "-preset",
        "fast",
        "-pix_fmt",
        "yuv420p",
        resolve(path, clip + "-scene.mp4"),
      ],
      { stdio: ["pipe", "inherit", "inherit"] },
    );
    const completion = once(record, "exit");
    try {
      const count = Math.ceil(fps * duration);
      for (let f = 0; f < count; f++) {
        const image = await frame(f / fps);
        if (!record.stdin.write(image)) await once(record.stdin, "drain");
        if (f % 48 === 0) console.log(clip, f, "/", count);
      }
      record.stdin.end();
      const [code] = await completion;
      if (code !== 0) throw Error("Video capture failed");
    } catch (error) {
      record.kill();
      throw error;
    }
  }
} finally {
  await browser.close();
}
