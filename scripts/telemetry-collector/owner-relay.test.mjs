/** Independent crypto round trip, transport rejection, and real SQLite storage receipts. */
import assert from "node:assert/strict";
import {
  constants,
  createCipheriv,
  createDecipheriv,
  generateKeyPairSync,
  publicEncrypt,
  randomBytes,
  randomUUID,
} from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { once } from "node:events";
import { WebSocket } from "ws";
import { startDashboard } from "./local-dashboard.mjs";
import { openStore } from "./store.mjs";
import { test } from "node:test";
import { openFeedbackStore } from "./feedback-store.mjs";
import { ownerDecryptor } from "./owner-envelope.mjs";
import { createOwnerRelay } from "./owner-relay.mjs";
import { readFeedbackDashboard, readHistoryDashboard } from "./history-store.mjs";

function ephemeral() {
  return generateKeyPairSync("rsa", {
    modulusLength: 2048,
    privateKeyEncoding: { type: "pkcs8", format: "pem" },
    publicKeyEncoding: { type: "spki", format: "pem" },
  });
}
function testSeal(pair, kid, kind, payload, transfer = randomUUID()) {
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const proof = randomUUID();
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(Buffer.from(`gopher-collector:v1:${kind}:${kid}:${transfer}`));
  const ciphertext = Buffer.concat([
    cipher.update(JSON.stringify({ proof, payload })),
    cipher.final(),
    cipher.getAuthTag(),
  ]);
  const wrapped = publicEncrypt(
    { key: pair.publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" },
    key,
  );
  return {
    transfer,
    envelope: {
      version: 1,
      keyId: kid,
      wrappedKey: wrapped.toString("base64url"),
      nonce: iv.toString("base64url"),
      ciphertext: ciphertext.toString("base64url"),
    },
    decode(reply) {
      assert.equal(reply.transfer, transfer);
      const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(reply.nonce, "base64url"));
      decipher.setAAD(Buffer.from(`gopher-collector:v1:reply:${kind}:${kid}:${transfer}`));
      const bytes = Buffer.from(reply.ciphertext, "base64url");
      decipher.setAuthTag(bytes.subarray(-16));
      const answer = JSON.parse(
        Buffer.concat([decipher.update(bytes.subarray(0, -16)), decipher.final()]).toString(),
      );
      assert.equal(answer.proof, proof);
      return answer;
    },
  };
}

test("only a pinned-key probe and authenticated durable report get a readable receipt", async () => {
  const dir = await mkdtemp(join(tmpdir(), "gopher-owner-relay-"));
  const dbPath = join(dir, "feedback.sqlite");
  const store = openFeedbackStore(dbPath);
  const archivePath = join(dir, "telemetry.sqlite");
  const source = "https://example.test/game/";
  openStore(archivePath, source).close();
  const dashboard = await startDashboard({
    dbPath: archivePath,
    source,
    status: () => "connected",
    port: 0,
  });
  const address = `127.0.0.1:${dashboard.port}`;
  const client = new WebSocket("ws://" + address + "/live", { origin: "http://" + address });
  try {
    const [initial] = await once(client, "message");
    assert.equal(String(initial), "refresh");
    const pair = ephemeral();
    const recipient = ownerDecryptor(pair.privateKey);
    const other = ownerDecryptor(ephemeral().privateKey);
    let changes = 0;
    const relay = createOwnerRelay({
      recipient,
      store,
      enrollment: "z".repeat(40),
      onCommit() {
        assert.equal(readFeedbackDashboard(dbPath).length, 1, "commit already readable");
        changes++;
        dashboard.invalidate();
      },
    });
    const sender = "gopher-tester-aa00000000000aa000";
    function send(kind, request, envelope = request.envelope) {
      const content = JSON.stringify(envelope);
      const chunks = content.match(/.{1,12000}/g);
      const found = chunks.map((part, index) =>
        relay(
          JSON.stringify({
            version: 1,
            transfer: request.transfer,
            kind,
            index,
            total: chunks.length,
            part,
          }),
          sender,
        ),
      );
      assert.ok(found.slice(0, -1).every((part) => part === undefined));
      return found.at(-1);
    }
    const probe = testSeal(pair, recipient.id, "probe", null);
    assert.equal(probe.decode(send("probe", probe)).available, true);
    assert.equal(other.open("probe", probe.transfer, probe.envelope, 256), undefined);
    assert.equal(send("enroll", probe), undefined, "AAD prevents type confusion");
    assert.equal(
      send("history", probe, { enrollment: "z".repeat(40), batch: {} }),
      undefined,
      "plaintext refused",
    );
    const report = {
      id: randomUUID(),
      category: "bug",
      summary: "Not visible to public peers",
      description: "private details",
    };
    const wrapped = testSeal(pair, recipient.id, "report", report);
    assert.doesNotMatch(
      JSON.stringify(wrapped.envelope),
      /private details|Not visible to public peers/,
    );
    const cipher = Buffer.from(wrapped.envelope.ciphertext, "base64url");
    cipher[0] ^= 1;
    assert.equal(
      send("report", wrapped, { ...wrapped.envelope, ciphertext: cipher.toString("base64url") }),
      undefined,
    );
    assert.equal(readFeedbackDashboard(dbPath).length, 0);
    assert.equal(changes, 0);
    const invalidation = once(client, "message");
    assert.equal(wrapped.decode(send("report", wrapped)).saved, true);
    assert.equal(changes, 1);
    assert.equal(String((await invalidation)[0]), "refresh");
    const html = await (await fetch("http://" + address + "/snapshot?view=feedback")).text();
    assert.match(html, /Not visible to public peers/);
    const retried = testSeal(pair, recipient.id, "report", report);
    assert.notEqual(retried.envelope.nonce, wrapped.envelope.nonce);
    assert.notEqual(retried.envelope.wrappedKey, wrapped.envelope.wrappedKey);
    assert.equal(retried.decode(send("report", retried)).saved, true);
    assert.equal(readFeedbackDashboard(dbPath).length, 1);
    assert.equal(readFeedbackDashboard(dbPath)[0].summary, report.summary);
    assert.equal(readHistoryDashboard(dbPath, Date.now()).stats.visited, 0);
    const unauthorized = testSeal(pair, recipient.id, "enroll", { enrollment: "n".repeat(40) });
    assert.equal(unauthorized.decode(send("enroll", unauthorized)).enrollmentRequired, true);
    const enrolled = testSeal(pair, recipient.id, "enroll", { enrollment: "z".repeat(40) });
    assert.equal(enrolled.decode(send("enroll", enrolled)).enrolled, true);
    // A fabricated cleartext 'receipt' cannot be decrypted or accepted.
    assert.throws(() => wrapped.decode({ transfer: wrapped.transfer, saved: true }), /argument/);
  } finally {
    client.terminate();
    await dashboard.close();
    store.close();
    await rm(dir, { recursive: true, force: true });
  }
});
