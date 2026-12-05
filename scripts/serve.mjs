// Usage: pnpm serve [port]   (also: pnpm bserve [port])
// Serves the built game over HTTPS and prints two QR codes: one downloads the local certificate
// authority to a phone (once), the other opens the game.
import { spawn, spawnSync } from "node:child_process";
import { hostname } from "node:os";
import { ensureCertificate, trustInChrome } from "./trust-dev-cert.mjs";
import { certificateCoversHost, lanAddress, printPhoneSetup, startCaServer } from "./serve-qr.mjs";

const arg = process.argv[2];
const port = arg === undefined ? 4173 : Number(arg);
if (!Number.isInteger(port) || port < 1 || port > 65534) {
  console.error(`Invalid port: ${arg}`);
  process.exit(1);
}
const secure = process.env.GOPHER_HTTP !== "1";
const address = lanAddress();
if (secure) {
  ensureCertificate();
  if (!certificateCoversHost(address)) {
    // Reissue only the server certificate; the CA, and so every phone's trust, stays the same.
    console.log(`Certificate does not cover ${address} yet; reissuing it.`);
    const reissue = spawnSync("node", ["scripts/make-dev-cert.mjs"], { stdio: "ignore" });
    if (reissue.status !== 0) console.warn("Could not reissue the certificate.");
  }
  if (process.env.GOPHER_NO_TRUST !== "1") trustInChrome();
}

const scheme = secure ? "https" : "http";
const caPort = port + 1;
const caServer = secure ? startCaServer(caPort) : undefined;
printPhoneSetup({
  siteUrl: `${scheme}://${hostname()}:${port}/`,
  ipUrl: `${scheme}://${address}:${port}/`,
  caUrl: secure ? `http://${address}:${caPort}/ca.crt` : undefined,
});

const preview = spawn(
  "pnpm",
  ["--filter", "@gopher/web", "preview", "--port", String(port), "--strictPort"],
  { stdio: "inherit" },
);
const stop = () => {
  caServer?.close();
  preview.kill("SIGTERM");
};
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
preview.on("exit", (code) => {
  caServer?.close();
  process.exit(code ?? 0);
});
