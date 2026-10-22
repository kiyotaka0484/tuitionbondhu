export type WorkspaceKind = "agency" | "tutor" | "guardian" | "platform";

export type WorkspaceIdentity = {
  isPlatformAdmin: boolean;
  hasAgencyMembership: boolean;
  hasTutorProfile: boolean;
  hasGuardianProfile: boolean;
};

export function workspacePath(identity: WorkspaceIdentity): string {
  if (identity.isPlatformAdmin) return "/workspace/platform";
  if (identity.hasAgencyMembership) return "/workspace/agency";
  if (identity.hasTutorProfile) return "/workspace/tutor";
  if (identity.hasGuardianProfile) return "/workspace/guardian";
  return "/workspace";
}

export function canAccessWorkspace(kind: WorkspaceKind, identity: WorkspaceIdentity): boolean {
  if (identity.isPlatformAdmin) return kind === "platform";
  if (kind === "platform") return false;
  if (kind === "agency") return identity.hasAgencyMembership;
  if (kind === "tutor") return identity.hasTutorProfile;
  return identity.hasGuardianProfile;
}
