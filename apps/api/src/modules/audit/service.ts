import { prisma } from "../../lib/prisma.js";
import { logger } from "../../lib/logger.js";

export type AuditEntry = {
  tenantId?: string | null;
  actorUserId?: string | null;
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Record<string, unknown>;
  ipAddress?: string | null;
};

/**
 * Writes an audit record.
 *
 * Audit failures are logged but never bubble up: a broken audit write must
 * not roll back the business action that was already committed. Metadata is
 * sanitised so passwords, tokens and raw contact details are never stored.
 */
const SENSITIVE_KEYS = new Set([
  "password",
  "newpassword",
  "currentpassword",
  "passwordhash",
  "token",
  "sessiontoken",
  "csftoken",
  "csrftoken",
  "secret",
  "phone",
  "email",
  "address",
]);

function sanitiseMetadata(metadata: Record<string, unknown> | undefined): Record<string, unknown> {
  if (!metadata) return {};
  const output: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      output[key] = "[redacted]";
      continue;
    }
    if (value && typeof value === "object" && !Array.isArray(value)) {
      output[key] = sanitiseMetadata(value as Record<string, unknown>);
      continue;
    }
    output[key] = value;
  }
  return output;
}

export async function recordAudit(entry: AuditEntry): Promise<void> {
  try {
    await prisma.auditLog.create({
      data: {
        tenantId: entry.tenantId ?? null,
        actorUserId: entry.actorUserId ?? null,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metadata: sanitiseMetadata(entry.metadata) as never,
        ipAddress: entry.ipAddress ?? null,
      },
    });
  } catch (error) {
    logger.error({ err: error, action: entry.action, entityType: entry.entityType }, "failed to write audit log");
  }
}
