/** Take fixed recovery page counts once, never forwarding arbitrary storage content. */
import { expect, it } from "vitest";
import { takeRecoveryCounts } from "./recoveryCounts";

it("drains only bounded recovery counts from this tab", () => {
  const values = new Map([
    ["gopher-recovery-count-v1:update-check", "2"],
    ["gopher-recovery-count-v1:recovery-diagnostics", "999"],
    ["gopher-recovery-count-v1:private", "1"],
  ]);
  const store = {
    getItem: (key: string) => values.get(key) ?? null,
    removeItem: (key: string) => {
      values.delete(key);
    },
  };
  expect(takeRecoveryCounts(store)).toEqual(["feature.update-check", "feature.update-check"]);
  expect(takeRecoveryCounts(store)).toEqual([]);
  expect([...values.keys()]).toEqual(["gopher-recovery-count-v1:private"]);
});
