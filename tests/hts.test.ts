import assert from "node:assert/strict";
import test from "node:test";
import { loadSnapshot, normalizeHts, validateHtsCode } from "../src/lib/hts";

test("normalize strips punctuation", () => {
  assert.equal(normalizeHts("6109.10.0012"), "6109100012");
});

test("validates against edition in force on entry date, not latest-only", () => {
  const snapshot = loadSnapshot();
  const ok = validateHtsCode(snapshot, "6109.10.0012", new Date("2026-07-15"));
  assert.equal(ok.status, "valid");
  assert.equal(ok.bookRate, 0.165);

  const truncated = validateHtsCode(snapshot, "6109", new Date("2026-07-15"));
  assert.equal(truncated.status, "truncated");

  const replaced = validateHtsCode(snapshot, "8517.12.0020", new Date("2026-07-15"));
  assert.equal(replaced.status, "replaced");

  const badSuffix = validateHtsCode(snapshot, "6109100099", new Date("2026-07-15"));
  assert.equal(badSuffix.status, "bad_suffix");
});
