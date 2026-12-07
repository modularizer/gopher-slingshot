/** Optional private feedback receiver. Anonymous RTCChat counters do not use this service. */
import { createServer } from "node:http";
import { mkdir } from "node:fs/promises";
import { dirname } from "node:path";
import { pathToFileURL } from "node:url";
import { openFeedbackStore } from "./feedback-store.mjs";
import {
  feedbackOrigins,
  maxImageBytes,
  maxRequestBytes,
  sanitizeFeedback,
} from "./feedback-wire.mjs";
import { authorizedHistory, historyToken, maxHistoryBytes, readHistory } from "./history-store.mjs";
export { feedbackOrigins } from "./feedback-wire.mjs";

const capabilities = "/feedback/capabilities";
const reports = "/feedback/reports";
const history = "/feedback/history";
const historyEnroll = "/feedback/history/enroll";

function reply(res, status, body, headers = {}) {
  res.writeHead(status, {
    "Cache-Control": "no-store",
    "Content-Type": "application/json; charset=utf-8",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin",
    ...headers,
  });
  res.end(body === undefined ? undefined : JSON.stringify(body));
}

function readPayload(req, maximum = maxRequestBytes) {
  return new Promise((resolve) => {
    let size = 0;
    const parts = [];
    req.on("data", (part) => {
      size += part.length;
      if (size > maximum) {
        parts.length = 0;
        resolve({ status: 413 });
        return;
      }
      parts.push(part);
    });
    req.once("error", () => resolve({ status: 400 }));
    req.once("aborted", () => resolve({ status: 400 }));
    req.once("end", () => {
      if (size > maximum) return;
      try {
        const text = new TextDecoder("utf-8", { fatal: true }).decode(Buffer.concat(parts));
        resolve({ value: JSON.parse(text) });
      } catch {
        resolve({ status: 400 });
      }
    });
  });
}

function limit(allowance) {
  let tokens = allowance;
  let previous = performance.now();
  return () => {
    const now = performance.now();
    tokens = Math.min(allowance, tokens + ((now - previous) * allowance) / 60_000);
    previous = now;
    if (tokens < 1) return false;
    tokens -= 1;
    return true;
  };
}

function supportedPost(req) {
  const type = req.headers["content-type"]?.split(";")[0].trim().toLowerCase();
  return type === "application/json" && !req.headers["content-encoding"];
}

export function feedbackServer({ origins, store, postLimit = 12, readLimit = 120, enrollment }) {
  const takePost = limit(postLimit);
  const takeRead = limit(readLimit);
  const takeHistory = limit(240);
  const takeEnrollment = limit(300);
  let activePosts = 0;
  return createServer(
    {
      requestTimeout: 10_000,
      headersTimeout: 8_000,
      maxHeaderSize: 4096,
      connectionsCheckingInterval: 1000,
    },
    async (req, res) => {
      const receivingHistory = req.url === history && Boolean(enrollment);
      const checkingEnrollment = req.url === historyEnroll && Boolean(enrollment);
      const privateHistory = receivingHistory || checkingEnrollment;
      if (req.url !== capabilities && req.url !== reports && !privateHistory) {
        return reply(res, 404, { error: "Not found." });
      }
      const origin = req.headers.origin;
      if (!origins.has(origin)) return reply(res, 403, { error: "Origin not allowed." });
      const cors = { "Access-Control-Allow-Origin": origin };
      const verb = req.url === capabilities || checkingEnrollment ? "GET" : "POST";
      const allowedHeaders = privateHistory ? "Authorization, Content-Type" : "Content-Type";
      if (req.method === "OPTIONS") {
        const headers = req.headers["access-control-request-headers"];
        if (
          req.headers["access-control-request-method"] !== verb ||
          (headers &&
            headers
              .toLowerCase()
              .split(",")
              .map((value) => value.trim())
              .some((value) => !allowedHeaders.toLowerCase().split(", ").includes(value)))
        )
          return reply(res, 403, { error: "Preflight not allowed." }, cors);
        return reply(res, 204, undefined, {
          ...cors,
          "Access-Control-Allow-Methods": verb,
          "Access-Control-Allow-Headers": allowedHeaders,
          Vary: "Origin, Access-Control-Request-Method, Access-Control-Request-Headers",
        });
      }
      if (req.method !== verb)
        return reply(res, 405, { error: "Method not allowed." }, { ...cors, Allow: verb });
      if (req.url === capabilities) {
        if (!takeRead()) {
          return reply(res, 429, { error: "Try again later." }, { ...cors, "Retry-After": "1" });
        }
        try {
          store().assertWritable();
          return reply(res, 200, { feedback: true, version: 1, maxImageBytes }, cors);
        } catch {
          return reply(res, 503, { error: "Feedback storage is unavailable." }, cors);
        }
      }
      if (privateHistory && !takeEnrollment())
        return reply(res, 429, { error: "Try again later." }, cors);
      if (privateHistory && !authorizedHistory(req.headers.authorization, enrollment)) {
        return reply(
          res,
          401,
          { error: "Playtest enrollment required." },
          { ...cors, Connection: "close" },
        );
      }
      if (checkingEnrollment)
        return takeRead()
          ? reply(res, 204, undefined, cors)
          : reply(res, 429, { error: "Try again later." }, cors);
      const maximum = receivingHistory ? maxHistoryBytes : maxRequestBytes;
      if (!supportedPost(req))
        return reply(res, 415, { error: "Expected JSON." }, { ...cors, Connection: "close" });
      if (Number(req.headers["content-length"]) > maximum) {
        return reply(res, 413, { error: "Report is too large." }, { ...cors, Connection: "close" });
      }
      if (activePosts >= 3 || !(receivingHistory ? takeHistory() : takePost())) {
        return reply(
          res,
          429,
          { error: "Try again later." },
          { ...cors, Connection: "close", "Retry-After": "5" },
        );
      }
      activePosts++;
      try {
        const packet = await readPayload(req, maximum);
        if (packet.status) {
          if (!res.destroyed)
            reply(
              res,
              packet.status,
              { error: "Could not read report." },
              { ...cors, Connection: "close" },
            );
          return;
        }
        if (receivingHistory) {
          const batch = readHistory(packet.value);
          if (!batch) return reply(res, 400, { error: "Invalid playtest history." }, cors);
          store().history.save(batch);
          return reply(res, 202, { saved: true }, cors);
        }
        const report = sanitizeFeedback(packet.value);
        if (!report)
          return reply(res, 400, { error: "Report fields or screenshot are invalid." }, cors);
        if (!store().save(report)) {
          return reply(
            res,
            409,
            { error: "This report ID already belongs to another report." },
            cors,
          );
        }
        return reply(res, 200, { saved: true, id: report.id }, cors);
      } catch {
        return reply(res, 503, { error: "Feedback storage is unavailable." }, cors);
      } finally {
        activePosts--;
      }
    },
  );
}

async function main() {
  if (process.env.FEEDBACK_ENABLED !== "1" || process.env.LEGACY_DEV_FEEDBACK !== "1") {
    throw new Error(
      "The legacy HTTP feedback fixture is off. Run the private RTC collector instead.",
    );
  }
  const origins = feedbackOrigins(process.env.FEEDBACK_ORIGINS);
  const enrollment = historyToken(process.env.HISTORY_ENROLLMENT_KEY);
  if (process.env.HISTORY_ENROLLMENT_KEY && !enrollment)
    throw new Error("Invalid playtest enrollment key.");
  const path = process.env.FEEDBACK_DB || "./data/feedback.sqlite";
  const host = process.env.FEEDBACK_HOST || "127.0.0.1";
  const port = Number(process.env.FEEDBACK_PORT || "7861");
  if (!Number.isInteger(port) || port < 1 || port > 65_535)
    throw new Error("Invalid feedback port.");
  process.umask(0o077);
  // Create only the folder here. If storage later fails, return 503 rather than a false save receipt.
  try {
    await mkdir(dirname(path), { recursive: true, mode: 0o700 });
  } catch {
    /* Retry on next start. */
  }
  let database;
  const server = feedbackServer({
    origins,
    enrollment,
    store: () => (database ??= openFeedbackStore(path)),
  });
  server.maxConnections = 16;
  server.keepAliveTimeout = 2000;
  const close = () => {
    server.close(() => database?.close());
  };
  process.once("SIGINT", close);
  process.once("SIGTERM", close);
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(port, host, resolve);
  });
  console.log("Private feedback receiver ready.");
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  main().catch(() => {
    console.error(
      "Private feedback receiver did not start. Check the enable flag, origins, and port.",
    );
    process.exitCode = 1;
  });
}
