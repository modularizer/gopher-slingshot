/** Tab state still works in memory when storage reads or writes throw. */
import { describe, expect, it } from "vitest";
import { tabStorageWithFallback } from "./tabStorage";

describe("tab storage fallback", () => {
  it("tolerates even accessing the storage object being denied", () => {
    const storage = tabStorageWithFallback(() => {
      throw new DOMException("Storage blocked", "SecurityError");
    });
    expect(storage.getItem("peer")).toBeNull();
    storage.setItem("peer", "player");
    expect(storage.getItem("peer")).toBe("player");
    storage.removeItem("peer");
    expect(storage.getItem("peer")).toBeNull();
  });

  it("prefers recent in-memory changes over a stale disk value after quota errors", () => {
    const storage = tabStorageWithFallback(() => ({
      getItem: () => "old shot",
      setItem: () => {
        throw new DOMException("Storage full", "QuotaExceededError");
      },
      removeItem: () => {
        throw new DOMException("Storage blocked", "SecurityError");
      },
    }));
    storage.setItem("aim", "new shot");
    expect(storage.getItem("aim")).toBe("new shot");
    storage.removeItem("aim");
    expect(storage.getItem("aim")).toBeNull();
  });
});
