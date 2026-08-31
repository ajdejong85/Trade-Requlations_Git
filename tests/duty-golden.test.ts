import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import test from "node:test";
import { goldenDuty, roundMoney } from "../src/lib/duty";
import { loadSnapshot, lookupHts, parseAdValoremRate } from "../src/lib/hts";

type Case = {
  id: string;
  hts: string;
  edition: string;
  jurisdiction: string;
  dutiableValue: number;
  expectedBookRate: number;
  expectedDuty: number;
};

const cases = JSON.parse(
  readFileSync(path.join(process.cwd(), "samples", "duty-cases.json"), "utf8"),
) as Case[];

test("golden duty cases match bundled tariff book rates", () => {
  const snapshot = loadSnapshot();
  assert.ok(cases.length >= 3, "need at least 3 golden cases");
  for (const c of cases) {
    const rec = lookupHts(snapshot, c.hts, c.edition, c.jurisdiction);
    assert.ok(rec, `${c.id}: HTS ${c.hts} missing from snapshot edition ${c.edition}`);
    const bookRate = parseAdValoremRate(rec!.generalRate);
    assert.equal(bookRate, c.expectedBookRate, `${c.id}: book rate`);
    const { expectedDuty } = goldenDuty(c.dutiableValue, bookRate!);
    assert.equal(expectedDuty, c.expectedDuty, `${c.id}: duty`);
    assert.equal(roundMoney(c.dutiableValue * c.expectedBookRate), c.expectedDuty);
  }
});
