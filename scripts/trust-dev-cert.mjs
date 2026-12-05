/** Make this machine's Chrome trust the local dev CA (Linux NSS store). Safe to call repeatedly. */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const nickname = "Gopher Slingshot local dev CA";

export function ensureCertificate() {
  if (existsSync(join(root, ".certs", "cert.pem"))) return;
  console.log("No dev certificate yet; creating one.");
  const r = spawnSync("node", [join(root, "scripts", "make-dev-cert.mjs")], { stdio: "inherit" });
  if (r.status !== 0) process.exit(r.status ?? 1);
}

export function trustInChrome() {
  if (process.platform !== "linux") return;
  const ca = join(root, ".certs", "ca.pem");
  const db = join(homedir(), ".pki", "nssdb");
  const certutil = (...args) => spawnSync("certutil", args, { encoding: "utf8" });
  if (certutil("-V").error) {
    console.log("Installing certutil (libnss3-tools) so Chrome can trust the dev CA...");
    const install = spawnSync("sudo", ["apt-get", "install", "-y", "libnss3-tools"], {
      stdio: "inherit",
    });
    if (install.status !== 0 || certutil("-V").error) {
      console.warn(
        "Could not install certutil; import .certs/ca.pem in chrome://settings/certificates.",
      );
      return;
    }
  }
  if (!existsSync(join(db, "cert9.db"))) {
    mkdirSync(db, { recursive: true });
    certutil("-N", "-d", `sql:${db}`, "--empty-password");
  }
  if (certutil("-L", "-d", `sql:${db}`, "-n", nickname).status === 0) return;
  const added = certutil("-A", "-d", `sql:${db}`, "-n", nickname, "-t", "C,,", "-i", ca);
  console.log(
    added.status === 0
      ? "Trusted the dev CA in Chrome. Restart Chrome if it still warns."
      : `Could not trust the dev CA: ${added.stderr}`,
  );
}
