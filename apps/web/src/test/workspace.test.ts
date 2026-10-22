import { describe, expect, it } from "vitest";
import { canAccessWorkspace, workspacePath, type WorkspaceIdentity } from "../lib/workspace";

const platformAdmin: WorkspaceIdentity = {
  isPlatformAdmin: true,
  hasAgencyMembership: true,
  hasTutorProfile: false,
  hasGuardianProfile: false,
};

describe("workspace role routing", () => {
  it("routes platform administrators to the platform workspace even with a stale agency membership", () => {
    expect(workspacePath(platformAdmin)).toBe("/workspace/platform");
    expect(canAccessWorkspace("agency", platformAdmin)).toBe(false);
    expect(canAccessWorkspace("platform", platformAdmin)).toBe(true);
  });

  it("keeps non-platform accounts out of the platform workspace", () => {
    const tutor: WorkspaceIdentity = {
      isPlatformAdmin: false,
      hasAgencyMembership: false,
      hasTutorProfile: true,
      hasGuardianProfile: false,
    };
    expect(workspacePath(tutor)).toBe("/workspace/tutor");
    expect(canAccessWorkspace("platform", tutor)).toBe(false);
  });
});
