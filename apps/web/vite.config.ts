/** Static build configuration for GitHub Pages project subpath. */
import { existsSync, readFileSync } from "node:fs";
import { hostname } from "node:os";
import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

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

export default defineConfig({
  base: process.env.GITHUB_PAGES === "true" ? "/gopher-slingshot/" : "/",
  build: { outDir: "dist", emptyOutDir: true },
  server: { allowedHosts, ...(https && { https }) },
  preview: { allowedHosts, ...(https && { https }) },
});
