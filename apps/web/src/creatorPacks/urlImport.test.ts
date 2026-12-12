/** Approved links cannot bypass integrity, size, type or source constraints. */
import { readFileSync } from "node:fs";
import { afterEach, describe, expect, it, vi } from "vitest";
import { assetPackHash } from "../../../../packages/asset-packs/format";
import { approvedReleaseUrl, parsePackLink, remoteInput } from "./downloadPolicy";
import { boundedPublicGet } from "./boundedFetch";
import { verifyCatalog } from "./catalog";
import { importPackDownload, verifyPackDownload } from "./importDownload";
import demoKey from "./catalogPublicKey.json";

const demo = new URL("../../public/asset-packs/", import.meta.url);
const digest = "1".repeat(64);
const source = "https://files.gopher.test-assets.dev/acorn.glb";
const file = (path: string) => new Uint8Array(readFileSync(new URL(path, demo))).buffer;
const claim = (content: ArrayBuffer, url = source) =>
  assetPackHash(content).then((sha256) => ({ url, sha256 }));
afterEach(() => {
  vi.unstubAllGlobals();
});

describe("URL admission", () => {
  it("accepts a direct link without a publisher checksum but refuses extra parameters", () => {
    const params = new URLSearchParams({ pack: source });
    expect(parsePackLink("#" + params.toString())).toEqual({ url: source });
    params.append("pack", source);
    expect(() => parsePackLink("#" + params.toString())).toThrow();
  });
  it.each([
    "http://other.dev/asset.glb",
    "https://user@other.dev/model",
    "https://127.0.0.1/asset",
    "https://[::1]/asset",
    "https://home.local/file",
    "https://other.dev:444/file",
    "https://other.dev/file#hidden",
    "file:///tmp/art.glb",
    "https://evil.dev\\@other.dev/file",
  ])("does not accept %s", (url) => {
    expect(() => remoteInput(url, digest)).toThrow();
  });
  it("scopes automatic releases to configured exact hosts or app release files", () => {
    const base = new URL("https://app.gopher.dev/asset-packs/");
    expect(approvedReleaseUrl("releases/acorn.glb", base, "")).toBe(
      base.href + "releases/acorn.glb",
    );
    expect(() => approvedReleaseUrl("releases/../secret.glb", base, "")).toThrow();
    expect(() => approvedReleaseUrl(source, base, "gopher.test-assets.dev")).toThrow();
    expect(approvedReleaseUrl(source, base, "files.gopher.test-assets.dev")).toBe(source);
    expect(() => parsePackLink("#catalog=starter-acorn&sha256=" + digest)).toThrow();
  });
  it("rejects the sample catalog after tampering or expiry", async () => {
    const bytes = file("catalog.json");
    expect((await verifyCatalog(bytes, demoKey, 1_790_000_000_000))[0]?.id).toBe("starter-acorn");
    await expect(verifyCatalog(bytes, demoKey, Date.parse("2029-01-01"))).rejects.toThrow(
      /expired/,
    );
    const catalog = JSON.parse(new TextDecoder().decode(bytes)) as { payload: string };
    catalog.payload = (catalog.payload.startsWith("A") ? "B" : "A") + catalog.payload.slice(1);
    await expect(
      verifyCatalog(new TextEncoder().encode(JSON.stringify(catalog)).buffer, demoKey),
    ).rejects.toThrow(/signature/);
  });
});
describe("Downloader", () => {
  it("reports bytes, then verification, for an approved unpinned download", async () => {
    const bytes = file("releases/acorn-preview.glb");
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValue(
          new Response(bytes, { headers: { "Content-Length": String(bytes.byteLength) } }),
        ),
    );
    const progress = vi.fn();
    await expect(
      verifyPackDownload({ url: source }, new AbortController().signal, progress),
    ).resolves.toHaveProperty("sha256");
    expect(progress).toHaveBeenCalledWith({
      stage: "download",
      loaded: bytes.byteLength,
      total: bytes.byteLength,
    });
    expect(progress).toHaveBeenLastCalledWith({ stage: "verify" });
  });
  it("rejects a streaming response over the budget even with a false length", async () => {
    const fetch = vi.fn<(url: string, policy: RequestInit) => Promise<Response>>(() =>
      Promise.resolve(new Response(new Uint8Array(12), { headers: { "content-length": "1" } })),
    );
    vi.stubGlobal("fetch", fetch);
    await expect(boundedPublicGet(source, 10)).rejects.toThrow(/size/);
    expect(fetch.mock.calls[0]?.[1]).toMatchObject({
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      mode: "cors",
    });
  });
  it("requires hash and real GLB, not a matching extension or response header", async () => {
    const good = file("releases/acorn-preview.glb");
    vi.stubGlobal("fetch", () => Promise.resolve(new Response(good)));
    const signal = new AbortController().signal;
    const proof = await claim(good);
    const bundle = await importPackDownload(proof, signal);
    expect(bundle.root.entries[0]?.model).toBe("models/download.glb");
    await expect(importPackDownload({ ...proof, sha256: digest }, signal)).rejects.toThrow(
      /SHA-256/,
    );
    const bogus = new TextEncoder().encode("<html>No model</html>").buffer;
    vi.stubGlobal("fetch", () =>
      Promise.resolve(new Response(bogus, { headers: { "Content-Type": "model/gltf-binary" } })),
    );
    await expect(importPackDownload(await claim(bogus), signal)).rejects.toThrow(/file type/);
  });
});
