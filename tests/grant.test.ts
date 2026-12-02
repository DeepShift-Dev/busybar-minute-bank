// The values of the Minutes lists (src/grant.ts). Run: npm test
import assert from "node:assert/strict";
import { test } from "node:test";
import { readMinutes } from "../src/grant.ts";

test("Add gives minutes and Take takes them away", () => {
  assert.equal(readMinutes("15"), 15);
  assert.equal(readMinutes("60"), 60);
  assert.equal(readMinutes("-10"), -10);
});

test("None, and anything a list does not offer, asks for nothing", () => {
  assert.equal(readMinutes("0"), null);
  assert.equal(readMinutes(""), null);
  assert.equal(readMinutes("lots"), null);
  assert.equal(readMinutes("15 min"), null);
});

test("never more than a bank can hold", () => {
  assert.equal(readMinutes("99999"), 600);
});
