import { parseAdValoremRate } from "./hts";

export type DutyInputs = {
  invoiceValue: number | null;
  enteredValue: number | null;
  assists: number | null;
  packing: number | null;
  royalties: number | null;
  dutyAmount: number | null;
  dutyRateUsed: number | null;
  generalRateRaw: string | null;
  specialRateRaw?: string | null;
  spi?: string | null;
};

export type DutiableResult = {
  value: number | null;
  source: "computed" | "entered" | "invoice" | "insufficient";
  label: "estimated" | "file" | "insufficient";
  components: { invoice?: number; assists?: number; packing?: number; royalties?: number };
};

export type DutyResult = {
  dutiable: DutiableResult;
  bookRate: number | null;
  specialRate: number | null;
  estimatedDuty: number | null;
  fileDuty: number | null;
  rateMismatch: boolean;
  cashImpact: number | null;
  preferenceSaving: number | null;
};

function hasNumber(v: number | null | undefined): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

export function computeDutiableValue(input: DutyInputs): DutiableResult {
  const addonsExist =
    hasNumber(input.assists) || hasNumber(input.packing) || hasNumber(input.royalties);

  if (hasNumber(input.invoiceValue) && addonsExist) {
    const assists = hasNumber(input.assists) ? input.assists : 0;
    const packing = hasNumber(input.packing) ? input.packing : 0;
    const royalties = hasNumber(input.royalties) ? input.royalties : 0;
    return {
      value: roundMoney(input.invoiceValue + assists + packing + royalties),
      source: "computed",
      label: "estimated",
      components: {
        invoice: input.invoiceValue,
        assists: hasNumber(input.assists) ? input.assists : undefined,
        packing: hasNumber(input.packing) ? input.packing : undefined,
        royalties: hasNumber(input.royalties) ? input.royalties : undefined,
      },
    };
  }

  if (hasNumber(input.enteredValue)) {
    return {
      value: roundMoney(input.enteredValue),
      source: "entered",
      label: "file",
      components: {},
    };
  }

  if (hasNumber(input.invoiceValue)) {
    return {
      value: roundMoney(input.invoiceValue),
      source: "invoice",
      label: "file",
      components: { invoice: input.invoiceValue },
    };
  }

  return { value: null, source: "insufficient", label: "insufficient", components: {} };
}

export function computeDuty(input: DutyInputs): DutyResult {
  const dutiable = computeDutiableValue(input);
  const bookRate = parseAdValoremRate(input.generalRateRaw);
  const specialRate = parseAdValoremRate(input.specialRateRaw ?? null);
  const estimatedDuty =
    dutiable.value != null && bookRate != null ? roundMoney(dutiable.value * bookRate) : null;
  const fileDuty = hasNumber(input.dutyAmount) ? roundMoney(input.dutyAmount) : null;

  let rateMismatch = false;
  if (bookRate != null && hasNumber(input.dutyRateUsed)) {
    rateMismatch = Math.abs(bookRate - input.dutyRateUsed) > 0.0005;
  } else if (estimatedDuty != null && fileDuty != null) {
    rateMismatch = Math.abs(estimatedDuty - fileDuty) > 0.5;
  }

  const cashImpact =
    estimatedDuty != null && fileDuty != null ? roundMoney(Math.abs(fileDuty - estimatedDuty)) : null;

  let preferenceSaving: number | null = null;
  if (input.spi && input.spi.trim() && dutiable.value != null && bookRate != null && specialRate != null) {
    const generalDuty = dutiable.value * bookRate;
    const specialDuty = dutiable.value * specialRate;
    preferenceSaving = roundMoney(generalDuty - specialDuty);
  }

  return {
    dutiable,
    bookRate,
    specialRate,
    estimatedDuty,
    fileDuty,
    rateMismatch,
    cashImpact,
    preferenceSaving,
  };
}

export function residualExposure(estimatedDuty: number | null, dutyPaid: number | null): number {
  if (estimatedDuty == null || dutyPaid == null) return 0;
  const delta = estimatedDuty - dutyPaid;
  return delta > 0 ? roundMoney(delta) : 0;
}

export function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

export function goldenDuty(
  dutiableValue: number,
  bookRate: number,
): { expectedDuty: number } {
  return { expectedDuty: roundMoney(dutiableValue * bookRate) };
}
