/** Verify deferred gag caching in actual Chromium with a local server only. */
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { pathToFileURL } from "node:url";
import { renderGameWorker } from "./game-worker-template.mjs";
const modulePath = process.env.PLAYWRIGHT_MODULE;
const { chromium } = await import(modulePath ? pathToFileURL(modulePath).href : "playwright");
const base = "/game/";
const entry = "assets/entry-abcdef01.js";
const gag = "assets/gag-optional-fizz-abcdef02.js";
const starter = ["lobby-stampede", "lobby-cloudburst", "flight-wash", "flight-bird"].map(
  (id) => "assets/gag-optional-" + id + "-abcdef02.js",
);
const extras = ["assets/gag-optional-flight-coffee-abcdef02.js"];
const baseArt = "wardrobe-posters/classic.webp";
const shell = '<main>Ready</main><script type=module src="/game/' + entry + '"></script>';
const worker = renderGameWorker({
  version: "gopher-real-browser-test",
  coreFiles: ["./index.html", "./" + entry],
  optionalFiles: ["./" + baseArt],
  appEntry: entry,
  revision: null,
  warmGags: { starter, extras },
});
const loads = [];
const server = createServer((req, res) => {
  const url = req.url.slice(base.length);
  loads.push(url);
  if (url === "sw.js") {
    res.setHeader("content-type", "application/javascript");
    res.end(worker);
  } else if (url === entry) {
    res.setHeader("content-type", "application/javascript");
    res.end('navigator.serviceWorker.register("./sw.js");');
  } else if ([gag, ...starter, ...extras].includes(url)) {
    res.setHeader("content-type", "application/javascript");
    res.end('export const effect = "fizz";');
  } else if (url === baseArt) {
    res.setHeader("content-type", "image/webp");
    res.end("base-art");
  } else if (url.startsWith("gags/")) {
    res.setHeader("content-type", "text/plain");
    res.end("gag-art");
  } else {
    res.setHeader("content-type", "text/html");
    res.end(shell);
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const browser = await chromium.launch(
  process.env.CHROME_BIN
    ? {
        executablePath: process.env.CHROME_BIN,
        args: ["--no-sandbox", "--disable-dev-shm-usage"],
      }
    : {},
);
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  const url = "http://127.0.0.1:" + server.address().port + base;
  await page.goto(url);
  await page.waitForFunction(() => !!navigator.serviceWorker.controller);
  assert.ok(!loads.includes(gag));
  assert.ok(starter.every((file) => !loads.includes(file)));
  assert.ok(!loads.some((path) => path.startsWith("gags/")));
  assert.ok(loads.includes(baseArt));
  assert.equal(
    await page.evaluate(async (gag) => (await import(location.href + gag)).effect, gag),
    "fizz",
  );
  await page.evaluate(() =>
    navigator.serviceWorker.controller.postMessage({
      type: "GOPHER_WARM_STARTER_GAGS",
      extras: false,
    }),
  );
  let starterReady = false;
  for (let attempt = 0; attempt < 100 && !starterReady; attempt++) {
    starterReady = await page.evaluate(async (paths) => {
      const storage = await caches.open("optional-gopher-gags-gopher-real-browser-test");
      return (await Promise.all(paths.map((path) => storage.match(path)))).every(Boolean);
    }, starter);
    if (!starterReady) await new Promise((resolve) => setTimeout(resolve, 40));
  }
  assert.ok(starterReady, "All four starter effects should be cached");
  assert.ok(
    starter.every((file) => loads.indexOf(file) > loads.indexOf(baseArt)),
    JSON.stringify(loads),
  );
  assert.ok(extras.every((file) => !loads.includes(file)));
  await context.setOffline(true);
  assert.equal(
    await page.evaluate(async (path) => (await import(location.href + path)).effect, starter[0]),
    "fizz",
  );
  await context.setOffline(false);
  for (let i = 0; i < 10; i++) {
    const relative = "gags/" + i + ".webp";
    assert.equal(
      await page.evaluate(async (path) => (await fetch(path)).text(), relative),
      "gag-art",
    );
    await page.waitForFunction(
      async (path) =>
        !!(await (await caches.open("optional-gopher-gags-gopher-real-browser-test")).match(path)),
      relative,
    );
  }
  const keys = () =>
    page.evaluate(async () =>
      (await (await caches.open("optional-gopher-gags-gopher-real-browser-test")).keys()).map(
        (key) => key.url,
      ),
    );
  assert.equal((await keys()).length, 8);
  assert.ok((await keys()).every((path) => !path.endsWith("/0.webp")));
  await context.setOffline(true);
  await page.reload();
  assert.equal(await page.locator("main").textContent(), "Ready");
  assert.equal(
    await page.evaluate(async (path) => (await fetch(path)).text(), baseArt),
    "base-art",
  );
  assert.equal(
    await page.evaluate(async (path) => (await fetch(path)).text(), "gags/9.webp"),
    "gag-art",
  );
  assert.equal(
    await page.evaluate(
      async (path) =>
        fetch(path).then(
          () => false,
          () => true,
        ),
      "gags/0.webp",
    ),
    true,
  );
  console.log(
    "Chromium: zero cold optional requests, four starters warmed only after base, FIFO bounded, offline base and retained effect pass.",
  );
} finally {
  await browser.close();
  await new Promise((resolve) => server.close(resolve));
}
