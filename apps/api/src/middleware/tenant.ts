import type { NextFunction, Request, Response } from "express";
import { prisma } from "../lib/prisma.js";
import { badRequest, notFound } from "../lib/errors.js";
import { env } from "../config/env.js";

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,48}[a-z0-9])?$/;

/**
 * Resolves the tenant for a request.
 *
 * A tenant is resolved from (in order):
 *   1. the `x-tenant-slug` header, for the signed in workspace
 *   2. the `x-tenant-domain` header, when custom domains are enabled
 *   3. the `:slug` route parameter of a public route
 *
 * The tenant id is never accepted from the client. A slug or domain is
 * resolved to a tenant row on the server, and every downstream query is
 * filtered by the resolved tenant id.
 */
export async function resolveTenant(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const slug = readSlug(req);
    const domain = readDomain(req);

    if (!slug && !domain) {
      next();
      return;
    }

    const tenant = await prisma.tenant.findFirst({
      where: domain
        ? { customDomain: domain, ...(env.CUSTOM_DOMAINS_ENABLED ? {} : { id: "__none__" }) }
        : { slug: slug as string },
    });

    if (!tenant) {
      // An unknown tenant must not break the routes that do not need one,
      // such as the session lookup. The tenant scoped routes still refuse the
      // request because no tenant could be resolved for it.
      req.tenant = undefined;
      next();
      return;
    }

    req.tenant = tenant;
    next();
  } catch (error) {
    next(error);
  }
}

function readSlug(req: Request): string | null {
  const fromHeader = req.headers["x-tenant-slug"];
  if (typeof fromHeader === "string" && fromHeader.length > 0) {
    const normalised = fromHeader.trim().toLowerCase();
    if (!SLUG_PATTERN.test(normalised)) throw badRequest("The agency slug is not valid.");
    return normalised;
  }
  const fromParams = (req.params as Record<string, string>).slug;
  if (typeof fromParams === "string" && fromParams.length > 0) {
    const normalised = fromParams.trim().toLowerCase();
    if (!SLUG_PATTERN.test(normalised)) throw badRequest("The agency slug is not valid.");
    return normalised;
  }
  return null;
}

function readDomain(req: Request): string | null {
  if (!env.CUSTOM_DOMAINS_ENABLED) return null;
  const fromHeader = req.headers["x-tenant-domain"];
  if (typeof fromHeader === "string" && fromHeader.length > 0) {
    return fromHeader.trim().toLowerCase();
  }
  const host = req.headers.host;
  if (typeof host === "string" && host.length > 0) {
    const hostname = host.split(":")[0].toLowerCase();
    const base = env.PUBLIC_BASE_DOMAIN.split(":")[0].toLowerCase();
    if (hostname !== base && hostname !== "localhost" && hostname !== "127.0.0.1") return hostname;
  }
  return null;
}

/**
 * Resolves the tenant from the `:slug` route parameter.
 *
 * Used by the public portal routes where the URL is the source of truth and a
 * client supplied header must not override it.
 */
export async function resolveTenantParam(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    const slug = readSlug(req);
    if (!slug) {
      next(notFound("That agency portal could not be found."));
      return;
    }
    const tenant = await prisma.tenant.findUnique({ where: { slug } });
    if (!tenant) {
      next(notFound("That agency portal could not be found."));
      return;
    }
    req.tenant = tenant;
    next();
  } catch (error) {
    next(error);
  }
}

/** Guard used by routes that must only run inside an active (not suspended) tenant. */
export function requireActiveTenant(req: Request, _res: Response, next: NextFunction): void {
  if (!req.tenant) {
    next(notFound("No agency was resolved for this request."));
    return;
  }
  if (req.tenant.status !== "ACTIVE") {
    next(notFound("That agency portal is not available at the moment."));
    return;
  }
  next();
}
