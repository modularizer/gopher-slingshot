/** Phone setup for `pnpm serve`: a download server for the local CA and terminal QR codes. */
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { createServer } from "node:http";
import { hostname, networkInterfaces } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import qrcode from "../apps/web/src/vendor/qrcode-generator.min.mjs";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const caPath = join(root, ".certs", "ca.pem");
const certPath = join(root, ".certs", "cert.pem");

/** This machine's address on the local network, preferring private ranges over container bridges. */
export function lanAddress() {
  const found = Object.values(networkInterfaces())
    .flat()
    .filter((entry) => entry?.family === "IPv4" && !entry.internal)
    .map((entry) => entry.address);
  const home = found.find((ip) => ip.startsWith("192.168.") || ip.startsWith("10."));
  return home ?? found[0] ?? "127.0.0.1";
}

/** Whether the server certificate already names this host and address; the CA is never replaced. */
export function certificateCoversHost(address) {
  const result = spawnSync(
    "openssl",
    ["x509", "-in", certPath, "-noout", "-ext", "subjectAltName"],
    {
      encoding: "utf8",
    },
  );
  const names = result.stdout ?? "";
  return names.includes(`IP Address:${address}`) && names.includes(`DNS:${hostname()}`);
}

/** Serve only the CA certificate over plain HTTP, since a phone cannot trust HTTPS before it has it. */
export function startCaServer(port) {
  const server = createServer((request, response) => {
    if (request.url?.split("?")[0] === "/ca.crt") {
      response.writeHead(200, {
        "Content-Type": "application/x-x509-ca-cert",
        "Content-Disposition": 'attachment; filename="gopher-slingshot-local-ca.crt"',
        "Cache-Control": "no-store",
      });
      response.end(readFileSync(caPath));
      return;
    }
    response.writeHead(404, { "Content-Type": "text/plain" });
    response.end("Only /ca.crt is served here.");
  });
  server.listen(port, "0.0.0.0");
  return server;
}

/** Render a QR as black-on-white half-blocks, which scan on both dark and light terminals. */
export function renderQr(text) {
  const qr = qrcode(0, "M");
  qr.addData(text);
  qr.make();
  const size = qr.getModuleCount();
  const quiet = 2;
  const dark = (row, column) =>
    row >= 0 && column >= 0 && row < size && column < size && qr.isDark(row, column);
  const lines = [];
  for (let row = -quiet; row < size + quiet; row += 2) {
    let line = "";
    for (let column = -quiet; column < size + quiet; column++) {
      const top = dark(row, column);
      const bottom = dark(row + 1, column);
      line += top && bottom ? "█" : top ? "▀" : bottom ? "▄" : " ";
    }
    lines.push(`\u001b[30;47m${line}\u001b[0m`);
  }
  return lines.join("\n");
}

export function printPhoneSetup({ siteUrl, ipUrl, caUrl }) {
  const show = (title, url, note) =>
    console.log(`\n${title}\n${renderQr(url)}\n${url}${note ? `\n${note}` : ""}`);
  if (caUrl) {
    show(
      "1) Scan once per phone: downloads the certificate authority",
      caUrl,
      "   Android: Settings > Security > Encryption & credentials > Install a certificate > CA certificate\n" +
        "   iPhone:  Settings > Profile Downloaded > Install, then Settings > General > About >\n" +
        '            Certificate Trust Settings > enable "Gopher Slingshot local dev CA"',
    );
  }
  show(`${caUrl ? "2) " : ""}Scan to open the game`, siteUrl, `   or by address: ${ipUrl}`);
  console.log("");
}
