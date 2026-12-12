/** Sign the catalog's exact UTF-8 bytes using an operator-owned P-256 private key. */
import { createPrivateKey, createPublicKey, sign } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
try {
  if (process.argv.length !== 5)
    throw Error(
      "Usage: node scripts/sign-gopher-catalog.mjs <payload.json> <private-p256.pem> <new-catalog.json>",
    );
  const payload = await readFile(process.argv[2]);
  const value = JSON.parse(payload.toString("utf8"));
  if (
    value?.format !== 1 ||
    !Number.isSafeInteger(value.expires) ||
    value.expires <= Date.now() ||
    !Array.isArray(value.releases) ||
    value.releases.length > 32
  )
    throw Error("Expected a format-1 catalog with a future expiration and at most 32 releases.");
  const key = createPrivateKey(await readFile(process.argv[3]));
  const publicKey = createPublicKey(key).export({ format: "jwk" });
  if (publicKey.kty !== "EC" || publicKey.crv !== "P-256")
    throw Error("Expected an ECDSA P-256 key.");
  const signature = sign("SHA256", payload, { key, dsaEncoding: "ieee-p1363" });
  const envelope =
    JSON.stringify(
      { payload: payload.toString("base64url"), signature: signature.toString("base64url") },
      null,
      2,
    ) + "\n";
  if (Buffer.byteLength(envelope) > 24 * 1024)
    throw Error("Signed payload exceeds the catalog size cap.");
  await writeFile(process.argv[4], envelope, { flag: "wx" });
  console.log("VITE_PACK_CATALOG_PUBLIC_KEY=" + JSON.stringify(publicKey));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
