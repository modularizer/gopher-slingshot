/** Static build configuration for GitHub Pages project subpath. */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { hostname } from "node:os";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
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

export default defineConfig({
  plugins: [
    replayRig(),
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
  define: { __GOPHER_BUILD__: JSON.stringify(build) },
  build: {
    outDir: "dist",
    emptyOutDir: true,
    rollupOptions: {
      input: {
        app: fileURLToPath(new URL("./index.html", import.meta.url)),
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
