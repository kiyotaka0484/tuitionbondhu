import type { Session, User } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { deriveCsrfToken, hashSecret, randomToken } from "../../lib/crypto.js";
import { env } from "../../config/env.js";

const SESSION_MS = () => env.SESSION_TTL_HOURS * 60 * 60 * 1000;

export type CreatedSession = {
  session: Session;
  sessionToken: string;
  csrfToken: string;
};

export async function createSession(
  userId: string,
  meta: { userAgent?: string | null; ipAddress?: string | null } = {},
): Promise<CreatedSession> {
  const sessionToken = randomToken(32);
  const csrfToken = deriveCsrfToken(sessionToken);
  const session = await prisma.session.create({
    data: {
      userId,
      sessionTokenHash: hashSecret(sessionToken),
      csrfTokenHash: hashSecret(csrfToken),
      expiresAt: new Date(Date.now() + SESSION_MS()),
      userAgent: meta.userAgent?.slice(0, 300) ?? null,
      ipAddress: meta.ipAddress?.slice(0, 80) ?? null,
    },
  });
  return { session, sessionToken, csrfToken };
}

export type ResolvedSession = {
  session: Session;
  user: User;
} | null;

export async function resolveSession(rawToken: string): Promise<ResolvedSession> {
  if (!rawToken) return null;
  const tokenHash = hashSecret(rawToken);
  const session = await prisma.session.findUnique({
    where: { sessionTokenHash: tokenHash },
    include: { user: true },
  });
  if (!session) return null;
  if (session.revokedAt) return null;
  if (session.expiresAt.getTime() <= Date.now()) return null;
  if (session.user.accountStatus === "DELETED") return null;

  // Slide the expiry so an active user is not logged out mid session.
  const remaining = session.expiresAt.getTime() - Date.now();
  if (remaining < SESSION_MS() / 2) {
    await prisma.session.update({
      where: { id: session.id },
      data: { expiresAt: new Date(Date.now() + SESSION_MS()), lastSeenAt: new Date() },
    });
  } else {
    await prisma.session.update({ where: { id: session.id }, data: { lastSeenAt: new Date() } });
  }

  return { session, user: session.user };
}

export async function revokeSession(sessionId: string): Promise<void> {
  await prisma.session.updateMany({
    where: { id: sessionId, revokedAt: null },
    data: { revokedAt: new Date() },
  });
}

export async function revokeAllSessions(userId: string, exceptSessionId?: string): Promise<void> {
  await prisma.session.updateMany({
    where: { userId, revokedAt: null, ...(exceptSessionId ? { id: { not: exceptSessionId } } : {}) },
    data: { revokedAt: new Date() },
  });
}

export async function purgeExpiredSessions(): Promise<number> {
  const { count } = await prisma.session.deleteMany({
    where: { OR: [{ expiresAt: { lt: new Date() } }, { revokedAt: { not: null } }] },
  });
  return count;
}
