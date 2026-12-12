/** Static build configuration for GitHub Pages project subpath. */
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { hostname } from "node:os";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import { packPreviewBundle } from "./packPreviewBundle";
import { replayRig } from "./replayRig";

// Vite refuses requests addressed to an unknown hostname. Let this machine be reached by its own
// name from elsewhere on the network (IP addresses and localhost are always accepted).
const allowedHosts = [hostname()];

// Phones only expose motion sensors (and Web Crypto) on HTTPS pages. `pnpm cert` writes a local
// certificate; when it exists, the dev and preview servers use it (GOPHER_HTTP=1 opts out).
const certificate = (name: string): string =>
  fileURLToPath(new URL(`../../.certs/${name}`, import.meta.url));
const https =
  process.env.GOPHER_HTTP !== "1" && existsSync(certificate("key.pem"))
    ? { key: readFileSync(certificate("key.pem")), cert: readFileSync(certificate("cert.pem")) }
    : undefined;

/** Read the bundled commit, not the date the browser opened or cached the game. */
function buildVersion(): { revision: string | null; updatedAt: string } {
  try {
    const [revision, updatedAt] = execFileSync("git", ["show", "-s", "--format=%H%n%cI", "HEAD"], {
      cwd: fileURLToPath(new URL(".", import.meta.url)),
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
    })
      .trim()
      .split("\n");
    if (
      revision &&
      updatedAt &&
      /^[0-9a-f]{40,64}$/.test(revision) &&
      Number.isFinite(Date.parse(updatedAt))
    ) {
      return { revision, updatedAt };
    }
  } catch {
    // Source archives can still be built without a Git checkout.
  }
  return { revision: null, updatedAt: new Date().toISOString() };
}

const build = buildVersion();
const rtchat = readFileSync(new URL("./public/vendor/rtchat.esm.min.js", import.meta.url));
const rtchatAsset =
  "assets/rtchat-" + createHash("sha256").update(rtchat).digest("hex").slice(0, 16) + ".js";

const legacyGagGroups = [
  ["apex-burrow", /^apex\/burrow(?:Act|Prop|Brand)\.ts$/],
  ["apex-fizz", /^apex\/(?:fizzAct|fizzCan)\.ts$/],
  ["rescue-sandwich", /^rescue\/(?:stageSandwich|sandwichModel)\.ts$/],
  ["rescue-rind", /^rescue\/(?:stageRind|rindModel)\.ts$/],
  ["dig-work-crew", /^dig\/tunnelWorkCrew\.ts$/],
  ["dig-wrong-turn", /^dig\/tunnelWrongTurn\.ts$/],
  ["dig-minecart", /^dig\/tunnelMinecart\.ts$/],
  ["dig-mint", /^dig\/(?:mintCameo|mintTin)\.ts$/],
  ["lobby", /^(?:lobby\/(?:lobbyProps|rainHat|fights\/[^/]+)|sneakers\/moonLoamShoe)\.ts$/],
] as const;
const isGagChunk = (name: string): boolean => name.startsWith("assets/gag-optional-");

/** New effects keep their exclusive helpers under optional/<gag-id>/ in one chunk. */
function optionalGagChunk(moduleId: string): string | undefined {
  const path = moduleId.replaceAll("\\", "/");
  if (path.endsWith("/three/examples/jsm/objects/Reflector.js")) {
    return "gag-optional-lobby-cloudburst";
  }
  const id = path.split("/sponsors/").at(1);
  if (!id) return;
  const legacy = legacyGagGroups.find(([, includes]) => includes.test(id))?.[0];
  const name = legacy ?? /^optional\/([^./]+)(?:\/|\.ts$)/.exec(id)?.[1];
  return name ? "gag-optional-" + name : undefined;
}

// Rollup 4 otherwise absorbs dependencies into each named chunk; Rollup 5 defaults to this.
const rollup4ChunkIsolation = { onlyExplicitManualChunks: true };

export default defineConfig({
  plugins: [
    {
      name: "gopher-versioned-rtchat",
      apply: "build",
      generateBundle() {
        this.emitFile({ type: "asset", fileName: rtchatAsset, source: rtchat });
      },
    },
    replayRig(),
    packPreviewBundle(),
    {
      name: "gopher-optional-budget",
      generateBundle(_options, chunks) {
        for (const entry of Object.values(chunks)) {
          if (entry.type !== "chunk") continue;
          if (!entry.isEntry && isGagChunk(entry.fileName)) {
            if (Buffer.byteLength(entry.code) > 96 * 1024) {
              this.error("Optional gag code exceeds 96 KiB: " + entry.fileName);
            }
          } else if (entry.imports.some(isGagChunk)) {
            this.error("Startup or base scene imports a gag eagerly: " + entry.fileName);
          }
        }
      },
    },
    {
      name: "gopher-build-stamp",
      transformIndexHtml(html) {
        return html
          .replaceAll("__GOPHER_UPDATED_AT__", build.updatedAt)
          .replaceAll("__GOPHER_BUILD_REVISION__", build.revision ?? "");
      },
    },
  ],
  base: process.env.GITHUB_PAGES === "true" ? "/gopher-slingshot/" : "/",
  define: {
    __GOPHER_BUILD__: JSON.stringify(build),
    __GOPHER_RTCHAT_ASSET__: JSON.stringify(rtchatAsset),
  },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      output: {
        ...rollup4ChunkIsolation,
        manualChunks: optionalGagChunk,
        chunkFileNames: ({ name }) => "assets/" + name + "-[hash].js",
      },
      input: {
        app: fileURLToPath(new URL("./index.html", import.meta.url)),
        creators: fileURLToPath(new URL("./creator-packs.html", import.meta.url)),
        // The game includes the short gags, not the standalone studio review page.
        ...(process.env.CAMEO_REVIEW === "1" && {
          commercialReview: fileURLToPath(
            new URL("./street-view-lab/sponsor-cameos.html", import.meta.url),
          ),
        }),
        // Every shipped worker lets this prefix load directly from the network.
        guide: fileURLToPath(new URL("./street-view-lab/guide.html", import.meta.url)),
        bootDiagnostics: fileURLToPath(
          new URL("./street-view-lab/boot-diagnostics.html", import.meta.url),
        ),
      },
    },
  },
  server: {
    allowedHosts,
    ...(https && { https }),
    ...(process.env.CAMEO_CAPTURE && { hmr: false }),
  },
  preview: { allowedHosts, ...(https && { https }) },
});
