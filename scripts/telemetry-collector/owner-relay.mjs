/** Assemble untrusted ciphertext; decrypt, validate and durably commit it inside owner Node. */
import { maxImageBytes, maxRequestBytes, sanitizeFeedback } from "./feedback-wire.mjs";
import { authorizedHistory, maxHistoryBytes, readHistory } from "./history-store.mjs";
import { encryptedLimit } from "./owner-envelope.mjs";

const maxPart = 12_000;
const liveFor = 20_000;
const frameLength = maxPart + 320;
const maxTransfers = 8;
const prototype = /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
const tester = /^gopher-tester-[a-f0-9]{18}(?:\([^\r\n]{1,32}\))?$/;
const sizes = { probe: 256, enroll: 512, history: maxHistoryBytes + 256, report: maxRequestBytes };

function readFrame(serialized) {
  if (typeof serialized !== "string" || serialized.length < 40 || serialized.length > frameLength)
    return;
  try {
    const frame = JSON.parse(serialized);
    if (
      !frame ||
      typeof frame !== "object" ||
      Array.isArray(frame) ||
      frame.version !== 1 ||
      !Number.isSafeInteger(frame.index) ||
      !Number.isSafeInteger(frame.total) ||
      frame.index < 0 ||
      frame.index >= frame.total ||
      !Object.hasOwn(sizes, frame.kind) ||
      typeof frame.transfer !== "string" ||
      !prototype.test(frame.transfer)
    )
      return;
    const maximum = encryptedLimit(sizes[frame.kind]);
    if (
      frame.total > Math.ceil(maximum / maxPart) ||
      typeof frame.part !== "string" ||
      !frame.part.length ||
      frame.part.length > maxPart ||
      (frame.index + 1 < frame.total && frame.part.length !== maxPart) ||
      !/^[A-Za-z0-9_{},"\-:]+$/.test(frame.part)
    )
      return;
    return { ...frame, maximum };
  } catch {
    return undefined;
  }
}

function readSealed(recipient, frame, ciphertext) {
  if (ciphertext.length > frame.maximum) return;
  try {
    return recipient.open(frame.kind, frame.transfer, JSON.parse(ciphertext), sizes[frame.kind]);
  } catch {
    return undefined;
  }
}

function dispatch(store, enrollment, kind, payload) {
  if (kind === "probe") {
    if (payload !== null) return;
    store.assertWritable();
    return { available: true, maxImageBytes };
  }
  if (kind === "report") {
    const report = sanitizeFeedback(payload);
    if (report && store.save(report)) return { saved: true };
    return;
  }
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return;
  if (kind === "enroll" && !authorizedHistory("Bearer " + String(payload.enrollment), enrollment))
    return { enrollmentRequired: true };
  if (kind === "enroll") {
    store.assertWritable();
    return { enrolled: true };
  }
  const batch = readHistory(payload.batch, { privateTransport: true });
  if (!batch) return;
  store.history.save(batch);
  return { saved: true };
}

export function createOwnerRelay({
  recipient,
  store,
  enrollment,
  onCommit = () => undefined,
  now = Date.now,
}) {
  const transfers = new Map();
  let minute = -1;
  let completed = 0;
  return (raw, sender) => {
    if (typeof sender !== "string" || !tester.test(sender)) return;
    const frame = readFrame(raw);
    if (!frame) return;
    const current = now();
    for (const [id, value] of transfers) if (value.expiry < current) transfers.delete(id);
    const key = sender + ":" + frame.transfer;
    let transfer = transfers.get(key);
    if (!transfer) {
      if (frame.index !== 0 || transfers.size >= maxTransfers) return;
      transfer = { expiry: current + liveFor, total: frame.total, kind: frame.kind, parts: [] };
      transfers.set(key, transfer);
    }
    if (
      transfer.parts.length !== frame.index ||
      transfer.total !== frame.total ||
      transfer.kind !== frame.kind
    )
      return;
    transfer.parts.push(frame.part);
    if (transfer.parts.length !== transfer.total) return;
    transfers.delete(key);
    const thisMinute = Math.floor(current / 60_000);
    if (minute !== thisMinute) {
      minute = thisMinute;
      completed = 0;
    }
    if (++completed > 360) return;
    const decoded = readSealed(recipient, frame, transfer.parts.join(""));
    if (!decoded) return;
    try {
      const result = dispatch(store, enrollment, frame.kind, decoded.payload);
      if (result?.saved) {
        // The write has completed. Dashboard failures must not change the saved receipt.
        try {
          onCommit();
        } catch {
          /* local UI only */
        }
      }
      return result
        ? { version: 1, transfer: frame.transfer, ...decoded.acknowledge(result) }
        : undefined;
    } catch {
      // An unusable or locked database must never generate an authenticated saved receipt.
      return undefined;
    }
  };
}
