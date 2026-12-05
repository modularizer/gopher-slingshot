/** Test replay photo search scale and provider preference. */
import assert from "node:assert/strict";
import test from "node:test";
import {
  arrivalSearchRadius,
  googleIsWorthSwitching,
} from "../apps/web/src/photoProviderChoice.mjs";

test("arrival radius scales with a 1% range and 1° bearing allowance", () => {
  assert.equal(arrivalSearchRadius(0), 0);
  assert.equal(arrivalSearchRadius(100), 3);
  assert.equal(arrivalSearchRadius(10_000), 202);
  assert.equal(arrivalSearchRadius(1_000_000), 20_115);
  assert.equal(arrivalSearchRadius(Infinity), 0);
});

test("Google imagery needs a meaningful improvement and must be in range", () => {
  assert.equal(googleIsWorthSwitching(100, 70, 250), true);
  assert.equal(googleIsWorthSwitching(100, 80, 250), false);
  assert.equal(googleIsWorthSwitching(20, 8, 250), false);
  assert.equal(googleIsWorthSwitching(null, 400, 500), true);
  assert.equal(googleIsWorthSwitching(null, 501, 500), false);
  assert.equal(googleIsWorthSwitching(null, NaN, 500), false);
});
