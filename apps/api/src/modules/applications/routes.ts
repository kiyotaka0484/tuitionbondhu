import { createRouter } from "../../lib/router.js";
import { z } from "zod";
import type { ApplicationStatus } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { conflict, forbidden, notFound } from "../../lib/errors.js";
import { ok } from "../../lib/response.js";
import { validate } from "../../middleware/validate.js";
import { requireAuth, requirePermission, requireTenantAccess } from "../../middleware/auth.js";
import { PERMISSIONS } from "../auth/permissions.js";
import { optionalText } from "../../validation/common.js";
import { parsePaging, pageMeta } from "../../lib/pagination.js";
import { toCsv } from "../../lib/csv.js";
import { recordAudit } from "../audit/service.js";
import { notify } from "../../services/notifications.js";
import { toMoneyString } from "../../lib/money.js";

const router = createRouter();

router.use(requireAuth, requireTenantAccess);

/**
 * Allowed application transitions. A client cannot jump straight from
 * "submitted" to "placement confirmed".
 */
export const APPLICATION_TRANSITIONS: Record<ApplicationStatus, ApplicationStatus[]> = {
  SUBMITTED: ["UNDER_REVIEW", "SHORTLISTED", "REJECTED", "WITHDRAWN"],
  UNDER_REVIEW: ["SHORTLISTED", "REJECTED", "WITHDRAWN"],
  SHORTLISTED: ["INTERVIEW_SCHEDULED", "GUARDIAN_REVIEW", "SELECTED", "REJECTED", "WITHDRAWN"],
  INTERVIEW_SCHEDULED: ["GUARDIAN_REVIEW", "SELECTED", "REJECTED", "WITHDRAWN"],
  GUARDIAN_REVIEW: ["SELECTED", "REJECTED", "WITHDRAWN"],
  SELECTED: ["PLACEMENT_CONFIRMED", "REJECTED"],
  PLACEMENT_CONFIRMED: [],
  REJECTED: [],
  WITHDRAWN: ["SUBMITTED"],
};

router.get("/", requirePermission(PERMISSIONS.applicationRead), validate({
  query: z.object({
    circularId: z.string().optional(),
    status: z.string().optional(),
    tutorId: z.string().optional(),
    page: z.coerce.number().optional(),
    pageSize: z.coerce.number().optional(),
  }),
}), async (req, res) => {
  const tenantId = req.tenant!.id;
  const query = req.query as Record<string, unknown>;
  const { page, pageSize, skip, take } = parsePaging(query);

  const statuses = query.status
    ? String(query.status)
        .split(",")
        .map((value) => value.trim())
        .filter(Boolean)
    : undefined;

  const where = {
    tenantId,
    ...(query.circularId ? { circularId: String(query.circularId) } : {}),
    ...(query.tutorId ? { tutorProfileId: String(query.tutorId) } : {}),
    ...(statuses?.length ? { status: { in: statuses as ApplicationStatus[] } } : {}),
  };

  const [items, total, statusCounts] = await Promise.all([
    prisma.tuitionApplication.findMany({
      where,
      include: {
        circular: { select: { id: true, title: true, referenceCode: true, classLevel: true, subjects: true, salaryAmount: true, guardianProfileId: true, guardianProfile: { select: { id: true, fullName: true } } } },
        tutorProfile: { select: { id: true, fullName: true, photoUrl: true, verificationStatus: true, institution: true, teachingModes: true } },
      },
      orderBy: { createdAt: "desc" },
      skip,
      take,
    }),
    prisma.tuitionApplication.count({ where }),
    prisma.tuitionApplication.groupBy({ by: ["status"], where: { tenantId }, _count: { _all: true } }),
  ]);

  ok(res, {
    applications: items.map((item) => ({
      ...item,
      circular: { ...item.circular, salaryAmount: toMoneyString(item.circular.salaryAmount) },
    })),
    meta: pageMeta(page, pageSize, total),
    statusCounts: Object.fromEntries(statusCounts.map((entry) => [entry.status, entry._count._all])),
  });
});

router.get("/export.csv", requirePermission(PERMISSIONS.circularExport), async (req, res) => {
  const applications = await prisma.tuitionApplication.findMany({
    where: { tenantId: req.tenant!.id },
    include: { circular: { select: { referenceCode: true, title: true } }, tutorProfile: { select: { fullName: true } } },
    orderBy: { createdAt: "desc" },
  });

  const csv = toCsv(
    ["Circular", "Title", "Tutor", "Status", "Applied at", "Updated at"],
    applications.map((application) => [
      application.circular.referenceCode,
      application.circular.title,
      application.tutorProfile.fullName,
      application.status,
      application.createdAt.toISOString(),
      application.updatedAt.toISOString(),
    ]),
  );

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="applications-${req.tenant!.slug}.csv"`);
  res.send(csv);
});

router.get("/:id", requirePermission(PERMISSIONS.applicationRead), validate({ params: z.object({ id: z.string().min(1) }) }), async (req, res) => {
  const { id } = req.params as { id: string };
  const application = await prisma.tuitionApplication.findFirst({
    where: { id, tenantId: req.tenant!.id },
    include: {
      circular: true,
      tutorProfile: true,
      events: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!application) throw notFound("That application could not be found.");

  ok(res, {
    application: {
      ...application,
      circular: { ...application.circular, salaryAmount: toMoneyString(application.circular.salaryAmount) },
      tutorProfile: {
        ...application.tutorProfile,
        expectedSalary: application.tutorProfile.expectedSalary?.toString() ?? null,
      },
    },
  });
});

router.patch(
  "/:id/status",
  requirePermission(PERMISSIONS.applicationStatus),
  validate({
    params: z.object({ id: z.string().min(1) }),
    body: z.object({
      status: z.enum([
        "SUBMITTED",
        "UNDER_REVIEW",
        "SHORTLISTED",
        "INTERVIEW_SCHEDULED",
        "GUARDIAN_REVIEW",
        "SELECTED",
        "REJECTED",
        "WITHDRAWN",
        "PLACEMENT_CONFIRMED",
      ]),
      note: optionalText(600),
    }),
  }),
  async (req, res) => {
    const { id } = req.params as { id: string };
    const { status, note } = req.body as { status: ApplicationStatus; note?: string };

    const application = await prisma.tuitionApplication.findFirst({
      where: { id, tenantId: req.tenant!.id },
      include: { circular: { select: { title: true, id: true } }, tutorProfile: { select: { userId: true, fullName: true } } },
    });
    if (!application) throw notFound("That application could not be found.");

    if (status === "PLACEMENT_CONFIRMED") {
      throw conflict("Record a placement to confirm a tuition. The status follows automatically.");
    }

    const allowed = APPLICATION_TRANSITIONS[application.status];
    if (!allowed.includes(status)) {
      throw conflict(`An application cannot move from "${application.status}" to "${status}".`);
    }

    const updated = await prisma.$transaction(async (tx) => {
      const result = await tx.tuitionApplication.update({
        where: { id: application.id },
        data: { status, ...(status === "REJECTED" ? { declineReason: note ?? null } : {}) },
      });
      await tx.applicationStatusEvent.create({
        data: {
          tenantId: req.tenant!.id,
          applicationId: application.id,
          fromStatus: application.status,
          toStatus: status,
          actorUserId: req.auth!.user.id,
          note: note ?? null,
        },
      });
      return result;
    });

    await recordAudit({
      actorUserId: req.auth!.user.id,
      tenantId: req.tenant!.id,
      action: "application.status_changed",
      entityType: "TuitionApplication",
      entityId: application.id,
      metadata: { from: application.status, to: status, note: note ?? null },
      ipAddress: req.ip,
    });

    await notify({
      userId: application.tutorProfile.userId,
      tenantId: req.tenant!.id,
      type: status === "SHORTLISTED" ? "SHORTLISTED" : "APPLICATION_STATUS_CHANGED",
      params: { status, circularTitle: application.circular.title },
      link: `/tutor/applications`,
    });

    ok(res, { application: updated });
  },
);

export default router;
