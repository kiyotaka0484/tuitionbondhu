import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import {
  add,
  calculateAgencyFee,
  money,
  percentageOf,
  subtract,
  toMoneyString,
  toNumber,
} from "../../src/lib/money.js";

describe("money helpers", () => {
  it("keeps two decimal places without binary floating point drift", () => {
    expect(toMoneyString(0.1 + 0.2)).toBe("0.30");
    expect(toMoneyString("19.99")).toBe("19.99");
    expect(toMoneyString(new Prisma.Decimal("1234.567"))).toBe("1234.57");
  });

  it("adds and subtracts exactly", () => {
    expect(toMoneyString(add("0.1", "0.2"))).toBe("0.30");
    expect(toMoneyString(subtract("100.00", "19.99"))).toBe("80.01");
  });

  it("calculates percentages with half up rounding", () => {
    expect(toMoneyString(percentageOf(8000, 8))).toBe("640.00");
    expect(toMoneyString(percentageOf("1234.56", "5"))).toBe("61.73");
    expect(toMoneyString(percentageOf(999, "7.5"))).toBe("74.93");
  });

  it("treats a missing amount as zero", () => {
    expect(toNumber(null)).toBe(0);
    expect(toMoneyString(undefined)).toBe("0.00");
  });

  it("does not lose precision on large values", () => {
    expect(toMoneyString(money("99999999.99"))).toBe("99999999.99");
  });
});

describe("agency fee calculation", () => {
  it("applies a fixed fee rule", () => {
    const result = calculateAgencyFee(
      { version: 1, rules: [{ type: "FIXED", amount: 2500, label: "Media fee" }] },
      9000,
    );
    expect(result.total).toBe("2500.00");
    expect(result.policyVersion).toBe(1);
    expect(result.lines[0].label).toBe("Media fee");
  });

  it("applies a percentage rule on the agreed salary", () => {
    const result = calculateAgencyFee({ version: 2, rules: [{ type: "PERCENTAGE", percent: 8 }] }, 15000);
    expect(result.total).toBe("1200.00");
    expect(result.policyVersion).toBe(2);
  });

  it("sums several rules", () => {
    const result = calculateAgencyFee(
      { version: 1, rules: [{ type: "FIXED", amount: 1000 }, { type: "PERCENTAGE", percent: 5 }] },
      10000,
    );
    expect(result.total).toBe("1500.00");
    expect(result.lines).toHaveLength(2);
  });

  it("skips a first-placement-only rule for later placements", () => {
    const policy = {
      version: 1,
      rules: [{ type: "FIXED", amount: 500, appliesTo: "FIRST_PLACEMENT_ONLY" as const }],
    };
    expect(calculateAgencyFee(policy, 8000, { firstPlacement: true }).total).toBe("500.00");
    expect(calculateAgencyFee(policy, 8000, { firstPlacement: false }).total).toBe("0.00");
  });

  it("never produces a negative fee", () => {
    const result = calculateAgencyFee({ version: 1, rules: [{ type: "FIXED", amount: -500 }] }, 8000);
    expect(result.total).toBe("0.00");
  });

  it("returns a zero fee when the agency has no policy", () => {
    const result = calculateAgencyFee(null, 8000);
    expect(result.total).toBe("0.00");
    expect(result.policyVersion).toBe(1);
  });

  it("carries the disclosure text through", () => {
    const result = calculateAgencyFee(
      { version: 3, rules: [{ type: "FIXED", amount: 100 }], disclaimer: "Disclosed before commitment" },
      5000,
    );
    expect(result.disclaimer).toBe("Disclosed before commitment");
    expect(result.policyVersion).toBe(3);
  });
});
