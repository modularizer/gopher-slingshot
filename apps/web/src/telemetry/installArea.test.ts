/** Verify the generated, offline Census boundaries against known public locations. */
import { readFileSync } from "node:fs";
import { gunzipSync } from "node:zlib";
import { surfaceDistanceMeters } from "@gopher/engine";
import { describe, expect, it, vi } from "vitest";
import { privateInstallArea, resolvePrivateInstallArea } from "./installArea";
import { startPrivateHistory } from "./privateHistory";
import { askOwner } from "../feedback/ownerRelay";
import { displacedInstallReading } from "./installAreaDisplacement";
import { findInstallArea } from "./installAreaGeometry";
import { setTelemetryConsent } from "../telemetryConsent";

vi.mock("../feedback/ownerEnvelope", () => ({
  pinnedOwnerConfigured: true,
  ownerKey: () => Promise.resolve({ id: "test" }),
}));
vi.mock("../feedback/ownerRelay", () => ({ askOwner: vi.fn() }));

function required<T>(value: T | undefined): T {
  if (value === undefined) throw new Error("Expected test value");
  return value;
}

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

  it("omits the area if its secret cannot be saved", () => {
    vi.stubGlobal("localStorage", { getItem: () => null, setItem: () => undefined });
    try {
      expect(displacedInstallReading(44.058, -121.315, 30)).toBeUndefined();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it("sends only the locally displaced area's code and omits it after opt out", async () => {
    const instances: FakeWorker[] = [];
    const storage = new Map<string, string>([
      ["gopher-private-install-area-offset-v1", "2147483648:0"],
    ]);
    const localStorage = {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
    };
    const signal = new AbortController();
    vi.useFakeTimers();
    vi.stubGlobal("localStorage", localStorage);
    vi.stubGlobal("navigator", {
      userAgent: "test",
      maxTouchPoints: 0,
      locks: {
        request: (_key: string, retain: () => string | undefined) => Promise.resolve(retain()),
      },
    });
    vi.stubGlobal(
      "window",
      Object.assign(new EventTarget(), {
        setTimeout,
        clearTimeout,
        setInterval,
        clearInterval,
      }),
    );
    vi.stubGlobal(
      "document",
      Object.assign(new EventTarget(), {
        hidden: false,
        querySelector: () => null,
      }),
    );
    vi.stubGlobal("matchMedia", () => ({ matches: false }));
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
      const shifted = required(displacedInstallReading(44.058, -121.315, 30));
      expect(required(instances[0]).postMessage).toHaveBeenCalledExactlyOnceWith(shifted);
      expect(shifted).toEqual(displacedInstallReading(44.058, -121.315, 30));
      expect(
        surfaceDistanceMeters(
          { latitudeDeg: 44.058, longitudeDeg: -121.315, heightMeters: 0 },
          { latitudeDeg: shifted[0], longitudeDeg: shifted[1], heightMeters: 0 },
        ),
      ).toBeGreaterThan(20 * 1609.344);
      const area = findInstallArea(rows, ...shifted);
      expect(area).toBeDefined();
      required(required(instances[0]).onmessage)({ data: area });
      expect(await first).toBe(true);
      expect(required(instances[0]).terminate).toHaveBeenCalledOnce();
      expect(privateInstallArea()).toBe(area);
      required(startPrivateHistory(signal.signal))();
      await vi.advanceTimersByTimeAsync(1);
      expect(askOwner).toHaveBeenCalledOnce();
      const [kind, outbound] = required(vi.mocked(askOwner).mock.calls[0]);
      expect(kind).toBe("history");
      const serialized = JSON.stringify(outbound);
      expect(serialized).toContain('"usArea":' + JSON.stringify(area));
      for (const coordinate of [44.058, -121.315, shifted[0], shifted[1]].filter(
        (n) => n !== -121.315,
      )) {
        expect(serialized).not.toContain(coordinate.toString());
      }
      expect(serialized).not.toContain("2147483648:0");

      for (let index = 0; index < 1_000; index++) {
        expect(await resolvePrivateInstallArea(44.058 + index * 0.000001, -121.315, 40)).toBe(
          false,
        );
      }
      expect(await resolvePrivateInstallArea(40.779, -73.97, 30)).toBe(false);
      expect(await resolvePrivateInstallArea(44.058, -121.315, 30)).toBe(false);
      expect(instances).toHaveLength(1);
      setTelemetryConsent(false);
      expect(privateInstallArea()).toBeUndefined();
      setTelemetryConsent(true);
      expect(await resolvePrivateInstallArea(61.218, -149.901, 30)).toBe(true);
      expect(privateInstallArea()).toBe(area);
      expect(instances).toHaveLength(1);

      vi.resetModules();
      const nextTab = await import("./installArea");
      expect(await nextTab.resolvePrivateInstallArea(40.779, -73.97, 30)).toBe(true);
      expect(nextTab.privateInstallArea()).toBe(area);
      expect(instances).toHaveLength(1);

      setTelemetryConsent(false);
      storage.delete("gopher-private-obfuscated-install-area-v1");
      setTelemetryConsent(true);
      const pending = resolvePrivateInstallArea(44.06, -121.31, 30);
      setTelemetryConsent(false);
      expect(await pending).toBe(false);
      expect(required(instances[1]).terminate).toHaveBeenCalledOnce();
      setTelemetryConsent(true);
      const malformed = resolvePrivateInstallArea(44.06, -121.31, 30);
      required(required(instances[2]).onmessage)({ data: [44.06, -121.31] });
      expect(await malformed).toBe(false);
      expect(privateInstallArea()).toBeUndefined();
      expect(required(instances[2]).terminate).toHaveBeenCalledOnce();
    } finally {
      signal.abort();
      setTelemetryConsent(true);
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  });
});
