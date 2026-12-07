/** Validate private feedback packets and retain only safe JPEG framing and pixel data. */
const enrollmentKeyFormat = /^[A-Za-z0-9_-]{32,128}$/;
export function historyToken(value) {
  return typeof value === "string" && enrollmentKeyFormat.test(value) ? value : undefined;
}

export const maxImageBytes = 1_572_864;
export const maxRequestBytes = Math.ceil(maxImageBytes / 3) * 4 + 24_576;
const categories = new Set(["bug", "idea", "other"]);
const reportFields = new Set([
  "id",
  "category",
  "summary",
  "description",
  "diagnostics",
  "screenshot",
]);
const diagnosticFields = new Set([
  "build",
  "browser",
  "platform",
  "screen",
  "permissions",
  "graphics",
]);
const screenshotFields = new Set(["mime", "data"]);
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const controlChars = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/;
const sensitiveText = [
  /https?:\/\/[^\s<>]+/gi,
  /[+-]?\d{1,3}\.\d{4,}\s*[,;]\s*[+-]?\d{1,3}\.\d{4,}/g,
  /\b(?:\d{1,3}\.){3}\d{1,3}\b/g,
  /\b(?:Bearer\s+[a-z0-9_./+=-]{16,}|(?:AIza|sk-(?:proj-)?|gh[pousr]_|github_pat_)[a-z0-9_-]{16,})\b/gi,
  /\b(?:room (?:code|id)|api[_ -]?key)\s*[:=]\s*[a-z0-9_-]+/gi,
];
const diagnosticLabels = {
  browser: new Set(["Chromium", "Firefox", "Safari", "Edge", "Opera", "Other / unreported"]),
  platform: new Set(["Android", "iOS / iPadOS", "Windows", "macOS", "Linux", "Other / unreported"]),
  screen: new Set(["Compact viewport", "Medium viewport", "Wide viewport"]),
  graphics: new Set(["3D scene ready", "3D fallback", "Unreported"]),
};
const sofMarkers = new Set([0xc0, 0xc1, 0xc2]);
const permissionLabel =
  /^(?:Location|Camera|Accelerometer|Gyroscope): (?:allowed|denied|not granted yet|unknown)$/;

function scrubText(text, cap) {
  for (const sensitive of sensitiveText) text = text.replace(sensitive, "[removed]");
  return text.slice(0, cap);
}

function diagnosticIsCoarse(key, text) {
  if (key === "build") return /^[a-f0-9]{7,64}$/i.test(text);
  if (key === "permissions") {
    const parts = text.split("; ");
    return parts.length <= 4 && parts.every((part) => permissionLabel.test(part));
  }
  return diagnosticLabels[key]?.has(text);
}

function allowOrigin(value) {
  try {
    const address = new URL(value);
    return (
      address.origin === value &&
      (address.protocol === "https:" ||
        (address.protocol === "http:" &&
          ["localhost", "127.0.0.1", "[::1]"].includes(address.hostname)))
    );
  } catch {
    return false;
  }
}

export function feedbackOrigins(value) {
  const items = (value ?? "")
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean);
  if (!items.length || items.length > 10 || items.some((item) => !allowOrigin(item))) {
    throw new Error(
      "Set FEEDBACK_ORIGINS to explicit HTTPS origins, or HTTP loopback origins for testing.",
    );
  }
  return new Set(items);
}

function record(value, fields) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.keys(value).every((key) => fields.has(key))
  );
}

function boundedText(value, max, required = true) {
  if (typeof value !== "string" || value.length > max || controlChars.test(value)) return;
  const trimmed = value.trim();
  if (required && !trimmed) return;
  return trimmed;
}

function diagnosticValues(value) {
  if (!record(value, diagnosticFields)) return;
  const safe = {};
  for (const [key, text] of Object.entries(value)) {
    const accepted = boundedText(text, key === "permissions" ? 256 : 120);
    if (accepted === undefined || !diagnosticIsCoarse(key, accepted)) return;
    safe[key] = accepted;
  }
  return safe;
}

function scanEnd(data, start) {
  let index = start;
  while (index + 1 < data.length) {
    if (data[index] !== 0xff) {
      index++;
      continue;
    }
    const code = data[index + 1];
    if (code === 0xff) index++;
    else if (code === 0 || (code >= 0xd0 && code <= 0xd7)) index += 2;
    else return index;
  }
  return data.length;
}

function jpegFrame(data) {
  if (data.length < 20 || data[0] !== 0xff || data[1] !== 0xd8) return;
  let index = 2;
  let hadFrame = false;
  let hadScan = false;
  const parts = [data.subarray(0, 2)];
  while (index + 1 < data.length) {
    const start = index;
    if (data[index++] !== 0xff) return;
    while (data[index] === 0xff) index++;
    const code = data[index++];
    if (code === 0xd9) {
      if (!hadFrame || !hadScan || index !== data.length) return;
      return Buffer.concat([...parts, data.subarray(start, index)]);
    }
    const appOrComment = (code >= 0xe0 && code <= 0xef) || code === 0xfe;
    if (
      !appOrComment &&
      !sofMarkers.has(code) &&
      code !== 0xc4 &&
      code !== 0xdb &&
      code !== 0xdd &&
      code !== 0xda
    )
      return;
    if (index + 2 > data.length) return;
    const size = data.readUInt16BE(index);
    if (size < 2 || index + size > data.length) return;
    if (sofMarkers.has(code)) {
      if (hadFrame || size < 8) return;
      const height = data.readUInt16BE(index + 3);
      const width = data.readUInt16BE(index + 5);
      const channels = data[index + 7];
      if (
        !height ||
        !width ||
        height > 4096 ||
        width > 4096 ||
        height * width > 12_000_000 ||
        ![1, 3].includes(channels) ||
        size !== 8 + channels * 3
      )
        return;
      hadFrame = true;
    }
    index += size;
    if (code === 0xda) {
      if (!hadFrame || size < 8) return;
      hadScan = true;
      const stop = scanEnd(data, index);
      if (stop === index) return;
      index = stop;
    }
    // EXIF/GPS, comments, attached thumbnails and other ancillary sections are never saved.
    if (!appOrComment) parts.push(data.subarray(start, index));
  }
}

function screenshotBytes(value) {
  if (
    !record(value, screenshotFields) ||
    value.mime !== "image/jpeg" ||
    typeof value.data !== "string"
  )
    return;
  const encoded = value.data;
  if (
    !encoded.length ||
    encoded.length > Math.ceil(maxImageBytes / 3) * 4 ||
    encoded.length % 4 !== 0
  )
    return;
  const bytes = Buffer.from(encoded, "base64");
  if (bytes.length > maxImageBytes || bytes.toString("base64") !== encoded) return;
  return jpegFrame(bytes);
}

export function sanitizeFeedback(value) {
  if (!record(value, reportFields) || typeof value.id !== "string" || !uuid.test(value.id)) return;
  if (!categories.has(value.category)) return;
  const summary = boundedText(value.summary, 120);
  const description = boundedText(value.description, 4000, false);
  if (!summary || description === undefined) return;
  const diagnostics = value.diagnostics === undefined ? {} : diagnosticValues(value.diagnostics);
  if (!diagnostics) return;
  const screenshot = value.screenshot === undefined ? null : screenshotBytes(value.screenshot);
  if (value.screenshot !== undefined && !screenshot) return;
  return {
    id: value.id.toLowerCase(),
    category: value.category,
    summary: scrubText(summary, 120),
    description: scrubText(description, 4000),
    diagnostics: JSON.stringify(Object.fromEntries(Object.entries(diagnostics).sort())),
    screenshot,
  };
}

/** Read the one supported setting from the owner-only local file; never execute it. */
export function historyEnrollmentFile(contents) {
  if (typeof contents !== "string" || contents.length > 160) return undefined;
  const line = /^HISTORY_ENROLLMENT_KEY=([A-Za-z0-9_-]{32,128})\r?\n?$/.exec(contents);
  return historyToken(line?.[1]);
}
