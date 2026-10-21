import { PrismaClient } from "@prisma/client";
import { env, isProduction } from "../config/env.js";
const globalForPrisma = globalThis as unknown as { prisma?: PrismaClient };

/**
 * The size of the database connection pool.
 *
 * Prisma's default is `cores * 2 + 1`, so a machine with 16 cores opens 33
 * connections on its own. A small PostgreSQL installation often allows only
 * 25 connections, so one API process could exhaust the whole budget and the
 * next request would fail with "too many clients already". The pool is
 * therefore capped explicitly, and the limit is documented in DEPLOYMENT.md.
 */
const CONNECTION_LIMIT = env.DATABASE_CONNECTION_LIMIT;
function withConnectionLimit(url: string): string {
  if (/[?&]connection_limit=/.test(url)) return url;
  const separator = url.includes("?") ? "&" : "?";
  return `${url}${separator}connection_limit=${CONNECTION_LIMIT}`;
}

export const prisma =
  globalForPrisma.prisma ??
  new PrismaClient({
    log: isProduction ? ["warn", "error"] : ["warn", "error"],
    datasources: { db: { url: withConnectionLimit(env.DATABASE_URL) } },
  });

if (!isProduction) globalForPrisma.prisma = prisma;

export type Db = typeof prisma;
