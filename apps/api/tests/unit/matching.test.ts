import { describe, expect, it } from "vitest";
import { Prisma } from "@prisma/client";
import { MATCH_WEIGHTS, scoreTutorForCircular } from "../../src/modules/matching/service.js";
import { effectivePermissions, OWNER_ONLY_PERMISSIONS, PERMISSIONS } from "../../src/modules/auth/permissions.js";

const circular = {
  subjects: ["Mathematics", "Physics"],
  classLevel: "SSC",
  curriculum: "BANGLA_MEDIUM",
  teachingMode: "HOME",
  division: "Dhaka",
  district: "Dhaka",
  salaryAmount: new Prisma.Decimal("8000.00"),
  daysPerWeek: 2,
  tutorPreferences: { minimumExperienceYears: 1 },
};

const tutor = {
  preferredSubjects: ["Mathematics", "Physics"],
  preferredClasses: ["SSC"],
  curricula: ["BANGLA_MEDIUM"],
  teachingModes: ["HOME"],
  preferredAreas: [{ division: "Dhaka", district: "Dhaka" }],
  availability: { Sunday: ["10:00-12:00"], Tuesday: ["18:00-20:00"] },
  expectedSalary: new Prisma.Decimal("8000.00"),
  experienceYears: 3,
  verificationStatus: "VERIFIED",
};

describe("matching engine", () => {
  it("is deterministic", () => {
    const first = scoreTutorForCircular(circular, tutor);
    const second = scoreTutorForCircular(circular, tutor);
    expect(first.score).toBe(second.score);
    expect(first.reasons).toEqual(second.reasons);
  });

  it("scores a strong match close to the maximum", () => {
    const result = scoreTutorForCircular(circular, tutor);
    expect(result.score).toBeGreaterThan(90);
    expect(result.score).toBeLessThanOrEqual(100);
  });

  it("explains every point with a reason", () => {
    const result = scoreTutorForCircular(circular, tutor);
    expect(result.reasons).toHaveLength(8);
    for (const reason of result.reasons) {
      expect(reason.points).toBeGreaterThanOrEqual(0);
      expect(reason.max).toBeGreaterThan(0);
      expect(reason.detail.length).toBeGreaterThan(0);
      expect(reason.labelBn.length).toBeGreaterThan(0);
    }
  });

  it("never exceeds the documented weights", () => {
    const result = scoreTutorForCircular(circular, tutor);
    const total = result.reasons.reduce((sum, reason) => sum + reason.max, 0);
    expect(total).toBe(Object.values(MATCH_WEIGHTS).reduce((sum, weight) => sum + weight, 0));
  });

  it("gives a lower score to a tutor without matching subjects", () => {
    const weak = { ...tutor, preferredSubjects: ["Biology"], preferredClasses: ["University"], curricula: [] };
    const strong = scoreTutorForCircular(circular, tutor);
    const poor = scoreTutorForCircular(circular, weak);
    expect(poor.score).toBeLessThan(strong.score);
  });

  it("does not punish a tutor who has not listed a preferred area", () => {
    const noArea = { ...tutor, preferredAreas: [] };
    const result = scoreTutorForCircular(circular, noArea);
    const location = result.reasons.find((reason) => reason.key === "location");
    expect(location?.points).toBeGreaterThan(0);
  });

  it("scores a tutor from another district lower on location", () => {
    const elsewhere = { ...tutor, preferredAreas: [{ division: "Chattogram", district: "Chattogram" }] };
    const result = scoreTutorForCircular(circular, elsewhere);
    const location = result.reasons.find((reason) => reason.key === "location");
    expect(location?.points).toBe(0);
  });

  it("reduces the score when the expected salary is above the offer", () => {
    const expensive = { ...tutor, expectedSalary: new Prisma.Decimal("16000") };
    const result = scoreTutorForCircular(circular, expensive);
    const budget = result.reasons.find((reason) => reason.key === "budget");
    expect(budget?.points).toBeLessThan(MATCH_WEIGHTS.budget);
  });
});

describe("permission decisions", () => {
  it("gives an owner every agency permission", () => {
    const permissions = effectivePermissions("AGENCY_OWNER", []);
    expect(permissions.has(PERMISSIONS.circularPublish)).toBe(true);
    expect(permissions.has(PERMISSIONS.staffManage)).toBe(true);
    expect(permissions.has(PERMISSIONS.feeRecordPayment)).toBe(true);
  });

  it("does not give a platform administrator agency permissions", () => {
    const permissions = effectivePermissions("PLATFORM_ADMIN", []);
    expect(permissions.has(PERMISSIONS.circularPublish)).toBe(false);
    expect(permissions.has(PERMISSIONS.platformTenantsWrite)).toBe(true);
  });

  it("keeps staff on a small default set", () => {
    const permissions = effectivePermissions("AGENCY_STAFF", []);
    expect(permissions.has(PERMISSIONS.circularRead)).toBe(true);
    expect(permissions.has(PERMISSIONS.staffManage)).toBe(false);
    expect(permissions.has(PERMISSIONS.feeRecordPayment)).toBe(false);
  });

  it("lets an owner grant extra permissions to staff", () => {
    const permissions = effectivePermissions("AGENCY_STAFF", ["placement.create"]);
    expect(permissions.has("placement.create")).toBe(true);
  });

  it("never lets a staff grant reach an owner only permission", () => {
    for (const permission of OWNER_ONLY_PERMISSIONS) {
      const permissions = effectivePermissions("AGENCY_STAFF", [permission]);
      expect(permissions.has(permission)).toBe(false);
    }
  });

  it("ignores permissions that do not exist", () => {
    const permissions = effectivePermissions("AGENCY_STAFF", ["not.a.permission"]);
    expect(permissions.has("not.a.permission")).toBe(false);
  });
});
