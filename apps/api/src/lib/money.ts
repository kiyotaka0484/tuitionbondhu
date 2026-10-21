import { Prisma } from "@prisma/client";

/**
 * Money helpers.
 *
 * Amounts are stored as Decimal(12,2). Every arithmetic operation goes
 * through Prisma.Decimal so no binary floating point rounding can creep in.
 * Amounts are handed to the client as strings to preserve the exact value.
 */
export type Money = Prisma.Decimal;

export const money = (value: Prisma.Decimal | string | number): Prisma.Decimal =>
  new Prisma.Decimal(value);

export const ZERO = new Prisma.Decimal(0);

export function add(a: Prisma.Decimal | string | number, b: Prisma.Decimal | string | number): Prisma.Decimal {
  return money(a).plus(money(b));
}

export function subtract(
  a: Prisma.Decimal | string | number,
  b: Prisma.Decimal | string | number,
): Prisma.Decimal {
  return money(a).minus(money(b));
}

export function multiply(
  a: Prisma.Decimal | string | number,
  b: Prisma.Decimal | string | number,
): Prisma.Decimal {
  return money(a).times(money(b));
}

/** Percentage of an amount, rounded to two decimal places (banker-safe via HALF_UP). */
export function percentageOf(
  amount: Prisma.Decimal | string | number,
  percent: Prisma.Decimal | string | number,
): Prisma.Decimal {
  return money(amount).times(money(percent)).div(100).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP);
}

export function toMoneyString(value: Prisma.Decimal | string | number | null | undefined): string {
  if (value === null || value === undefined) return "0.00";
  return money(value).toDecimalPlaces(2, Prisma.Decimal.ROUND_HALF_UP).toFixed(2);
}

export function toNumber(value: Prisma.Decimal | string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  return money(value).toNumber();
}

/**
 * Applies a tenant fee policy to an agreed salary.
 *
 * The policy is intentionally data driven and versioned: each agency defines
 * its own rules and the version that was shown to the parties is recorded on
 * the fee row.
 */
export type FeePolicy = {
  version?: number;
  rules?: Array<{
    type: "FIXED" | "PERCENTAGE" | "ONE_TIME" | "MANUAL";
    amount?: number | string;
    percent?: number | string;
    label?: string;
    appliesTo?: "EVERY_PLACEMENT" | "FIRST_PLACEMENT_ONLY";
  }>;
  disclaimer?: string;
};

export type FeeBreakdown = {
  total: string;
  lines: Array<{ label: string; type: string; amount: string }>;
  policyVersion: number;
  disclaimer?: string;
};

export function calculateAgencyFee(
  policy: FeePolicy | null | undefined,
  agreedSalary: Prisma.Decimal | string | number,
  options: { firstPlacement?: boolean } = {},
): FeeBreakdown {
  const version = policy?.version ?? 1;
  const lines: FeeBreakdown["lines"] = [];
  let total = ZERO;

  const rules = policy?.rules ?? [];
  for (const rule of rules) {
    if (rule.appliesTo === "FIRST_PLACEMENT_ONLY" && options.firstPlacement === false) continue;

    let amount: Prisma.Decimal;
    switch (rule.type) {
      case "PERCENTAGE": {
        const percent = new Prisma.Decimal(rule.percent ?? 0);
        amount = percentageOf(agreedSalary, percent);
        break;
      }
      case "FIXED":
      case "ONE_TIME":
      case "MANUAL":
      default:
        amount = money(rule.amount ?? 0);
        break;
    }
    if (amount.isNegative()) amount = ZERO;
    total = total.plus(amount);
    lines.push({
      label: rule.label ?? defaultRuleLabel(rule.type),
      type: rule.type,
      amount: toMoneyString(amount),
    });
  }

  return {
    total: toMoneyString(total),
    lines,
    policyVersion: version,
    disclaimer: policy?.disclaimer,
  };
}

function defaultRuleLabel(type: string): string {
  switch (type) {
    case "PERCENTAGE":
      return "Percentage of agreed salary";
    case "FIXED":
      return "Fixed media fee";
    case "ONE_TIME":
      return "One-time onboarding fee";
    default:
      return "Manually agreed fee";
  }
}
