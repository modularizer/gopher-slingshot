/** A refused location request surfaces as a typed error with a short message, never a long one. */
import { afterEach, describe, expect, it, vi } from "vitest";
import { LocationDeniedError, readDeviceOrigin } from "./deviceOrigin";

function stubGeolocation(code: number): void {
  vi.stubGlobal("navigator", {
    geolocation: {
      getCurrentPosition: (_: unknown, fail: (error: { code: number }) => void) => {
        fail({ code });
      },
    },
  });
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("readDeviceOrigin refusal", () => {
  it("rejects code 1 with LocationDeniedError and the short message", async () => {
    stubGeolocation(1);
    const error = await readDeviceOrigin().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(LocationDeniedError);
    expect(error).toMatchObject({ message: "Location denied" });
  });

  it("keeps other failures as ordinary errors", async () => {
    stubGeolocation(2);
    const error = await readDeviceOrigin().catch((caught: unknown) => caught);
    expect(error).toBeInstanceOf(Error);
    expect(error).not.toBeInstanceOf(LocationDeniedError);
  });
});
