/** Exercise the generated service worker and storage limits without an external origin. */
import assert from "node:assert/strict";
import { test } from "node:test";
import { runInNewContext } from "node:vm";
import { isGagResource } from "./gag-cache.mjs";
import { gagWarmPlan } from "./gag-warm-plan.mjs";
import { renderGameWorker } from "./game-worker-template.mjs";

const base = "https://example.test/game/";
const baseJs = "assets/app-aabbccdd.js";
const gagJs = "assets/gag-optional-apex-fizzAct-aabbccdd.js";
const html = '<script src="' + baseJs + '"></script>';
const builder = {
  version: "gopher-test",
  coreFiles: ["./index.html", "./" + baseJs],
  optionalFiles: ["./launch-scenes/street-360.webp"],
  appEntry: baseJs,
  revision: null,
};
function setup(options = {}) {
  const listeners = {};
  const stores = new Map();
  const loads = [];
  let offline = false;
  let failOptionalWrite = false;
  const save = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const entries = stores.get(name);
    return {
      keys: async () => [...entries.keys()].map((URL) => new Request(URL)),
      match: async (request) =>
        entries.get(request instanceof URL ? request.href : request.url)?.clone(),
      delete: async (request) => entries.delete(request.url),
      add: async (request) => entries.set(request.url, await network(request)),
      put: async (request, response) => {
        if (failOptionalWrite && name.startsWith("optional-")) throw new Error("fake quota");
        entries.set(request.url, response);
      },
    };
  };
  const network = async (request) => {
    if (offline) throw new Error("offline");
    const file = new URL(request.url).pathname.replace("/game/", "");
    loads.push(file);
    if (file === "index.html")
      return new Response(html, { headers: { "content-type": "text/html" } });
    if (file === "creator-packs.html")
      return new Response("<title>Creator Packs</title>", {
        headers: { "content-type": "text/html" },
      });
    if (file.endsWith(".js")) {
      return new Response("export default 1", { headers: { "content-type": "text/javascript" } });
    }
    if (file === "gags/oversize.glb") return new Response(new Uint8Array(2 * 1024 * 1024 + 1));
    if (file === "gags/missing.glb") {
      return new Response("HTML fallback", { headers: { "content-type": "text/html" } });
    }
    return new Response("mesh");
  };
  runInNewContext(renderGameWorker({ ...builder, ...options }), {
    Request,
    Response,
    Headers,
    Blob,
    URL,
    AbortController,
    setTimeout,
    clearTimeout,
    self: {
      registration: { scope: base },
      location: new URL(base),
      clients: { claim: async () => {} },
      skipWaiting: async () => {},
      addEventListener: (name, listener) => {
        listeners[name] = listener;
      },
    },
    caches: {
      open: save,
      keys: async () => [...stores.keys()],
      delete: async (name) => stores.delete(name),
    },
    fetch: network,
  });
  return {
    loads,
    stores,
    offline() {
      offline = true;
    },
    failWrites() {
      failOptionalWrite = true;
    },
    async lifecycle(name, data) {
      let background;
      listeners[name]({
        data,
        waitUntil: (promise) => {
          background = promise;
        },
      });
      await background;
    },
    async get(path, init, navigation = false) {
      const request = new Request(new URL(path, base), init);
      if (navigation) Object.defineProperty(request, "mode", { value: "navigate" });
      let response, background;
      listeners.fetch({
        request,
        respondWith: (promise) => {
          response = promise;
        },
        waitUntil: (promise) => {
          background = promise;
        },
      });
      try {
        return await (response ?? network(request));
      } finally {
        await background;
      }
    },
  };
}

test("only paired directory/hashed scripts qualify as lazy gag assets", () => {
  assert.equal(isGagResource(gagJs), true);
  assert.equal(isGagResource("gags/sound/prop.ogg"), true);
  for (const filename of [
    baseJs,
    "gags-backup/test.glb",
    "assets/gag-optional-fizz.css",
    "sub/gags/sound.ogg",
  ]) {
    assert.equal(isGagResource(filename), false, filename);
  }
});

test("install/warming and offline core do not request gags; only a played gag is available offline", async () => {
  const sw = setup();
  await sw.lifecycle("install");
  assert.deepEqual(sw.loads, ["index.html", baseJs, "launch-scenes/street-360.webp"]);
  assert.equal(
    [...sw.stores.keys()].some((name) => name.startsWith("optional-")),
    false,
  );
  assert.equal(await (await sw.get(gagJs)).text(), "export default 1");
  sw.offline();
  assert.equal(await (await sw.get(gagJs)).text(), "export default 1");
  assert.equal(await (await sw.get(baseJs)).text(), "export default 1");
  await assert.rejects(sw.get("gags/never-played.glb"), /offline/);
});

test("optional cache stays bounded and ignores errors, variant requests and oversized unknown-length streams", async () => {
  const sw = setup();
  for (let index = 0; index < 10; index++) await sw.get("gags/" + index + ".glb");
  const stored = sw.stores.get("optional-gopher-gags-" + builder.version);
  assert.equal(stored.size, 8);
  assert.equal(stored.has(base + "gags/0.glb"), false);
  assert.equal(stored.has(base + "gags/9.glb"), true);
  await sw.get("gags/9.glb?cache-buster=1");
  await sw.get("gags/9.glb", { headers: { Range: "bytes=0-10" } });
  assert.equal(
    await (await sw.get("gags/oversize.glb")).arrayBuffer().then((b) => b.byteLength),
    2 * 1024 * 1024 + 1,
  );
  assert.equal(await (await sw.get("gags/missing.glb")).text(), "HTML fallback");
  assert.equal(stored.size, 8);
  assert.equal(stored.has(base + "gags/oversize.glb"), false);
  assert.equal(stored.has(base + "gags/missing.glb"), false);
  sw.failWrites();
  assert.equal(await (await sw.get("gags/possibly-quota.glb")).text(), "mesh");
  assert.equal(stored.has(base + "gags/possibly-quota.glb"), false);
});

test("warms two lobby, two flight and two tunnel chunks once the base install is complete", async () => {
  const available = [
    "assets/gag-optional-lobby-stampede-aabbccdd.js",
    "assets/gag-optional-lobby-aabbccdd.js",
    "assets/gag-optional-apex-fizz-aabbccdd.js",
    "assets/gag-optional-flight-bird-aabbccdd.js",
    "assets/gag-optional-flight-sandwich-aabbccdd.js",
    "assets/gag-optional-landing-ufo-aabbccdd.js",
    "assets/gag-optional-dig-work-crew-aabbccdd.js",
    "assets/gag-optional-dig-wrong-turn-aabbccdd.js",
    "gags/never-prewarm-a-big-model.glb",
  ];
  const warmGags = gagWarmPlan(available);
  assert.equal(warmGags.starter.length, 6);
  assert.equal(warmGags.starter.filter((name) => name.includes("-dig-")).length, 2);
  assert.equal(warmGags.starter.filter((name) => name.includes("lobby")).length, 2);
  assert.equal(warmGags.extras.length, 0);
  const sw = setup({ warmGags });
  await sw.lifecycle("install");
  const baseDownloads = ["index.html", baseJs, "launch-scenes/street-360.webp"];
  assert.deepEqual(sw.loads, baseDownloads);
  await sw.lifecycle("message", { type: "GOPHER_WARM_STARTER_GAGS", extras: false });
  assert.deepEqual(sw.loads, [...baseDownloads, ...warmGags.starter]);
  await sw.lifecycle("message", { type: "GOPHER_WARM_STARTER_GAGS", extras: true });
  assert.deepEqual(sw.loads, [...baseDownloads, ...warmGags.starter, ...warmGags.extras]);
  sw.offline();
  for (const path of warmGags.starter)
    assert.equal(await (await sw.get(path)).text(), "export default 1");
  await assert.rejects(sw.get("gags/never-prewarm-a-big-model.glb"), /offline/);
});

assert.equal(isGagResource("gag-models/dinosaurs/pteranodon.glb"), true);
assert.equal(isGagResource("gag-models/dinosaurs/SOURCES.md"), false);

test("installed navigation uses the pack importer, not the room shell", async () => {
  const worker = setup({ coreFiles: [...builder.coreFiles, "./creator-packs.html"] });
  await worker.lifecycle("install");
  worker.offline();
  const pack = await worker.get(
    "creator-packs.html#pack=https%3A%2F%2Fexample.test%2Ftrail.gopherpack",
    undefined,
    true,
  );
  assert.match(await pack.text(), /Creator Packs/);
  const room = await worker.get("room-code", undefined, true);
  assert.equal(await room.text(), html);
});

test("an update never substitutes the old RTChat bytes for the new fingerprint", async () => {
  const old = "assets/rtchat-1111111111111111.js";
  const current = "assets/rtchat-2222222222222222.js";
  const unversioned = "vendor/rtchat.esm.min.js";
  const worker = setup({ coreFiles: [...builder.coreFiles, "./" + current] });
  worker.stores.set(
    "gopher-previous-build",
    new Map(
      [old, unversioned].map((file) => [new URL(file, base).href, new Response("old RTChat")]),
    ),
  );
  await worker.lifecycle("install");
  await worker.lifecycle("activate");
  worker.offline();
  assert.equal(await (await worker.get(current)).text(), "export default 1");
  assert.equal(await (await worker.get(old)).text(), "old RTChat");
  await assert.rejects(worker.get(unversioned), /offline/);
});
