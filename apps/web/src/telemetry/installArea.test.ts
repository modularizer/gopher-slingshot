/** Verify the generated, offline Census boundaries against known public locations. */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { describe, expect, it, vi } from "vitest";
import { privateInstallArea, resolvePrivateInstallArea } from "./installArea";
import { findInstallArea } from "./installAreaGeometry";
import { setTelemetryConsent } from "../telemetryConsent";

const rows = JSON.parse(
  gunzipSync(
    readFileSync(new URL("../../public/telemetry/us-counties-2025.json.gz", import.meta.url)),
  ).toString(),
) as Parameters<typeof findInstallArea>[0];

describe("approximate install area", () => {
  it("finds Inland Oregon, New York, and Alaska county-equivalents", () => {
    expect(findInstallArea(rows, 44.058, -121.315, 40)).toBe("41017");
    expect(findInstallArea(rows, 40.779, -73.97, 40)).toBe("36061");
    expect(findInstallArea(rows, 61.218, -149.901, 40)).toBe("02020");
  });

  it("uses only a state near a shared county boundary", () => {
    // The Multnomah/Clackamas boundary near the 45.46 parallel. This uncertainty
    // overlaps both counties from an inland point in Oregon.
    expect(findInstallArea(rows, 45.463, -122.55, 3500)).toBe("41");
  });

  it("does not guess for international, offshore, bad or highly inaccurate readings", () => {
    expect(findInstallArea(rows, 49.2827, -123.1207, 40)).toBeUndefined();
    expect(findInstallArea(rows, 30, -130, 40)).toBeUndefined();
    expect(findInstallArea(rows, 44.058, -121.315, 80_000)).toBeUndefined();
    expect(findInstallArea(rows, NaN, -121, 40)).toBeUndefined();
  });

  it("passes the fix only to a worker, validates the reply, and terminates on success or opt-out", async () => {
    const instances: FakeWorker[] = [];
    class FakeWorker {
      onmessage: ((event: { data: unknown }) => void) | undefined;
      postMessage = vi.fn();
      terminate = vi.fn();
      constructor() {
        instances.push(this);
      }
    }
    vi.stubGlobal("Worker", FakeWorker);
    try {
      setTelemetryConsent(false);
      expect(await resolvePrivateInstallArea(44.058, -121.315, 30)).toBe(false);
      expect(instances).toHaveLength(0);

      setTelemetryConsent(true);
      const first = resolvePrivateInstallArea(44.058, -121.315, 30);
      expect(instances[0]?.postMessage).toHaveBeenCalledWith([44.058, -121.315, 30]);
      instances[0]?.onmessage?.({ data: "41017" });
      expect(await first).toBe(true);
      expect(instances[0]?.terminate).toHaveBeenCalledOnce();
      expect(privateInstallArea()).toBe("41017");

      const pending = resolvePrivateInstallArea(44.06, -121.31, 30);
      setTelemetryConsent(false);
      expect(await pending).toBe(false);
      expect(instances[1]?.terminate).toHaveBeenCalledOnce();
      setTelemetryConsent(true);
      const malformed = resolvePrivateInstallArea(44.06, -121.31, 30);
      instances[2]?.onmessage?.({ data: [44.06, -121.31] });
      expect(await malformed).toBe(true);
      expect(privateInstallArea()).toBeUndefined();
      expect(instances[2]?.terminate).toHaveBeenCalledOnce();
    } finally {
      setTelemetryConsent(true);
      vi.unstubAllGlobals();
    }
  });
});
