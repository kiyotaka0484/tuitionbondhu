import { createRouter } from "../../lib/router.js";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { notFound } from "../../lib/errors.js";
import { ok, created } from "../../lib/response.js";
import { validate } from "../../middleware/validate.js";
import { requireAuth, requirePermission, requireTenantAccess } from "../../middleware/auth.js";
import { PERMISSIONS } from "../auth/permissions.js";
import { optionalText } from "../../validation/common.js";
import { recordAudit } from "../audit/service.js";

const router = createRouter();

router.use(requireAuth);

const reportSchema = z.object({
  subject: z.enum(["CIRCULAR", "TUTOR", "GUARDIAN", "AGENCY", "USER"]),
  reportedEntityId: z.string().min(1),
  reason: z.string().trim().min(3, "Choose a reason.").max(80),
  description: optionalText(2000),
  tenantId: z.string().optional(),
});

router.post("/", validate({ body: reportSchema }), async (req, res) => {
  const input = req.body as z.infer<typeof reportSchema>;

  const report = await prisma.abuseReport.create({
    data: {
      tenantId: input.tenantId ?? req.tenant?.id ?? null,
      reporterUserId: req.auth!.user.id,
      subject: input.subject,
      reportedEntityId: input.reportedEntityId,
      reason: input.reason,
      description: input.description ?? null,
      status: "OPEN",
    },
  });

  await recordAudit({
    actorUserId: req.auth!.user.id,
    tenantId: report.tenantId,
    action: "moderation.report_created",
    entityType: "AbuseReport",
    entityId: report.id,
    metadata: { subject: input.subject, reason: input.reason },
    ipAddress: req.ip,
  });

  created(res, { report: { id: report.id, status: report.status, createdAt: report.createdAt } });
});

// ---------------------------------------------------------------------------
// Agency scoped moderation queue
// ---------------------------------------------------------------------------

export const agencyModerationRouter = createRouter();

agencyModerationRouter.use(requireAuth, requireTenantAccess);

agencyModerationRouter.get(
  "/",
  requirePermission(PERMISSIONS.auditView),
  validate({ query: z.object({ status: z.string().optional() }) }),
  async (req, res) => {
    const statuses = (req.query as { status?: string }).status
      ? String((req.query as { status?: string }).status)
          .split(",")
          .map((value) => value.trim())
          .filter(Boolean)
      : undefined;

    const reports = await prisma.abuseReport.findMany({
      where: { tenantId: req.tenant!.id, ...(statuses?.length ? { status: { in: statuses as never } } : {}) },
      include: {
        reporter: { select: { id: true, fullName: true } },
        moderator: { select: { id: true, fullName: true } },
      },
      orderBy: { createdAt: "desc" },
    });

    ok(res, { reports });
  },
);

agencyModerationRouter.patch(
  "/:id",
  requirePermission(PERMISSIONS.auditView),
  validate({
    params: z.object({ id: z.string().min(1) }),
    body: z.object({
      status: z.enum(["OPEN", "IN_REVIEW", "RESOLVED", "DISMISSED"]),
      resolutionNote: optionalText(1000),
    }),
  }),
  async (req, res) => {
    const { id } = req.params as { id: string };
    const { status, resolutionNote } = req.body as { status: string; resolutionNote?: string };

    const report = await prisma.abuseReport.findFirst({ where: { id, tenantId: req.tenant!.id } });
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
      tenantId: req.tenant!.id,
      action: "moderation.report_updated",
      entityType: "AbuseReport",
      entityId: report.id,
      metadata: { from: report.status, to: status },
      ipAddress: req.ip,
    });

    ok(res, { report: updated });
  },
);

export default router;
