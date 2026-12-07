/** Runtime diagnostics do not include exception text or user-controlled URLs. */
import { describe, expect, it } from "vitest";
import { runtimeFailureCode } from "./runtimeFailureTelemetry";

describe("private runtime failure classification", () => {
  it("distinguishes security, storage, network and JS failures by safe class only", () => {
    expect(runtimeFailureCode(new DOMException("camera", "NotAllowedError"))).toBe(
      "diagnostic.runtime-security",
    );
    expect(runtimeFailureCode(new DOMException("storage path", "QuotaExceededError"))).toBe(
      "diagnostic.runtime-storage",
    );
    expect(
      runtimeFailureCode(new DOMException("https://example.invalid/private-room", "NetworkError")),
    ).toBe("diagnostic.runtime-network");
    expect(runtimeFailureCode(new TypeError("private value"))).toBe("diagnostic.runtime-type");
    expect(runtimeFailureCode("room invite")).toBe("diagnostic.runtime-other");
  });
});
