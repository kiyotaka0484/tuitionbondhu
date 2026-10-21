import type { TenantRole } from "@prisma/client";

/**
 * Explicit permission catalogue.
 *
 * The frontend hides what a person cannot do, but that is a convenience only.
 * Every one of these strings is checked on the server before an action runs.
 */
export const PERMISSIONS = {
  // tuition circulars
  circularRead: "circular.read",
  circularCreate: "circular.create",
  circularEdit: "circular.edit",
  circularPublish: "circular.publish",
  circularDelete: "circular.delete",
  circularExport: "circular.export",

  // applications
  applicationRead: "application.read",
  applicationReview: "application.review",
  applicationStatus: "application.status",

  // matching
  matchRead: "match.read",
  matchRun: "match.run",

  // placements
  placementRead: "placement.read",
  placementCreate: "placement.create",
  placementUpdate: "placement.update",
  placementConfirm: "placement.confirm",
  placementCancel: "placement.cancel",

  // fees
  feeRead: "fee.read",
  feeCreate: "fee.create",
  feeUpdate: "fee.update",
  feeRecordPayment: "fee.record_payment",

  // people
  tutorRead: "tutor.read",
  tutorVerify: "tutor.verify",
  tutorSuspend: "tutor.suspend",
  guardianRead: "guardian.read",
  requestRead: "request.read",
  requestManage: "request.manage",

  // agency administration
  staffManage: "staff.manage",
  brandingManage: "branding.manage",
  settingsManage: "settings.manage",
  reportsView: "reports.view",
  auditView: "audit.view",
  notificationRead: "notification.read",

  // platform administration
  platformTenantsRead: "platform.tenants.read",
  platformTenantsWrite: "platform.tenants.write",
  platformModerationRead: "platform.moderation.read",
  platformModerationResolve: "platform.moderation.resolve",
  platformUsersSuspend: "platform.users.suspend",
  platformAuditRead: "platform.audit.read",
  platformHealthRead: "platform.health.read",
  platformReports: "platform.reports",
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSIONS: Permission[] = Object.values(PERMISSIONS);

const AGENCY_PERMISSIONS: Permission[] = [
  PERMISSIONS.circularRead,
  PERMISSIONS.circularCreate,
  PERMISSIONS.circularEdit,
  PERMISSIONS.circularPublish,
  PERMISSIONS.circularDelete,
  PERMISSIONS.circularExport,
  PERMISSIONS.applicationRead,
  PERMISSIONS.applicationReview,
  PERMISSIONS.applicationStatus,
  PERMISSIONS.matchRead,
  PERMISSIONS.matchRun,
  PERMISSIONS.placementRead,
  PERMISSIONS.placementCreate,
  PERMISSIONS.placementUpdate,
  PERMISSIONS.placementConfirm,
  PERMISSIONS.placementCancel,
  PERMISSIONS.feeRead,
  PERMISSIONS.feeCreate,
  PERMISSIONS.feeUpdate,
  PERMISSIONS.feeRecordPayment,
  PERMISSIONS.tutorRead,
  PERMISSIONS.tutorVerify,
  PERMISSIONS.tutorSuspend,
  PERMISSIONS.guardianRead,
  PERMISSIONS.requestRead,
  PERMISSIONS.requestManage,
  PERMISSIONS.staffManage,
  PERMISSIONS.brandingManage,
  PERMISSIONS.settingsManage,
  PERMISSIONS.reportsView,
  PERMISSIONS.auditView,
  PERMISSIONS.notificationRead,
];

/** Owner-only capabilities. Staff can never receive these. */
export const OWNER_ONLY_PERMISSIONS: Permission[] = [
  PERMISSIONS.staffManage,
  PERMISSIONS.brandingManage,
  PERMISSIONS.settingsManage,
  PERMISSIONS.feeRecordPayment,
];

export const PLATFORM_PERMISSIONS: Permission[] = [
  PERMISSIONS.platformTenantsRead,
  PERMISSIONS.platformTenantsWrite,
  PERMISSIONS.platformModerationRead,
  PERMISSIONS.platformModerationResolve,
  PERMISSIONS.platformUsersSuspend,
  PERMISSIONS.platformAuditRead,
  PERMISSIONS.platformHealthRead,
  PERMISSIONS.platformReports,
];

export const ROLE_PERMISSIONS: Record<TenantRole, Permission[]> = {
  AGENCY_OWNER: AGENCY_PERMISSIONS,
  // Staff start with a deliberately small set. An owner can grant more
  // per membership, but never the owner-only capabilities above.
  AGENCY_STAFF: [
    PERMISSIONS.circularRead,
    PERMISSIONS.circularCreate,
    PERMISSIONS.circularEdit,
    PERMISSIONS.applicationRead,
    PERMISSIONS.applicationReview,
    PERMISSIONS.applicationStatus,
    PERMISSIONS.matchRead,
    PERMISSIONS.placementRead,
    PERMISSIONS.feeRead,
    PERMISSIONS.tutorRead,
    PERMISSIONS.guardianRead,
    PERMISSIONS.requestRead,
    PERMISSIONS.reportsView,
    PERMISSIONS.notificationRead,
  ],
  PLATFORM_ADMIN: PLATFORM_PERMISSIONS,
};

export function permissionsForRole(role: TenantRole): Permission[] {
  return ROLE_PERMISSIONS[role] ?? [];
}

/**
 * Effective permission set for a membership.
 *
 * Staff members may receive extra permissions from their membership row, but
 * owner-only capabilities are stripped so a grant can never escalate them.
 */
export function effectivePermissions(
  role: TenantRole,
  granted: string[] | null | undefined,
): Set<string> {
  const base = new Set<string>(permissionsForRole(role));
  if (role === "AGENCY_STAFF") {
    for (const permission of granted ?? []) {
      if ((OWNER_ONLY_PERMISSIONS as string[]).includes(permission)) continue;
      if ((ALL_PERMISSIONS as string[]).includes(permission)) base.add(permission);
    }
  }
  return base;
}

export function isPlatformRole(role: TenantRole): boolean {
  return role === "PLATFORM_ADMIN";
}
