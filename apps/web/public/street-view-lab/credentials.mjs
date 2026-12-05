export const MIN_PASSPHRASE_LENGTH = 14;
const MAX_PASSPHRASE_BYTES = 1024;
const MAX_KEY_BYTES = 128;
const PREFIX = "sv1.";
const SALT_BYTES = 16;
const IV_BYTES = 12;
const TAG_BYTES = 16;
const ROOM_LIMIT = 40;
const MAX_PACKAGE_LENGTH =
  PREFIX.length +
  Math.ceil(((1 + ROOM_LIMIT + SALT_BYTES + IV_BYTES + MAX_KEY_BYTES + TAG_BYTES) * 4) / 3);
const ITERATIONS = 600_000;
const encoder = new TextEncoder();
const decoder = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true });
const purpose = encoder.encode("Gopher Slingshot · Street View unlock · sv1");
const badPackage = "Invalid encrypted unlock package.";
const badUnlock = "Could not unlock this package. Check the passphrase.";

export function normalizeRoomCode(code) {
  if (typeof code !== "string") throw new Error("Invalid room code.");
  const value = code.trim();
  if (value === "") return "";
  if (!/^[a-z0-9][a-z0-9-]{0,39}$/i.test(value)) throw new Error("Invalid room code.");
  const upper = value.toUpperCase();
  if (upper === "SOLO" || upper === "STUDIO") throw new Error("Invalid room code.");
  return upper;
}

function base64url(bytes) {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
}

function unpack(packageText) {
  if (typeof packageText !== "string" || packageText.length > MAX_PACKAGE_LENGTH + 16)
    throw new Error(badPackage);
  const packet = packageText.trim();
  if (!packet.startsWith(PREFIX) || packet.length > MAX_PACKAGE_LENGTH) throw new Error(badPackage);
  const body = packet.slice(PREFIX.length);
  if (!/^[a-zA-Z0-9_-]+$/.test(body) || body.length % 4 === 1) throw new Error(badPackage);
  const bytes = Uint8Array.from(atob(body.replace(/-/g, "+").replace(/_/g, "/")), (character) =>
    character.charCodeAt(0),
  );
  if (base64url(bytes) !== body) throw new Error(badPackage);
  const roomLength = bytes[0];
  if (roomLength === undefined || roomLength > ROOM_LIMIT) throw new Error(badPackage);
  const saltOffset = 1 + roomLength;
  const ivOffset = saltOffset + SALT_BYTES;
  const cipherOffset = ivOffset + IV_BYTES;
  const size = bytes.length - cipherOffset - TAG_BYTES;
  if (size < 1 || size > MAX_KEY_BYTES) throw new Error(badPackage);
  let room;
  try {
    room = decoder.decode(bytes.subarray(1, saltOffset));
    if (normalizeRoomCode(room) !== room) throw new Error(badPackage);
  } catch {
    throw new Error(badPackage);
  }
  return {
    room,
    header: bytes.subarray(0, cipherOffset),
    salt: bytes.subarray(saltOffset, ivOffset),
    iv: bytes.subarray(ivOffset, cipherOffset),
    ciphertext: bytes.subarray(cipherOffset),
  };
}

export function packetInfo(packageText) {
  const { room } = unpack(packageText);
  // A displayed room hint is not authenticated until the package is unlocked.
  return { room };
}

function webCrypto() {
  const provider = globalThis.crypto;
  if (!provider?.subtle) throw new Error("Passphrase unlock requires HTTPS or localhost.");
  return provider;
}

function additionalData(header) {
  const bytes = new Uint8Array(purpose.length + header.length);
  bytes.set(purpose);
  bytes.set(header, purpose.length);
  return bytes;
}

function passphraseBytes(passphrase) {
  if (
    typeof passphrase !== "string" ||
    passphrase.length > MAX_PASSPHRASE_BYTES ||
    Array.from(passphrase).length < MIN_PASSPHRASE_LENGTH ||
    passphrase.trim() === "" ||
    /\p{Surrogate}/u.test(passphrase)
  )
    return null;
  const bytes = encoder.encode(passphrase);
  if (bytes.length <= MAX_PASSPHRASE_BYTES) return bytes;
  bytes.fill(0);
  return null;
}

async function keyFor(subtle, password, salt, usage) {
  const material = await subtle.importKey("raw", password, "PBKDF2", false, ["deriveKey"]);
  return subtle.deriveKey(
    { name: "PBKDF2", hash: "SHA-256", iterations: ITERATIONS, salt },
    material,
    { name: "AES-GCM", length: 256 },
    false,
    [usage],
  );
}

function keyText(value) {
  if (typeof value !== "string") throw new Error("Enter a valid key.");
  const clean = value.trim();
  if (clean.length > MAX_KEY_BYTES || !/^[a-zA-Z0-9_-]+$/.test(clean))
    throw new Error("Enter a valid key.");
  return clean;
}

export async function makePacket(value, passphrase, roomCode = "") {
  const raw = keyText(value);
  const room = encoder.encode(normalizeRoomCode(roomCode));
  const provider = webCrypto();
  const password = passphraseBytes(passphrase);
  if (!password)
    throw new Error(
      `Use a passphrase of at least ${MIN_PASSPHRASE_LENGTH} characters and at most ${MAX_PASSPHRASE_BYTES} bytes.`,
    );
  const cleartext = encoder.encode(raw);
  try {
    const salt = provider.getRandomValues(new Uint8Array(SALT_BYTES));
    const iv = provider.getRandomValues(new Uint8Array(IV_BYTES));
    const header = new Uint8Array(1 + room.length + SALT_BYTES + IV_BYTES);
    header[0] = room.length;
    header.set(room, 1);
    header.set(salt, 1 + room.length);
    header.set(iv, 1 + room.length + SALT_BYTES);
    const key = await keyFor(provider.subtle, password, salt, "encrypt");
    const ciphertext = new Uint8Array(
      await provider.subtle.encrypt(
        {
          name: "AES-GCM",
          iv,
          additionalData: additionalData(header),
          tagLength: TAG_BYTES * 8,
        },
        key,
        cleartext,
      ),
    );
    const result = new Uint8Array(header.length + ciphertext.length);
    result.set(header);
    result.set(ciphertext, header.length);
    return PREFIX + base64url(result);
  } finally {
    password.fill(0);
    cleartext.fill(0);
  }
}

export async function readPacket(packageText, passphrase, expectedRoom = "") {
  const packet = unpack(packageText);
  const expected = normalizeRoomCode(expectedRoom);
  if (expected && packet.room !== expected)
    throw new Error("This unlock package belongs to a different room.");
  const { subtle } = webCrypto();
  const password = passphraseBytes(passphrase);
  if (!password) throw new Error(badUnlock);
  let cleartext;
  try {
    const { salt, iv, header, ciphertext } = packet;
    const key = await keyFor(subtle, password, salt, "decrypt");
    cleartext = new Uint8Array(
      await subtle.decrypt(
        {
          name: "AES-GCM",
          iv,
          additionalData: additionalData(header),
          tagLength: TAG_BYTES * 8,
        },
        key,
        ciphertext,
      ),
    );
    return keyText(decoder.decode(cleartext));
  } catch {
    throw new Error(badUnlock);
  } finally {
    password.fill(0);
    cleartext?.fill(0);
  }
}
