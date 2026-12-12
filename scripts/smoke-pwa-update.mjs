/** Exercise an A → B deploy under real browser service workers, not mocked registrations. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { renderGameWorker } from "./game-worker-template.mjs";

const modulePath = process.env.PLAYWRIGHT_MODULE;
const engines = await import(modulePath ? pathToFileURL(modulePath).href : "playwright");
const selected = (process.env.PWA_ENGINES ?? "chromium").split(",");
const cases = new Set(
  (
    process.env.PWA_CASES ??
    "launch,round,optional,cache-fault,cache-stall,repair,offline-preference"
  ).split(","),
);
const web = fileURLToPath(new URL("../apps/web/", import.meta.url));

const scratch = await mkdtemp(join(tmpdir(), "gopher-pwa-update-"));
const pending = new Set();
const variants = { A: "a".repeat(40), B: "b".repeat(40) };
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let edition = "A";
let stallOptional = false;
let denyOrdinaryLaunch = false;
let times = { worker: 0, version: 0 };
let coreB = 0;

const app = join(scratch, "app.ts");
const config = join(scratch, "vite.config.mjs");
await writeFile(
  app,
  `import { registerGameWorker } from ${JSON.stringify(join(web, "src", "gameWorker.ts"))};
    import { afterUpdatePreferenceWrite, changeOfflinePlay } from ${JSON.stringify(join(web, "src", "offlinePlay.ts"))};
    window.setOfflinePlay = (value) => {
      changeOfflinePlay(value);
      return new Promise((resolve) => afterUpdatePreferenceWrite(resolve));
    };
    const root = document.getElementById("root");
    const phase = document.createElement("section");
    root.append(phase);
    phase.dataset.gamePhase = sessionStorage.getItem("pwa-phase") || "lobby";
    window.setPhase = (value) => {
      sessionStorage.setItem("pwa-phase", value);
      phase.dataset.gamePhase = value;
    };
    registerGameWorker("/");
  `,
);
for (const [label, revision] of Object.entries(variants)) {
  const dir = join(scratch, label);
  const chunk = `assets/fixture-${revision.slice(0, 8)}.js`;
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><meta name="gopher-build-revision" content="${revision}"></head><body><main id="root"><output id="edition">${label}</output></main><script type="module" crossorigin src="/${chunk}"></script></body></html>`;
  await writeFile(
    config,
    `export default ${JSON.stringify({
      configFile: false,
      publicDir: false,
      define: { __GOPHER_BUILD__: JSON.stringify({ revision, updatedAt: "2026-12-07" }) },
      build: {
        outDir: dir,
        emptyOutDir: true,
        rollupOptions: { input: app, output: { entryFileNames: chunk } },
      },
    })}`,
  );
  execFileSync(join(web, "node_modules", ".bin", "vite"), ["build", "--config", config], {
    cwd: web,
    stdio: "ignore",
  });
  await mkdir(join(dir, "street-view-lab"), { recursive: true });
  await writeFile(join(dir, "index.html"), html);
  await writeFile(join(dir, "street-view-lab", "play-online.html"), html);
  await writeFile(join(dir, "street-view-lab", "current-build.json"), JSON.stringify({ revision }));
  const source = renderGameWorker({
    version: "gopher-fixture-" + label,
    coreFiles: ["./index.html", "./" + chunk],
    optionalFiles: ["./bonus.webp"],
    appEntry: "/" + chunk,
    revision,
  });
  const faultProbe = `
const openCache = caches.open.bind(caches);
let cacheFault = false;
self.addEventListener("message", ({ data, ports }) => {
  if (data === "QA_FAIL_CACHE_READS" || data === "QA_STALL_CACHE_READS") {
    cacheFault = data;
    ports[0].postMessage(true);
  }
});
caches.open = (...args) => {
  if (cacheFault === "QA_FAIL_CACHE_READS") return Promise.reject(new DOMException("Test storage fault", "InvalidStateError"));
  if (cacheFault === "QA_STALL_CACHE_READS") return new Promise(() => {});
  return openCache(...args);
};
`;
  await writeFile(join(dir, "sw.js"), faultProbe + source);
}
const server = createServer(async (request, response) => {
  const { pathname } = new URL(request.url, "http://localhost");
  const current = pathname.includes("fixture-aaaaaaaa")
    ? "A"
    : pathname.includes("fixture-bbbbbbbb")
      ? "B"
      : edition;
  const filename = pathname === "/" ? "/index.html" : pathname;
  if (
    denyOrdinaryLaunch &&
    edition === "A" &&
    (pathname === "/" || pathname.endsWith("fixture-aaaaaaaa.js"))
  ) {
    response.writeHead(503).end("simulated broken installed launch");
    return;
  }
  if (filename === "/street-view-lab/repair-test.html") {
    response.writeHead(200, { "Content-Type": "text/html" }).end(`<p id="state">starting</p><script>
      navigator.serviceWorker.register("/sw.js", {updateViaCache:"none"}).then(async registration => {
        await registration.update().catch(() => {});
        document.getElementById("state").textContent="requested";
      });
    </script>`);
    return;
  }
  const type = filename.endsWith(".js")
    ? "text/javascript"
    : filename.endsWith(".css")
      ? "text/css"
      : filename.endsWith(".json")
        ? "application/json"
        : "text/html";
  if (filename === "/bonus.webp") {
    if (current === "B" && stallOptional) {
      const timer = setTimeout(() => response.writeHead(200).end("optional asset"), 18_000);
      pending.add(timer);
      response.on("close", () => {
        clearTimeout(timer);
        pending.delete(timer);
      });
    } else response.writeHead(200).end("optional asset");
    return;
  }
  if (filename === "/sw.js" && edition === "B") times.worker++;
  if (filename.includes("fixture-bbbbbbbb") && edition === "B") coreB++;
  if (filename === "/street-view-lab/current-build.json" && edition === "B") times.version++;
  try {
    const body = await readFile(join(scratch, current, filename));
    response.writeHead(200, { "Content-Type": type, "Cache-Control": "no-store" }).end(body);
  } catch {
    response.writeHead(404).end();
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const url = `http://127.0.0.1:${server.address().port}/`;
const label = (page) => page.locator("#edition").textContent();
let failures = 0;
try {
  for (const name of selected) {
    const browser = await engines[name].launch(
      name === "chromium" && process.env.CHROME_BIN
        ? { executablePath: process.env.CHROME_BIN, args: ["--no-sandbox"] }
        : {},
    );
    try {
      for (const test of cases) {
        edition = "A";
        stallOptional = false;
        denyOrdinaryLaunch = false;
        times = { worker: 0, version: 0 };
        coreB = 0;
        const context = await browser.newContext();
        const page = await context.newPage();
        try {
          await page.goto(url);
          await page.waitForFunction(() => navigator.serviceWorker.controller !== null, undefined, {
            timeout: 20_000,
          });
          assert.equal(await label(page), "A");
          if (test === "cache-fault" || test === "cache-stall" || test === "repair") {
            await page.evaluate(async (stall) => {
              const { port1, port2 } = new MessageChannel();
              const acknowledged = new Promise((resolve) => {
                port1.onmessage = resolve;
              });
              navigator.serviceWorker.controller.postMessage(
                stall ? "QA_STALL_CACHE_READS" : "QA_FAIL_CACHE_READS",
                [port2],
              );
              await acknowledged;
              port1.close();
            }, test === "cache-stall");
            if (test === "repair") {
              await page.evaluate(() => localStorage.setItem("qa-saved-game", "preserved"));
              denyOrdinaryLaunch = true;
              const broken = await page.goto(url, { timeout: 12_000 });
              assert.equal(broken.status(), 503);
              assert.equal(await page.locator("#edition").count(), 0);
              edition = "B";
              await page.goto(url + "street-view-lab/repair-test.html");
              await page.locator("#state").getByText("requested").waitFor();
              await page.waitForFunction(
                async () => {
                  const worker = navigator.serviceWorker.controller;
                  if (!worker) return false;
                  const { port1, port2 } = new MessageChannel();
                  const revision = new Promise((resolve) => {
                    port1.onmessage = (e) => resolve(e.data);
                    setTimeout(() => resolve(""), 300);
                  });
                  worker.postMessage("GOPHER_BUILD_REVISION", [port2]);
                  return (await revision) === "b".repeat(40);
                },
                undefined,
                { timeout: 12000 },
              );
              await page.goto(url, { timeout: 12_000 });
              assert.equal(await label(page), "B");
              assert.equal(
                await page.evaluate(() => localStorage.getItem("qa-saved-game")),
                "preserved",
              );
              console.log(
                "PASS: same installed worker profile recovered to B with saved data intact",
              );
              continue;
            }
            await page.goto(url, { timeout: 12_000 });
            assert.equal(await label(page), "A", "the installed app relaunches over the network");
            console.log(`PASS ${name}: ${test}`);
            continue;
          }
          if (test === "offline-preference") {
            await page.evaluate(() =>
              window.setOfflinePlay({ offline: true, allowUpdates: false }),
            );
            edition = "B";
            await page.evaluate(() => {
              for (const event of ["focus", "pageshow", "online"])
                window.dispatchEvent(new Event(event));
            });
            await delay(500);
            assert.deepEqual(times, { worker: 0, version: 0 }, "no explicit update traffic");
            // Even a browser-initiated update of sw.js must not precache the new game.
            await page.evaluate(async () => {
              const worker = await navigator.serviceWorker.getRegistration();
              await worker.update().catch(() => {});
            });
            await delay(500);
            assert.ok(times.worker > 0);
            assert.equal(coreB, 0, "the updated worker must reject before downloading the app");
            assert.equal(await label(page), "A");
            await page.evaluate(() => window.setOfflinePlay({ allowUpdates: true }));
            await page.waitForFunction(
              () => document.querySelector("#edition")?.textContent === "B",
              undefined,
              { timeout: 12000 },
            );
            assert.ok(times.version > 0);
            assert.ok(coreB > 0);
            assert.deepEqual(
              await page.evaluate(() => JSON.parse(localStorage.getItem("gopher.offline-play.v1"))),
              { offline: true, allowUpdates: true },
            );
            console.log(`PASS ${name}: updates are paused in solo mode and resume when allowed`);
            continue;
          }
          if (test === "round") {
            await page.evaluate(() => {
              window.__controllerChanged = false;
              navigator.serviceWorker.addEventListener("controllerchange", () => {
                window.__controllerChanged = true;
              });
              window.setPhase("aim");
            });
          }
          // Give any startup de-duplication window a chance to expire.
          if (test !== "launch") await delay(1_600);
          edition = "B";
          stallOptional = test === "optional";
          if (test === "launch") await page.goto(url);
          else await page.evaluate(() => window.dispatchEvent(new Event("focus")));
          if (test === "round") {
            for (const phase of ["aim", "reveal", "complete"]) {
              await page.evaluate((value) => {
                window.setPhase(value);
                document.dispatchEvent(new Event("visibilitychange"));
                for (const event of ["focus", "pageshow", "online"])
                  window.dispatchEvent(new Event(event));
              }, phase);
              await delay(250);
              assert.deepEqual(times, { worker: 0, version: 0 }, "no update traffic in " + phase);
              assert.equal(await label(page), "A", "must not reload during the game");
            }
            await page.evaluate(() => window.setPhase("lobby"));
          }
          await page.waitForFunction(
            () => document.querySelector("#edition")?.textContent === "B",
            undefined,
            { timeout: test === "optional" ? 8_000 : 12_000 },
          );
          assert.ok(times.worker > 0, "the browser requested the updated worker");
          assert.ok(times.version > 0, "published build checked outside gameplay");
          console.log(`PASS ${name}: ${test}`);
        } catch (error) {
          failures++;
          console.error(
            `FAIL ${name}: ${test}: ${error.message}; B worker fetches=${times.worker}`,
          );
        } finally {
          await context.close();
        }
      }
    } finally {
      await browser.close();
    }
  }
} finally {
  for (const timer of pending) clearTimeout(timer);
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await rm(scratch, { force: true, recursive: true });
}
if (failures) process.exitCode = 1;
