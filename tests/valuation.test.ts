import assert from "node:assert/strict";
import test from "node:test";
import { computeDutiableValue } from "../src/lib/duty";
import { checkValuation } from "../src/lib/valuation";
import { checkOrigin } from "../src/lib/origin";

test("dutiable value prefers computed add-ons and never silently mixes", () => {
  const computed = computeDutiableValue({
    invoiceValue: 100,
    enteredValue: 999,
    assists: 10,
    packing: 5,
    royalties: 2,
    dutyAmount: null,
    dutyRateUsed: null,
    generalRateRaw: "5.3%",
  });
  assert.equal(computed.source, "computed");
  assert.equal(computed.value, 117);

  const entered = computeDutiableValue({
    invoiceValue: null,
    enteredValue: 50,
    assists: null,
    packing: null,
    royalties: null,
    dutyAmount: null,
    dutyRateUsed: null,
    generalRateRaw: null,
  });
  assert.equal(entered.source, "entered");
  assert.equal(entered.value, 50);

  const missing = computeDutiableValue({
    invoiceValue: null,
    enteredValue: null,
    assists: 1,
    packing: null,
    royalties: null,
    dutyAmount: null,
    dutyRateUsed: null,
    generalRateRaw: null,
  });
  assert.equal(missing.source, "insufficient");
});

test("related-party valuation is incomplete without a method", () => {
  const incomplete = checkValuation({
    invoiceValue: 100,
    enteredValue: 100,
    assists: null,
    packing: null,
    royalties: null,
    relatedParty: "Y",
    valuationMethod: null,
  });
  assert.equal(incomplete.status, "incomplete");
  assert.ok(incomplete.missing.includes("related_party_method"));

  const complete = checkValuation({
    invoiceValue: 100,
    enteredValue: 100,
    assists: 0,
    packing: 0,
    royalties: 0,
    relatedParty: "N",
    valuationMethod: null,
  });
  assert.equal(complete.status, "complete");
  assert.ok(complete.warnings.includes("assists_missing") === false);
});

test("SPI without origin or evidence fails", () => {
  const noOrigin = checkOrigin({
    spi: "S",
    originCountry: null,
    supplierDeclarationPresent: false,
    cooPresent: false,
  });
  assert.ok(noOrigin.fails.includes("origin_missing"));
  assert.ok(noOrigin.fails.includes("fta_claim_without_evidence"));

  const qualified = checkOrigin({
    spi: "S",
    originCountry: "MX",
    supplierDeclarationPresent: false,
    cooPresent: true,
  });
  assert.equal(qualified.result, "qualified");
  assert.equal(qualified.fails.length, 0);
});
