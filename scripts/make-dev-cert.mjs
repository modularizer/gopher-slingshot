/**
 * Create a local HTTPS certificate so phones on the LAN get motion sensors and Web Crypto.
 *
 * A local CA (.certs/ca.pem) is created once and signs the server certificate (.certs/cert.pem).
 * Trust ca.pem on each device once and the browser warning disappears; re-running this script
 * (e.g. when your LAN IP changes) reuses the CA, so devices never need to be set up again.
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { hostname, networkInterfaces } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const directory = join(dirname(dirname(fileURLToPath(import.meta.url))), ".certs");
mkdirSync(directory, { recursive: true });
const file = (name) => join(directory, name);

const openssl = (...args) => {
  const result = spawnSync("openssl", args, { stdio: "inherit" });
  if (result.status !== 0) process.exit(result.status ?? 1);
};

const addresses = Object.values(networkInterfaces())
  .flat()
  .filter((entry) => entry?.family === "IPv4")
  .map((entry) => entry.address);
const names = [...new Set([hostname(), "localhost"])];
const alt = [
  ...names.map((name) => `DNS:${name}`),
  ...[...new Set(["127.0.0.1", ...addresses])].map((address) => `IP:${address}`),
].join(",");

if (!existsSync(file("ca.pem")) || !existsSync(file("ca-key.pem"))) {
  openssl(
    "req",
    "-x509",
    "-newkey",
    "rsa:2048",
    "-nodes",
    "-days",
    "3650",
    "-keyout",
    file("ca-key.pem"),
    "-out",
    file("ca.pem"),
    "-subj",
    "/CN=Gopher Slingshot local dev CA",
    "-addext",
    "basicConstraints=critical,CA:TRUE",
    "-addext",
    "keyUsage=critical,keyCertSign,cRLSign",
  );
  console.log("Created a new local CA.");
}

writeFileSync(
  file("leaf.ext"),
  [
    "basicConstraints=CA:FALSE",
    "keyUsage=critical,digitalSignature,keyEncipherment",
    "extendedKeyUsage=serverAuth",
    `subjectAltName=${alt}`,
    "",
  ].join("\n"),
);
openssl(
  "req",
  "-newkey",
  "rsa:2048",
  "-nodes",
  "-keyout",
  file("key.pem"),
  "-out",
  file("leaf.csr"),
  "-subj",
  `/CN=${hostname()}`,
);
openssl(
  "x509",
  "-req",
  "-in",
  file("leaf.csr"),
  "-CA",
  file("ca.pem"),
  "-CAkey",
  file("ca-key.pem"),
  "-CAcreateserial",
  "-days",
  "397",
  "-extfile",
  file("leaf.ext"),
  "-out",
  file("cert.pem"),
);
rmSync(file("leaf.csr"), { force: true });
rmSync(file("leaf.ext"), { force: true });

console.log(`
Certificate written to ${directory}
Valid for: ${alt}

Trust ${file("ca.pem")} once on each device (restart dev server after running this):
  Android:  Settings > Security > Encryption & credentials > Install a certificate > CA certificate
  iOS:      AirDrop/open ca.pem, install the profile, then Settings > General > About >
            Certificate Trust Settings > enable "Gopher Slingshot local dev CA"
  Desktop Chrome/Linux: chrome://settings/certificates > Authorities > Import
`);
