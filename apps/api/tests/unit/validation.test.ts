import { describe, expect, it } from "vitest";
import { z } from "zod";
import {
  bangladeshPhone,
  email,
  hexColor,
  locale,
  password,
  slug,
} from "../../src/validation/common.js";
import { scoreTutorForCircular } from "../../src/modules/matching/service.js";

describe("Bangladesh phone validation", () => {
  it("accepts the formats people actually write", () => {
    for (const value of ["01712345678", "+8801712345678", "8801712345678", "01712-345678"]) {
      const result = bangladeshPhone.safeParse(value);
      expect(result.success, value).toBe(true);
    }
  });

  it("normalises to the local format", () => {
    expect(bangladeshPhone.parse("+8801712345678")).toBe("01712345678");
    expect(bangladeshPhone.parse("8801712345678")).toBe("01712345678");
    expect(bangladeshPhone.parse("01712345678")).toBe("01712345678");
  });

  it("rejects a landline or a short number", () => {
    expect(bangladeshPhone.safeParse("0171234567").success).toBe(false);
    expect(bangladeshPhone.safeParse("0421234567").success).toBe(false);
  });

  it("rejects letters and other characters", () => {
    expect(bangladeshPhone.safeParse("0171234567a").success).toBe(false);
    expect(bangladeshPhone.safeParse("01712+345678").success).toBe(false);
    expect(bangladeshPhone.safeParse("0171234567890123").success).toBe(false);
  });

  it("allows spaces and dashes as separators", () => {
    expect(bangladeshPhone.safeParse("01712 345678").success).toBe(true);
    expect(bangladeshPhone.safeParse("01712-345678").success).toBe(true);
  });
});

describe("email validation", () => {
  it("lower cases the address", () => {
    expect(email.parse("Tutor@Example.COM")).toBe("tutor@example.com");
  });

  it("rejects an address without a domain", () => {
    expect(email.safeParse("tutor@").success).toBe(false);
    expect(email.safeParse("tutor").success).toBe(false);
  });
});

describe("password rules", () => {
  it("requires at least eight characters with a letter and a number", () => {
    expect(password.safeParse("Passw0rd").success).toBe(true);
    expect(password.safeParse("short1").success).toBe(false);
    expect(password.safeParse("passwordonly").success).toBe(false);
    expect(password.safeParse("12345678").success).toBe(false);
  });
});

describe("colour and slug validation", () => {
  it("accepts a six digit hex colour", () => {
    expect(hexColor.safeParse("#0f766e").success).toBe(true);
    expect(hexColor.safeParse("0f766e").success).toBe(false);
    expect(hexColor.safeParse("#0f76").success).toBe(false);
  });

  it("accepts a lower case slug", () => {
    expect(slug.parse("my-agency-1")).toBe("my-agency-1");
    expect(slug.safeParse("My Agency").success).toBe(false);
    expect(slug.safeParse("-agency").success).toBe(false);
  });
});

describe("locale validation", () => {
  it("only allows English and Bangla", () => {
    expect(locale.safeParse("en").success).toBe(true);
    expect(locale.safeParse("bn").success).toBe(true);
    expect(locale.safeParse("fr").success).toBe(false);
  });
});

describe("match score bounds", () => {
  it("never goes below zero or above one hundred", () => {
    const result = scoreTutorForCircular(
      {
        subjects: ["Mathematics"],
        classLevel: "SSC",
        curriculum: "BANGLA_MEDIUM",
        teachingMode: "HOME",
        division: "Dhaka",
        district: "Dhaka",
        salaryAmount: 1000,
        daysPerWeek: 3,
        tutorPreferences: { minimumExperienceYears: 10 },
      },
      {
        preferredSubjects: [],
        preferredClasses: [],
        curricula: [],
        teachingModes: [],
        preferredAreas: [],
        availability: {},
        expectedSalary: null,
        experienceYears: 0,
        verificationStatus: "NOT_VERIFIED",
      },
    );
    expect(result.score).toBeGreaterThanOrEqual(0);
    expect(result.score).toBeLessThanOrEqual(100);
  });
});

describe("zod usage", () => {
  it("reports the failing path", () => {
    const schema = z.object({ email: z.string().email() });
    const result = schema.safeParse({ email: "nope" });
    expect(result.success).toBe(false);
    if (!result.success) expect(result.error.issues[0].path).toEqual(["email"]);
  });
});
