import type { NextFunction, Request, Response } from "express";
import type { Session, Tenant, TenantMembership, User } from "@prisma/client";
import { prisma } from "../lib/prisma.js";
import { forbidden, notFound, unauthorized } from "../lib/errors.js";
import { readSessionToken } from "../lib/cookies.js";
import { resolveSession } from "../modules/auth/session.js";
import { effectivePermissions, isPlatformRole, type Permission } from "../modules/auth/permissions.js";
import type { AuthContext } from "../types/auth.js";

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthContext;
      tenant?: Tenant;
      tenantMembership?: TenantMembership | null;
    }
  }
}

/**
 * Resolves the session cookie into an auth context. Never rejects - use
 * `requireAuth` when an authenticated user is mandatory.
 */
export async function attachAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const token = readSessionToken(req);
  if (!token) {
    next();
    return;
  }
  try {
    const resolved = await resolveSession(token);
    if (!resolved) {
      next();
      return;
    }
    const { session, user } = resolved;
    req.auth = {
      user,
      session,
      membership: null,
      permissions: new Set<string>(),
      isPlatformAdmin: false,
    };
    next();
  } catch (error) {
    next(error);
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
  if (!req.auth) {
    next(unauthorized());
    return;
  }
  if (req.auth.user.accountStatus === "SUSPENDED") {
    next(forbidden("This account is suspended. Contact support for help."));
    return;
  }
  next();
}

/** Loads the caller's membership in the resolved tenant and computes permissions. */
export async function loadTenantMembership(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const auth = req.auth;
  if (!auth) {
    next();
    return;
  }

  const tenant = req.tenant;

  // The platform administrator flag is independent of the tenant that the
  // request is scoped to, so it is resolved even when no tenant was sent.
  const platformMembership = await prisma.tenantMembership.findFirst({
    where: { userId: auth.user.id, role: "PLATFORM_ADMIN", status: "ACTIVE" },
  });

  const membership = tenant
    ? await prisma.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId: tenant.id, userId: auth.user.id } },
      })
    : null;

  const isPlatformAdmin = Boolean(platformMembership) || isPlatformRole(membership?.role ?? "AGENCY_STAFF");
  const effectiveMembership = membership ?? (isPlatformAdmin ? platformMembership : null);

  req.tenantMembership = effectiveMembership ?? null;
  req.auth = {
    ...auth,
    membership: effectiveMembership ?? null,
    permissions: effectiveMembership
      ? effectivePermissions(effectiveMembership.role, effectiveMembership.permissions)
      : new Set<string>(),
    isPlatformAdmin,
  };
  next();
}

/**
 * Requires a tenant to be resolved for the request and the caller to hold an
 * active membership in it.
 */
export function requireTenantAccess(req: Request, _res: Response, next: NextFunction): void {
  const auth = req.auth;
  if (!auth) {
    next(unauthorized());
    return;
  }
  if (!req.tenant) {
    next(notFound("No agency was resolved for this request."));
    return;
  }
  if (!req.tenantMembership || req.tenantMembership.status !== "ACTIVE") {
    next(forbidden("You do not have access to this agency."));
    return;
  }
  next();
}

/** Requires one of the given permissions on the active tenant membership. */
export function requirePermission(...required: Permission[]) {
  return (req: Request, _res: Response, next: NextFunction): void => {
    const auth = req.auth;
    if (!auth) {
      next(unauthorized());
      return;
    }
    if (required.length === 0) {
      next();
      return;
    }
    const allowed = required.every((permission) => auth.permissions.has(permission));
    if (!allowed) {
      next(forbidden("Your role does not allow this action."));
      return;
    }
    next();
  };
}

/** Restricts a route to the owner role of the current tenant. */
export function requireOwner(req: Request, _res: Response, next: NextFunction): void {
  const membership = req.tenantMembership;
  if (!membership) {
    next(forbidden());
    return;
  }
  if (membership.role !== "AGENCY_OWNER") {
    next(forbidden("Only the agency owner can perform this action."));
    return;
  }
  next();
}

/** Requires a platform administrator. Platform access is always audited. */
export function requirePlatformAdmin(req: Request, _res: Response, next: NextFunction): void {
  const auth = req.auth;
  if (!auth) {
    next(unauthorized());
    return;
  }
  const isAdmin = auth.isPlatformAdmin || auth.permissions.has("platform.tenants.read");
  if (!isAdmin) {
    next(forbidden("Platform administrator access is required."));
    return;
  }
  next();
}

export function currentUser(req: Request): User {
  if (!req.auth) throw unauthorized();
  return req.auth.user;
}

export function currentSession(req: Request): Session {
  if (!req.auth) throw unauthorized();
  return req.auth.session;
}
