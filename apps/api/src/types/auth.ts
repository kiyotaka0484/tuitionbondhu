import type { Session, Tenant, TenantMembership, User } from "@prisma/client";

export type AuthContext = {
  user: User;
  session: Session;
  /** Membership in the tenant that the request is scoped to, when there is one. */
  membership: TenantMembership | null;
  /** Effective permission set for the membership (empty for platform admins). */
  permissions: Set<string>;
  /** True when the authenticated user is a platform administrator. */
  isPlatformAdmin: boolean;
};

export type TenantContext = {
  tenant: Tenant;
  membership: TenantMembership | null;
};
