/** Diagnostics surface useful evidence without exposing URLs, raw sensor readings or errors. */
import { describe, expect, it, vi } from "vitest";
import { diagnosticAssetKind, summarizeAssetTimings } from "./diagnosticAssets";
import { readBrowserNetwork, readPermissions } from "./diagnosticBrowser";
import { measureSample, sampleMbps } from "./diagnosticDownload";
import { roundedAim } from "./diagnosticSensors";
import { safeErrorClass } from "./diagnosticErrors";

const base = new URL("https://example.test/game/");

describe("browser diagnostics", () => {
  it("aggregates resource data while ignoring unrelated or invalid URLs", () => {
    const entries = [
      {
        name: "wardrobe-starter/classic.glb?room=SECRET",
        transferSize: 0,
        encodedBodySize: 100,
        duration: 20,
      },
      {
        name: "mapillary-scenes/shore.webp?lat=45",
        transferSize: 200,
        encodedBodySize: 100,
        duration: 400,
      },
      {
        name: "https://tile.googleapis.com/v1/streetview/tiles/0/0/0?key=SECRET",
        transferSize: 0,
        encodedBodySize: 0,
        duration: 60,
      },
      {
        name: "https://other.example/game/gopher/x.glb",
        transferSize: 20,
        encodedBodySize: 0,
        duration: 5,
      },
    ];
    const summary = summarizeAssetTimings(entries, base);
    expect(summary).toEqual({
      model: { observed: 1, cacheLike: 1, timingMs: 20 },
      pano: { observed: 2, cacheLike: 0, timingMs: 60 },
    });
    expect(JSON.stringify(summary)).not.toMatch(/SECRET|https|shore/);
    expect(diagnosticAssetKind("https://", base)).toBeUndefined();
  });

  it("queries permission status only, and reports browser estimates honestly", async () => {
    const query = vi.fn(({ name }: PermissionDescriptor) => {
      if (name === "camera") return Promise.reject(new TypeError("Unsupported"));
      return Promise.resolve({ state: name === "geolocation" ? "prompt" : "granted" });
    });
    const nav = {
      permissions: { query },
      onLine: true,
      connection: { effectiveType: "https://secret.test", downlink: 3.5, rtt: 100 },
    } as unknown as Navigator;
    expect(await readPermissions(nav)).toEqual([
      { label: "Location", value: "Not yet decided" },
      { label: "Camera", value: "Not reported by browser" },
      { label: "Accelerometer", value: "Granted" },
      { label: "Gyroscope", value: "Granted" },
    ]);
    expect(query).toHaveBeenCalledTimes(4);
    expect(JSON.stringify(readBrowserNetwork(nav))).not.toContain("secret");
    expect(readBrowserNetwork(nav)).toContainEqual({
      label: "Estimated downlink",
      value: "3.5 Mbps",
    });
  });

  it("exports only allowlisted error classes, regardless of message or name", () => {
    expect(safeErrorClass(new TypeError("secret https://example.test?key=SECRET"))).toBe(
      "TypeError",
    );
    expect(safeErrorClass(new DOMException("lat=45", "NotAllowedError"))).toBe("NotAllowedError");
    expect(safeErrorClass({ name: "TypeError" })).toBe("Unknown error");
    const error = new Error("secret");
    error.name = "SUPER_SECRET";
    expect(safeErrorClass(error)).toBe("Other error");
  });

  it("rounds live heading and tilt and wraps a rounded full turn to north", () => {
    expect(roundedAim({ heading: 359.8, elevation: -34.6 })).toEqual({
      heading: 0,
      elevation: -35,
    });
  });

  it("makes the optional sample same-origin, read-only, uncached, and without identifying headers", async () => {
    const fakeFetch = vi.fn().mockResolvedValue(new Response(new Uint8Array(256 * 1024)));
    vi.stubGlobal("fetch", fakeFetch);
    try {
      const signal = new AbortController().signal;
      expect(await measureSample(base, signal)).toContain("Mbps for this transfer");
      expect(fakeFetch).toHaveBeenCalledWith(
        new URL("https://example.test/game/street-view-lab/diagnostic-download.dat"),
        expect.objectContaining({
          cache: "no-store",
          mode: "same-origin",
          credentials: "omit",
          referrerPolicy: "no-referrer",
          signal,
        }),
      );
      expect(sampleMbps(250_000, 500)).toBe(4);
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
