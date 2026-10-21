import { createRouter } from "../../lib/router.js";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { conflict, notFound } from "../../lib/errors.js";
import { ok, created } from "../../lib/response.js";
import { validate } from "../../middleware/validate.js";
import { requireAuth, requirePlatformAdmin } from "../../middleware/auth.js";
import { email as emailSchema, shortText, bangladeshPhone } from "../../validation/common.js";
import { recordAudit } from "../audit/service.js";
import { createTenant } from "../tenants/service.js";
import { hashPassword } from "../../lib/crypto.js";
import { parsePaging, pageMeta } from "../../lib/pagination.js";

const router = createRouter();

router.use(requireAuth, requirePlatformAdmin);

router.get(
  "/tenants",
  validate({ query: z.object({ status: z.string().optional(), q: z.string().optional(), page: z.coerce.number().optional(), pageSize: z.coerce.number().optional() }) }),
  async (req, res) => {
    const query = req.query as Record<string, unknown>;
    const { page, pageSize, skip, take } = parsePaging(query);
    const where = {
      ...(query.status ? { status: String(query.status) as never } : {}),
      ...(query.q
        ? { OR: [{ name: { contains: String(query.q), mode: "insensitive" as const } }, { slug: { contains: String(query.q), mode: "insensitive" as const } }] }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.tenant.findMany({
        where,
        include: { _count: { select: { memberships: true, circulars: true, placements: true, fees: true } } },
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      prisma.tenant.count({ where }),
    ]);

    ok(res, { tenants: items, meta: pageMeta(page, pageSize, total) });
  },
);

router.post(
  "/tenants",
  validate({
    body: z.object({
      name: shortText(120, "Agency name"),
      slug: z.string().trim().toLowerCase().min(3).max(50).regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/),
      contactEmail: emailSchema,
      contactPhone: bangladeshPhone,
      ownerEmail: emailSchema.optional(),
      ownerName: shortText(120, "Owner name").optional(),
      ownerPassword: z.string().min(8).max(200).optional(),
    }),
  }),
  async (req, res) => {
    const input = req.body as z.infer<typeof validateTenantBody>;
    const tenant = await createTenant({
      name: input.name,
      slug: input.slug,
      contactEmail: input.contactEmail,
      contactPhone: input.contactPhone,
    });

    if (input.ownerEmail) {
      const existing = await prisma.user.findUnique({ where: { email: input.ownerEmail } });
      if (existing) throw conflict("The owner email is already registered.");
      const passwordHash = await hashPassword(input.ownerPassword ?? "ChangeMe123!");
      const owner = await prisma.user.create({
        data: {
          email: input.ownerEmail,
          passwordHash,
          fullName: input.ownerName ?? input.name,
          accountStatus: "ACTIVE",
          emailVerifiedAt: new Date(),
        },
      });
      await prisma.tenantMembership.create({
        data: { tenantId: tenant.id, userId: owner.id, role: "AGENCY_OWNER", status: "ACTIVE" },
      });
    }

    await recordAudit({
      actorUserId: req.auth!.user.id,
      tenantId: tenant.id,
      action: "platform.tenant_created",
      entityType: "Tenant",
      entityId: tenant.id,
      ipAddress: req.ip,
    });

    created(res, { tenant });
  },
);

const validateTenantBody = z.object({
  name: shortText(120, "Agency name"),
  slug: z.string().trim().toLowerCase().min(3).max(50).regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/),
  contactEmail: emailSchema,
  contactPhone: bangladeshPhone,
  ownerEmail: emailSchema.optional(),
  ownerName: shortText(120, "Owner name").optional(),
  ownerPassword: z.string().min(8).max(200).optional(),
});

router.patch(
  "/tenants/:id/status",
  validate({
    params: z.object({ id: z.string().min(1) }),
    body: z.object({
      status: z.enum(["PENDING", "ACTIVE", "SUSPENDED"]),
      reason: z.string().trim().max(600).optional(),
    }),
  }),
  async (req, res) => {
    const { id } = req.params as { id: string };
    const { status, reason } = req.body as { status: string; reason?: string };

    const tenant = await prisma.tenant.findUnique({ where: { id } });
    if (!tenant) throw notFound("That agency could not be found.");

    const updated = await prisma.tenant.update({ where: { id: tenant.id }, data: { status: status as never } });

    if (status === "SUSPENDED") {
      // Suspending an agency signs out its staff sessions.
      const members = await prisma.tenantMembership.findMany({
        where: { tenantId: tenant.id },
        select: { userId: true },
      });
      for (const member of members) {
        await prisma.session.deleteMany({ where: { userId: member.userId } });
      }
    }

    await recordAudit({
      actorUserId: req.auth!.user.id,
      tenantId: tenant.id,
      action: `platform.tenant_${status.toLowerCase()}`,
      entityType: "Tenant",
      entityId: tenant.id,
      metadata: { from: tenant.status, to: status, reason: reason ?? null },
      ipAddress: req.ip,
    });

    ok(res, { tenant: updated });
  },
);

router.patch(
  "/tenants/:id",
  validate({
    params: z.object({ id: z.string().min(1) }),
    body: z.object({
      name: shortText(120, "Agency name").optional(),
      customDomain: z.string().trim().toLowerCase().max(190).optional(),
      contactEmail: emailSchema.optional(),
      contactPhone: z.string().trim().max(30).optional(),
    }),
  }),
  async (req, res) => {
    const { id } = req.params as { id: string };
    const input = req.body as z.infer<typeof validateTenantPatch>;

    if (input.customDomain) {
      const clash = await prisma.tenant.findFirst({
        where: { customDomain: input.customDomain, id: { not: id } },
        select: { id: true },
      });
      if (clash) throw conflict("That domain is already assigned to another agency.");
    }

    const updated = await prisma.tenant.update({
      where: { id },
      data: {
        ...(input.name !== undefined ? { name: input.name } : {}),
        ...(input.customDomain !== undefined ? { customDomain: input.customDomain || null } : {}),
        ...(input.contactEmail !== undefined ? { contactEmail: input.contactEmail } : {}),
        ...(input.contactPhone !== undefined ? { contactPhone: input.contactPhone } : {}),
      },
    });

    await recordAudit({
      actorUserId: req.auth!.user.id,
      tenantId: id,
      action: "platform.tenant_updated",
      entityType: "Tenant",
      entityId: id,
      metadata: { fields: Object.keys(input) },
      ipAddress: req.ip,
    });

    ok(res, { tenant: updated });
  },
);

const validateTenantPatch = z.object({
  name: shortText(120, "Agency name").optional(),
  customDomain: z.string().trim().toLowerCase().max(190).optional(),
  contactEmail: emailSchema.optional(),
  contactPhone: z.string().trim().max(30).optional(),
});

router.get(
  "/users",
  validate({ query: z.object({ status: z.string().optional(), q: z.string().optional(), page: z.coerce.number().optional(), pageSize: z.coerce.number().optional() }) }),
  async (req, res) => {
    const query = req.query as Record<string, unknown>;
    const { page, pageSize, skip, take } = parsePaging(query);
    const where = {
      ...(query.status ? { accountStatus: String(query.status) as never } : {}),
      ...(query.q
        ? { OR: [{ fullName: { contains: String(query.q), mode: "insensitive" as const } }, { email: { contains: String(query.q), mode: "insensitive" as const } }] }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.user.findMany({
        where,
        select: {
          id: true,
          fullName: true,
          email: true,
          accountStatus: true,
          emailVerifiedAt: true,
          createdAt: true,
          lastLoginAt: true,
          _count: { select: { sessions: true } },
          tutorProfile: { select: { id: true } },
          guardianProfile: { select: { id: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      prisma.user.count({ where }),
    ]);

    ok(res, { users: items, meta: pageMeta(page, pageSize, total) });
  },
);

router.patch(
  "/users/:id/status",
  validate({
    params: z.object({ id: z.string().min(1) }),
    body: z.object({
      accountStatus: z.enum(["PENDING_VERIFICATION", "ACTIVE", "SUSPENDED", "DELETED"]),
      reason: z.string().trim().max(600).optional(),
    }),
  }),
  async (req, res) => {
    const { id } = req.params as { id: string };
    const { accountStatus, reason } = req.body as { accountStatus: string; reason?: string };

    const user = await prisma.user.findUnique({ where: { id } });
    if (!user) throw notFound("That account could not be found.");

    const updated = await prisma.user.update({ where: { id: user.id }, data: { accountStatus: accountStatus as never } });

    if (accountStatus === "SUSPENDED" || accountStatus === "DELETED") {
      await prisma.session.deleteMany({ where: { userId: user.id } });
    }

    await recordAudit({
      actorUserId: req.auth!.user.id,
      action: `platform.user_${accountStatus.toLowerCase()}`,
      entityType: "User",
      entityId: user.id,
      metadata: { from: user.accountStatus, to: accountStatus, reason: reason ?? null },
      ipAddress: req.ip,
    });

    ok(res, { user: { id: updated.id, email: updated.email, accountStatus: updated.accountStatus } });
  },
);

router.get(
  "/reports",
  validate({ query: z.object({ status: z.string().optional() }) }),
  async (req, res) => {
    const statuses = (req.query as { status?: string }).status
      ? String((req.query as { status?: string }).status).split(",").map((value) => value.trim()).filter(Boolean)
      : undefined;

    const reports = await prisma.abuseReport.findMany({
      where: statuses?.length ? { status: { in: statuses as never } } : {},
      include: {
        reporter: { select: { id: true, fullName: true, email: true } },
        moderator: { select: { id: true, fullName: true } },
        tenant: { select: { id: true, name: true, slug: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 200,
    });

    ok(res, { reports });
  },
);

router.patch(
  "/reports/:id",
  validate({
    params: z.object({ id: z.string().min(1) }),
    body: z.object({
      status: z.enum(["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"]),
      resolutionNote: z.string().trim().max(1000).optional(),
    }),
  }),
  async (req, res) => {
    const { id } = req.params as { id: string };
    const { status, resolutionNote } = req.body as { status: string; resolutionNote?: string };

    const report = await prisma.abuseReport.findUnique({ where: { id } });
    if (!report) throw notFound("That report could not be found.");

    const updated = await prisma.abuseReport.update({
      where: { id: report.id },
      data: {
        status: status as never,
        resolutionNote: resolutionNote ?? report.resolutionNote,
        moderatorUserId: req.auth!.user.id,
        ...(status === "RESOLVED" || status === "DISMISSED" ? { resolvedAt: new Date() } : {}),
      },
    });

    await recordAudit({
      actorUserId: req.auth!.user.id,
      tenantId: report.tenantId,
      action: "platform.report_updated",
      entityType: "AbuseReport",
      entityId: report.id,
      metadata: { from: report.status, to: status },
      ipAddress: req.ip,
    });

    ok(res, { report: updated });
  },
);

router.get("/health", async (_req, res) => {
  const started = Date.now();
  let database = "ok";
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = "error";
  }

  const [users, tenants, circulars, sessions, openReports] = await Promise.all([
    prisma.user.count(),
    prisma.tenant.count(),
    prisma.tuitionCircular.count(),
    prisma.session.count({ where: { expiresAt: { gt: new Date() } } }),
    prisma.abuseReport.count({ where: { status: { in: ["OPEN", "IN_REVIEW"] } } }),
  ]);

  ok(res, {
    status: database === "ok" ? "healthy" : "degraded",
    database,
    latencyMs: Date.now() - started,
    counts: { users, tenants, circulars, activeSessions: sessions, openReports },
    runtime: { node: process.version, platform: process.platform, uptimeSeconds: Math.round(process.uptime()) },
  });
});

router.get(
  "/audit",
  validate({ query: z.object({ tenantId: z.string().optional(), actorUserId: z.string().optional(), page: z.coerce.number().optional(), pageSize: z.coerce.number().optional() }) }),
  async (req, res) => {
    const query = req.query as Record<string, unknown>;
    const { page, pageSize, skip, take } = parsePaging(query);
    const where = {
      ...(query.tenantId ? { tenantId: String(query.tenantId) } : {}),
      ...(query.actorUserId ? { actorUserId: String(query.actorUserId) } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: { actor: { select: { id: true, fullName: true, email: true } }, tenant: { select: { id: true, name: true } } },
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      prisma.auditLog.count({ where }),
    ]);

    ok(res, { logs: items, meta: pageMeta(page, pageSize, total) });
  },
);

export default router;
