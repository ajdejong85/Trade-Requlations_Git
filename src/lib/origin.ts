export type OriginInputs = {
  spi: string | null;
  originCountry: string | null;
  supplierDeclarationPresent: boolean;
  cooPresent: boolean;
};

export type OriginResult = {
  result: "qualified" | "not" | "unknown";
  fails: Array<"origin_missing" | "fta_claim_without_evidence">;
  program: string | null;
};

export function hasSpi(spi: string | null | undefined): boolean {
  return Boolean(spi && spi.trim() && !/^(n\/a|na|none|-)$/i.test(spi.trim()));
}

export function checkOrigin(input: OriginInputs): OriginResult {
  const spi = hasSpi(input.spi);
  const origin = Boolean(input.originCountry && input.originCountry.trim());
  const evidence = input.supplierDeclarationPresent || input.cooPresent;
  const fails: OriginResult["fails"] = [];

  if (spi && !origin) fails.push("origin_missing");
  if (!spi && !origin) fails.push("origin_missing");
  if (spi && !evidence) fails.push("fta_claim_without_evidence");

  let result: OriginResult["result"] = "unknown";
  if (spi && origin && evidence) result = "qualified";
  else if (spi && origin && !evidence) result = "unknown";
  else if (spi && !origin) result = "not";
  else result = "unknown";

  return {
    result,
    fails,
    program: spi ? input.spi!.trim() : null,
  };
}
