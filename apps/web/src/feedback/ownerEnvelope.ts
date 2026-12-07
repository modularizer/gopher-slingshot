/** Seal outbound feedback and playtest history for the public key pinned in this web build. */
import checkedInKey from "./collector-public.pem?raw";

export type EnvelopeKind = "report" | "history" | "enroll" | "probe";
export type OwnerKey = { cipher: CryptoKey; id: string };
const configuredPem = /-----BEGIN PUBLIC KEY-----([A-Za-z0-9+/=\s]+)-----END PUBLIC KEY-----/.exec(
  checkedInKey,
)?.[1];
function activeKey(): string | undefined {
  // Explicit test-only knobs allow isolated smoke runs even after the real PEM is published.
  if (import.meta.env.DEV) {
    if (import.meta.env.VITE_TEST_LEGACY_FEEDBACK === "1") return undefined;
    const override = import.meta.env.VITE_TEST_COLLECTOR_PUBLIC_KEY as string | undefined;
    if (override) return override;
  }
  return configuredPem
    ?.replace(/\s/g, "")
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replace(/=+$/, "");
}
const compiledPublicKey = activeKey();
export const pinnedOwnerConfigured = Boolean(compiledPublicKey);
const text = new TextEncoder();
let imported: Promise<OwnerKey | undefined> | undefined;

function toBase64Url(value: Uint8Array): string {
  let chars = "";
  for (let offset = 0; offset < value.length; offset += 8192) {
    chars += String.fromCharCode(...value.subarray(offset, offset + 8192));
  }
  return btoa(chars).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
}

function fromBase64Url(value: string): Uint8Array<ArrayBuffer> {
  return Uint8Array.from(atob(value.replaceAll("-", "+").replaceAll("_", "/")), (ch) =>
    ch.charCodeAt(0),
  );
}

export async function importOwnerKey(encoded: string | undefined): Promise<OwnerKey | undefined> {
  if (!encoded || !/^[A-Za-z0-9_-]{320,800}$/.test(encoded)) return;
  try {
    const spki = fromBase64Url(encoded);
    if (toBase64Url(spki) !== encoded) return;
    const cipher = await crypto.subtle.importKey(
      "spki",
      spki,
      {
        name: "RSA-OAEP",
        hash: "SHA-256",
      },
      false,
      ["encrypt"],
    );
    const algorithm = cipher.algorithm as RsaHashedKeyAlgorithm;
    if (![2048, 3072, 4096].includes(algorithm.modulusLength)) return;
    return {
      cipher,
      id: toBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", spki))),
    };
  } catch {
    // Old or insecure contexts fail closed; do not send unencrypted.
    return undefined;
  }
}

export async function ownerKey(): Promise<OwnerKey | undefined> {
  imported ??= importOwnerKey(compiledPublicKey);
  return imported;
}

function readReply(reply: unknown): { nonce: string; ciphertext: string } | undefined {
  const message = reply as { nonce?: unknown; ciphertext?: unknown } | undefined;
  if (
    typeof message?.nonce !== "string" ||
    typeof message.ciphertext !== "string" ||
    message.nonce.length !== 16 ||
    message.ciphertext.length > 2048
  )
    return;
  return { nonce: message.nonce, ciphertext: message.ciphertext };
}

export async function sealForOwner(
  kind: EnvelopeKind,
  transfer: string,
  payload: unknown,
  owner: OwnerKey,
) {
  const recipient = owner;
  try {
    const proof = crypto.randomUUID();
    const aesBytes = crypto.getRandomValues(new Uint8Array(32));
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const aes = await crypto.subtle.importKey("raw", aesBytes, "AES-GCM", false, [
      "encrypt",
      "decrypt",
    ]);
    const aad = text.encode(`gopher-collector:v1:${kind}:${recipient.id}:${transfer}`);
    const [wrapped, sealed] = await Promise.all([
      crypto.subtle.encrypt("RSA-OAEP", recipient.cipher, aesBytes),
      crypto.subtle.encrypt(
        { name: "AES-GCM", iv, additionalData: aad },
        aes,
        text.encode(JSON.stringify({ proof, payload })),
      ),
    ]);
    return {
      authenticate: async (reply: unknown): Promise<Record<string, unknown> | undefined> => {
        const message = readReply(reply);
        if (!message) return;
        try {
          const nonce = fromBase64Url(message.nonce);
          const encrypted = fromBase64Url(message.ciphertext);
          const additionalData = text.encode(
            `gopher-collector:v1:reply:${kind}:${recipient.id}:${transfer}`,
          );
          const plain = await crypto.subtle.decrypt(
            { name: "AES-GCM", iv: nonce, additionalData },
            aes,
            encrypted,
          );
          const response: unknown = JSON.parse(
            new TextDecoder("utf-8", { fatal: true }).decode(plain),
          );
          if (
            !response ||
            typeof response !== "object" ||
            Array.isArray(response) ||
            Reflect.get(response, "proof") !== proof
          )
            return;
          return response as Record<string, unknown>;
        } catch {
          return undefined;
        }
      },
      envelope: {
        version: 1,
        keyId: recipient.id,
        wrappedKey: toBase64Url(new Uint8Array(wrapped)),
        nonce: toBase64Url(iv),
        ciphertext: toBase64Url(new Uint8Array(sealed)),
      },
    };
  } catch {
    return undefined;
  }
}
