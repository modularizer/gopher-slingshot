/** Read the game deployment's own published build, never repository HEAD or tester claims. */
const revisionPattern = /^(?:[a-f0-9]{40}|[a-f0-9]{64})$/;
const htmlLimit = 128 * 1024;
const refreshMs = 5 * 60 * 1000;

export function releaseStatus(loaded, release) {
  if (
    !release ||
    release.state !== "verified" ||
    !revisionPattern.test(release.revision) ||
    typeof loaded !== "string" ||
    !/^[a-f0-9]{7,64}$/.test(loaded)
  ) {
    return release?.state === "failed" ? "Not checked · last check failed" : "Not checked";
  }
  return release.revision.startsWith(loaded) ? "Current" : "Update available";
}

async function boundedHtml(response) {
  if (
    !response.ok ||
    !response.headers.get("Content-Type")?.toLowerCase().startsWith("text/html") ||
    Number(response.headers.get("Content-Length")) > htmlLimit ||
    !response.body
  )
    return;
  const reader = response.body.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  let result = "";
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) return result + decoder.decode();
      size += value.length;
      if (size > htmlLimit) return;
      result += decoder.decode(value, { stream: true });
    }
  } finally {
    await reader.cancel().catch(() => undefined);
  }
}

export async function verifiedRelease(base, { fetcher = fetch, signal } = {}) {
  try {
    const timeout = AbortSignal.timeout(6_000);
    const url = new URL("street-view-lab/play-online.html", base);
    const response = await fetcher(url, {
      cache: "no-store",
      headers: { "Cache-Control": "no-cache" },
      redirect: "error",
      signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    const html = await boundedHtml(response);
    const revision = html?.match(
      /<meta\s+name=["']gopher-build-revision["']\s+content=["']([a-f0-9]{40,64})["']\s*\/?\s*>/i,
    )?.[1];
    if (!revision || !revisionPattern.test(revision)) return { state: "failed" };
    return { state: "verified", revision };
  } catch {
    return { state: "failed" };
  }
}

export function trackRelease(base, signal, onChange = () => undefined) {
  let current = { state: "unchecked" };
  let checking = false;
  async function update() {
    if (checking || signal.aborted) return;
    checking = true;
    try {
      const release = await verifiedRelease(base, { signal });
      if (
        !signal.aborted &&
        (current.state !== release.state || current.revision !== release.revision)
      ) {
        current = release;
        onChange();
      }
    } finally {
      checking = false;
    }
  }
  if (signal.aborted) return () => current;
  void update();
  const timer = setInterval(() => void update(), refreshMs);
  timer.unref();
  signal.addEventListener("abort", () => clearInterval(timer), { once: true });
  return () => current;
}
