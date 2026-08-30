export type ValuationInputs = {
  invoiceValue: number | null;
  enteredValue: number | null;
  assists: number | null;
  packing: number | null;
  royalties: number | null;
  relatedParty: string | null;
  valuationMethod: string | null;
  valuationNotes?: string | null;
};

export type ValuationResult = {
  status: "complete" | "incomplete";
  missing: string[];
  warnings: string[];
};

function hasNumber(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function answeredYN(v: string | null | undefined): boolean {
  if (!v) return false;
  return /^(y|n|yes|no|true|false)$/i.test(v.trim());
}

export function isRelatedPartyYes(v: string | null | undefined): boolean {
  if (!v) return false;
  return /^(y|yes|true|1)$/i.test(v.trim());
}

export function checkValuation(input: ValuationInputs): ValuationResult {
  const missing: string[] = [];
  const warnings: string[] = [];

  if (!hasNumber(input.enteredValue) && !hasNumber(input.invoiceValue)) {
    missing.push("entered_or_invoice_value");
  }
  if (!answeredYN(input.relatedParty)) {
    missing.push("related_party");
  }
  if (isRelatedPartyYes(input.relatedParty)) {
    const method = (input.valuationMethod || input.valuationNotes || "").trim();
    if (!method) missing.push("related_party_method");
    if (!hasNumber(input.assists)) missing.push("assists");
    if (!hasNumber(input.royalties)) missing.push("royalties");
  } else {
    if (!hasNumber(input.assists)) warnings.push("assists_missing");
    if (!hasNumber(input.royalties)) warnings.push("royalties_missing");
  }

  return {
    status: missing.length === 0 ? "complete" : "incomplete",
    missing,
    warnings,
  };
}
