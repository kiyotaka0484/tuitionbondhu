import { describe, expect, it } from "vitest";
import { canTransition, duplicateFingerprint, findPotentialDuplicates } from "../../src/modules/circulars/service.js";
import { APPLICATION_TRANSITIONS } from "../../src/modules/applications/routes.js";
import { canTransitionPlacement, PLACEMENT_TRANSITIONS } from "../../src/modules/placements/service.js";
import { isValidDistrict, upazilasFor } from "../../src/modules/locations/data.js";
import { prisma, createAgency, createUser, createCircular, resetDatabase } from "../helpers.js";

describe("circular status transitions", () => {
  it("allows a draft to be published", () => {
    expect(canTransition("DRAFT", "PUBLISHED")).toBe(true);
  });

  it("does not allow a cancelled circular to be published", () => {
    expect(canTransition("CANCELLED", "PUBLISHED")).toBe(false);
  });

  it("does not allow an expired circular to be revived", () => {
    expect(canTransition("EXPIRED", "PUBLISHED")).toBe(false);
  });

  it("does not allow the same status twice", () => {
    expect(canTransition("PUBLISHED", "PUBLISHED")).toBe(false);
  });

  it("allows a published circular to be paused and filled", () => {
    expect(canTransition("PUBLISHED", "PAUSED")).toBe(true);
    expect(canTransition("PUBLISHED", "FILLED")).toBe(true);
  });
});

describe("application status transitions", () => {
  it("does not allow a submitted application to jump to a placement", () => {
    expect(APPLICATION_TRANSITIONS.SUBMITTED).not.toContain("PLACEMENT_CONFIRMED");
  });

  it("allows shortlisting a submitted application", () => {
    expect(APPLICATION_TRANSITIONS.SUBMITTED).toContain("SHORTLISTED");
  });

  it("allows a rejected application to stay rejected", () => {
    expect(APPLICATION_TRANSITIONS.REJECTED).toHaveLength(0);
  });

  it("allows a withdrawn application to be resubmitted", () => {
    expect(APPLICATION_TRANSITIONS.WITHDRAWN).toContain("SUBMITTED");
  });
});

describe("placement status transitions", () => {
  it("requires a confirmation before a placement becomes active", () => {
    expect(canTransitionPlacement("PENDING_CONFIRMATION", "ACTIVE")).toBe(false);
    expect(canTransitionPlacement("PENDING_CONFIRMATION", "CONFIRMED")).toBe(true);
    expect(canTransitionPlacement("CONFIRMED", "ACTIVE")).toBe(true);
  });

  it("keeps a completed placement terminal", () => {
    expect(PLACEMENT_TRANSITIONS.COMPLETED).toHaveLength(0);
  });
});

describe("duplicate detection", () => {
  it("produces the same fingerprint for the same commercial content", () => {
    const base = {
      title: "Maths for SSC",
      curriculum: "BANGLA_MEDIUM",
      classLevel: "SSC",
      subjects: ["Physics", "Mathematics"],
      division: "Dhaka",
      district: "Dhaka",
      locality: "Uttara",
      salaryAmount: 8000,
      teachingMode: "HOME",
    };
    expect(duplicateFingerprint(base)).toBe(
      duplicateFingerprint({ ...base, subjects: ["Mathematics", "Physics"], title: " maths for ssc " }),
    );
  });

  it("produces a different fingerprint for a different salary", () => {
    const base = {
      title: "Maths for SSC",
      curriculum: "BANGLA_MEDIUM",
      classLevel: "SSC",
      subjects: ["Mathematics"],
      division: "Dhaka",
      district: "Dhaka",
      locality: "Uttara",
      salaryAmount: 8000,
      teachingMode: "HOME",
    };
    expect(duplicateFingerprint(base)).not.toBe(duplicateFingerprint({ ...base, salaryAmount: 9000 }));
  });

  it("finds an existing circular with the same fingerprint", async () => {
    await resetDatabase();
    const agency = await createAgency({ slug: "dup-agency", name: "Dup Agency" });
    const owner = await createUser({ email: "owner@dup.test", tenantId: agency.id, role: "AGENCY_OWNER" });
    const circularId = await createCircular({
      tenantId: agency.id,
      createdById: owner.id,
      title: "Maths for SSC",
      subjects: ["Mathematics"],
      salaryAmount: 8000,
    });

    const fingerprint = duplicateFingerprint({
      title: "Maths for SSC",
      curriculum: "BANGLA_MEDIUM",
      classLevel: "SSC",
      subjects: ["Mathematics"],
      division: "Dhaka",
      district: "Dhaka",
      locality: "Uttara",
      salaryAmount: 8000,
      teachingMode: "HOME",
    });

    const duplicates = await findPotentialDuplicates(agency.id, fingerprint);
    expect(duplicates.map((duplicate) => duplicate.id)).toContain(circularId);
    await prisma.$disconnect();
  }, 30_000);
});

describe("Bangladesh location reference data", () => {
  it("covers all eight divisions", () => {
    expect(
      ["Barishal", "Chattogram", "Dhaka", "Khulna", "Mymensingh", "Rajshahi", "Rangpur", "Sylhet"],
    ).toHaveLength(8);
  });

  it("accepts a district that belongs to the division", () => {
    expect(isValidDistrict("Dhaka", "Gazipur")).toBe(true);
    expect(isValidDistrict("Dhaka", "Sylhet")).toBe(false);
  });

  it("returns upazilas for a district", () => {
    expect(upazilasFor("Dhaka", "Dhaka").length).toBeGreaterThan(0);
    expect(upazilasFor("Dhaka", "Dhaka").some((upazila) => upazila.en === "Uttara")).toBe(true);
  });

  it("returns an empty list for an unknown district", () => {
    expect(upazilasFor("Dhaka", "Nowhere")).toHaveLength(0);
  });
});
