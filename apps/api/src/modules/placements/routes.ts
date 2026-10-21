import { createRouter } from "../../lib/router.js";
import { z } from "zod";
import type { PlacementStatus } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { conflict, forbidden, notFound } from "../../lib/errors.js";
import { ok, created } from "../../lib/response.js";
import { validate } from "../../middleware/validate.js";
import { requireAuth, requirePermission, requireTenantAccess } from "../../middleware/auth.js";
import { PERMISSIONS } from "../auth/permissions.js";
import { optionalText } from "../../validation/common.js";
import { parsePaging, pageMeta } from "../../lib/pagination.js";
import { recordAudit } from "../audit/service.js";
import { notify } from "../../services/notifications.js";
import {
  assertFeeEvidence,
  canTransitionPlacement,
  createPlacement,
  PLACEMENT_TRANSITIONS,
  refreshFeeSummary,
} from "./service.js";
import { toMoneyString } from "../../lib/money.js";

const router = createRouter();

router.use(requireAuth, requireTenantAccess);

const placementBodySchema = z.object({
  applicationId: z.string().optional(),
  circularId: z.string().min(1),
  tutorProfileId: z.string().min(1),
  guardianProfileId: z.string().min(1),
  agreedSalary: z.coerce.number().min(0).max(10_000_000),
  startDate: z.coerce.date(),
  schedule: z.record(z.string(), z.unknown()).optional(),
  notes: optionalText(1000),
});

router.get(
  "/",
  requirePermission(PERMISSIONS.placementRead),
  validate({
    query: z.object({
      status: z.string().optional(),
      tutorId: z.string().optional(),
      guardianId: z.string().optional(),
      followUp: z.coerce.boolean().optional(),
      page: z.coerce.number().optional(),
      pageSize: z.coerce.number().optional(),
    }),
  }),
  async (req, res) => {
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
      ...(statuses?.length ? { status: { in: statuses as PlacementStatus[] } } : {}),
      ...(query.tutorId ? { tutorProfileId: String(query.tutorId) } : {}),
      ...(query.guardianId ? { guardianProfileId: String(query.guardianId) } : {}),
      ...(query.followUp ? { followUpAt: { not: null } } : {}),
    };

    const [items, total, statusCounts] = await Promise.all([
      prisma.placement.findMany({
        where,
        include: {
          circular: { select: { id: true, title: true, referenceCode: true, classLevel: true, subjects: true } },
          tutorProfile: { select: { id: true, fullName: true, userId: true } },
          guardianProfile: { select: { id: true, fullName: true, userId: true } },
          fees: { select: { id: true, amount: true, status: true, currency: true, policyVersion: true, agreedAt: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take,
      }),
      prisma.placement.count({ where }),
      prisma.placement.groupBy({ by: ["status"], where: { tenantId }, _count: { _all: true } }),
    ]);

    ok(res, {
      placements: items.map((item) => ({
        ...item,
        agreedSalary: toMoneyString(item.agreedSalary),
        fees: item.fees.map((fee) => ({ ...fee, amount: toMoneyString(fee.amount) })),
      })),
      meta: pageMeta(page, pageSize, total),
      statusCounts: Object.fromEntries(statusCounts.map((entry) => [entry.status, entry._count._all])),
    });
  },
);

router.post(
  "/",
  requirePermission(PERMISSIONS.placementCreate),
  validate({ body: placementBodySchema }),
  async (req, res) => {
    const input = req.body as z.infer<typeof placementBodySchema>;
    const { placement, feeBreakdown } = await createPlacement(req.tenant!.id, {
      ...input,
      actorUserId: req.auth!.user.id,
    });
    created(res, {
      placement: { ...placement, agreedSalary: toMoneyString(placement.agreedSalary) },
      fee: feeBreakdown,
    });
  },
);

router.get("/:id", requirePermission(PERMISSIONS.placementRead), validate({ params: z.object({ id: z.string().min(1) }) }), async (req, res) => {
  const { id } = req.params as { id: string };
  const placement = await prisma.placement.findFirst({
    where: { id, tenantId: req.tenant!.id },
    include: {
      circular: true,
      tutorProfile: true,
      guardianProfile: true,
      fees: true,
      notes: { include: { author: { select: { fullName: true } } }, orderBy: { createdAt: "desc" } },
    },
  });
  if (!placement) throw notFound("That placement could not be found.");

  ok(res, {
    placement: {
      ...placement,
      agreedSalary: toMoneyString(placement.agreedSalary),
      fees: placement.fees.map((fee) => ({ ...fee, amount: toMoneyString(fee.amount) })),
    },
  });
});

router.patch(
  "/:id/status",
  requirePermission(PERMISSIONS.placementUpdate),
  validate({
    params: z.object({ id: z.string().min(1) }),
    body: z.object({
      status: z.enum(["PENDING_CONFIRMATION", "CONFIRMED", "ACTIVE", "COMPLETED", "CANCELLED", "REPLACEMENT_REQUESTED"]),
      reason: optionalText(600),
      followUpAt: z.coerce.date().nullable().optional(),
      confirmationDetails: z.record(z.string(), z.unknown()).optional(),
    }),
  }),
  async (req, res) => {
    const { id } = req.params as { id: string };
    const { status, reason, followUpAt, confirmationDetails } = req.body as {
      status: string;
      reason?: string;
      followUpAt?: Date | null;
      confirmationDetails?: Record<string, unknown>;
    };

    const placement = await prisma.placement.findFirst({
      where: { id, tenantId: req.tenant!.id },
      include: { circular: { select: { title: true } }, tutorProfile: { select: { userId: true } }, guardianProfile: { select: { userId: true } } },
    });
    if (!placement) throw notFound("That placement could not be found.");

    if (!canTransitionPlacement(placement.status, status)) {
      throw conflict(`A placement cannot move from "${placement.status}" to "${status}".`);
    }

    if (status === "CONFIRMED" && !placement.confirmationDetails) {
      throw conflict("The placement has no confirmation details.");
    }

    const updated = await prisma.placement.update({
      where: { id: placement.id },
      data: {
        status: status as never,
        ...(followUpAt !== undefined ? { followUpAt } : {}),
        ...(reason ? { cancelledReason: reason } : {}),
        ...(confirmationDetails
          ? { confirmationDetails: { ...(placement.confirmationDetails as object), ...confirmationDetails } as never }
          : {}),
      },
    });

    await recordAudit({
      actorUserId: req.auth!.user.id,
      tenantId: req.tenant!.id,
      action: `placement.${status.toLowerCase()}`,
      entityType: "Placement",
      entityId: placement.id,
      metadata: { from: placement.status, to: status, reason: reason ?? null },
      ipAddress: req.ip,
    });

    if (status === "CONFIRMED" || status === "ACTIVE") {
      await notify({
        userId: placement.tutorProfile.userId,
        tenantId: req.tenant!.id,
        type: "PLACEMENT_CONFIRMED",
        params: { circularTitle: placement.circular?.title ?? "your tuition" },
        link: "/tutor/applications",
      });
      await notify({
        userId: placement.guardianProfile.userId,
        tenantId: req.tenant!.id,
        type: "PLACEMENT_CONFIRMED",
        params: { circularTitle: placement.circular?.title ?? "your tuition" },
        link: "/guardian/requests",
      });
    }

    ok(res, { placement: { ...updated, agreedSalary: toMoneyString(updated.agreedSalary) } });
  },
);

router.post(
  "/:id/notes",
  requirePermission(PERMISSIONS.placementRead),
  validate({
    params: z.object({ id: z.string().min(1) }),
    body: z.object({
      body: z.string().trim().min(1, "Write a note.").max(2000),
      visibility: z.enum(["INTERNAL", "AGENCY", "GUARDIAN", "TUTOR"]).default("INTERNAL"),
    }),
  }),
  async (req, res) => {
    const { id } = req.params as { id: string };
    const { body, visibility } = req.body as { body: string; visibility: string };

    const placement = await prisma.placement.findFirst({ where: { id, tenantId: req.tenant!.id } });
    if (!placement) throw notFound("That placement could not be found.");
    if (visibility !== "INTERNAL" && !req.auth!.permissions.has(PERMISSIONS.placementUpdate)) {
      throw forbidden("Only staff who can manage placements can write shared notes.");
    }

    const note = await prisma.placementNote.create({
      data: {
        tenantId: req.tenant!.id,
        placementId: placement.id,
        authorUserId: req.auth!.user.id,
        body,
        visibility,
      },
    });

    created(res, { note });
  },
);

// ---------------------------------------------------------------------------
// Fees
// ---------------------------------------------------------------------------

router.get(
  "/fees/all",
  requirePermission(PERMISSIONS.feeRead),
  async (req, res) => {
    const fees = await prisma.agencyFee.findMany({
      where: { tenantId: req.tenant!.id },
      include: {
        placement: {
          select: {
            id: true,
            agreedSalary: true,
            tutorProfile: { select: { fullName: true } },
            guardianProfile: { select: { fullName: true } },
            circular: { select: { title: true, referenceCode: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const summary = await prisma.tenantFeeSummary.findUnique({ where: { tenantId: req.tenant!.id } });

    ok(res, {
      fees: fees.map((fee) => ({
        ...fee,
        amount: toMoneyString(fee.amount),
        placement: { ...fee.placement, agreedSalary: toMoneyString(fee.placement.agreedSalary) },
      })),
      summary: summary
        ? {
            totalBilled: toMoneyString(summary.totalBilled),
            totalCollected: toMoneyString(summary.totalCollected),
            outstanding: toMoneyString(summary.outstanding),
          }
        : null,
    });
  },
);

router.patch(
  "/fees/:feeId",
  requirePermission(PERMISSIONS.feeUpdate),
  validate({
    params: z.object({ feeId: z.string().min(1) }),
    body: z.object({
      status: z.enum(["PENDING", "AGREED", "PAID", "WAIVED", "DISPUTED"]),
      paymentMethod: z
        .enum(["MANUAL_CASH", "BKASH", "NAGAD", "ROCKET", "BANK_TRANSFER", "CARD", "OTHER"])
        .optional(),
      paymentReference: optionalText(120),
      paymentNote: optionalText(600),
      amount: z.coerce.number().min(0).max(10_000_000).optional(),
    }),
  }),
  async (req, res) => {
    const { feeId } = req.params as { feeId: string };
    const body = req.body as {
      status: string;
      paymentMethod?: string;
      paymentReference?: string;
      paymentNote?: string;
      amount?: number;
    };

    const fee = await prisma.agencyFee.findFirst({ where: { id: feeId, tenantId: req.tenant!.id } });
    if (!fee) throw notFound("That fee record could not be found.");

    if (body.status === "PAID") {
      if (!req.auth!.permissions.has(PERMISSIONS.feeRecordPayment)) {
        throw forbidden("Only the agency owner can record a payment.");
      }
      assertFeeEvidence(body.status, {
        paymentMethod: body.paymentMethod,
        paymentReference: body.paymentReference,
      });
    }

    const updated = await prisma.agencyFee.update({
      where: { id: fee.id },
      data: {
        status: body.status as never,
        ...(body.amount !== undefined ? { amount: body.amount } : {}),
        ...(body.paymentMethod ? { paymentMethod: body.paymentMethod as never } : {}),
        ...(body.paymentReference !== undefined ? { paymentReference: body.paymentReference } : {}),
        ...(body.paymentNote !== undefined ? { paymentNote: body.paymentNote } : {}),
        ...(body.status === "AGREED" && !fee.agreedAt ? { agreedAt: new Date() } : {}),
        recordedById: req.auth!.user.id,
      },
    });

    await refreshFeeSummary(req.tenant!.id);

    await recordAudit({
      actorUserId: req.auth!.user.id,
      tenantId: req.tenant!.id,
      action: "fee.status_changed",
      entityType: "AgencyFee",
      entityId: fee.id,
      metadata: {
        from: fee.status,
        to: body.status,
        amount: toMoneyString(updated.amount),
        paymentMethod: body.paymentMethod ?? null,
        hasReference: Boolean(body.paymentReference),
      },
      ipAddress: req.ip,
    });

    ok(res, { fee: { ...updated, amount: toMoneyString(updated.amount) } });
  },
);

export { PLACEMENT_TRANSITIONS };
export default router;
