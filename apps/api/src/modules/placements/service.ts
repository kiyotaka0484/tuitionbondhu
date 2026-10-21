import type { Prisma } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { calculateAgencyFee, toMoneyString, type FeePolicy } from "../../lib/money.js";
import { badRequest, conflict, notFound } from "../../lib/errors.js";
import { recordAudit } from "../audit/service.js";
import { notify } from "../../services/notifications.js";

export type CreatePlacementInput = {
  applicationId?: string;
  circularId: string;
  tutorProfileId: string;
  guardianProfileId: string;
  agreedSalary: number | string;
  startDate: Date;
  schedule?: Record<string, unknown>;
  notes?: string;
  actorUserId: string;
};

/**
 * Creates a placement together with the agency fee that belongs to it.
 *
 * The fee is calculated from the tenant's own fee policy and the version of
 * that policy is stored on the fee row, so the amount that was shown can
 * always be explained later. Nothing is ever marked as paid automatically.
 */
export async function createPlacement(tenantId: string, input: CreatePlacementInput) {
  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) throw notFound("The agency could not be found.");

  const circular = await prisma.tuitionCircular.findFirst({ where: { id: input.circularId, tenantId } });
  if (!circular) throw notFound("That tuition circular could not be found.");

  const tutor = await prisma.tutorProfile.findUnique({ where: { id: input.tutorProfileId } });
  if (!tutor) throw notFound("That tutor could not be found.");

  const guardian = await prisma.guardianProfile.findUnique({ where: { id: input.guardianProfileId } });
  if (!guardian) throw notFound("That guardian could not be found.");

  const application = input.applicationId
    ? await prisma.tuitionApplication.findFirst({ where: { id: input.applicationId, tenantId } })
    : null;
  if (input.applicationId && !application) throw notFound("That application could not be found.");

  const existing = await prisma.placement.findFirst({
    where: { tenantId, circularId: circular.id, tutorProfileId: tutor.id, status: { notIn: ["CANCELLED"] } },
  });
  if (existing) {
    throw conflict("A placement for this tutor and circular already exists.");
  }

  const policy = (tenant.feePolicy ?? {}) as FeePolicy;
  const breakdown = calculateAgencyFee(policy, input.agreedSalary, { firstPlacement: true });

  const placement = await prisma.$transaction(async (tx) => {
    const created_ = await tx.placement.create({
      data: {
        tenantId,
        circularId: circular.id,
        tutorProfileId: tutor.id,
        guardianProfileId: guardian.id,
        agreedSalary: input.agreedSalary,
        startDate: input.startDate,
        schedule: (input.schedule ?? {}) as never,
        status: "PENDING_CONFIRMATION",
        confirmationDetails: {
          feeDisclosure: breakdown,
          note: input.notes ?? null,
        },
      },
    });

    await tx.agencyFee.create({
      data: {
        tenantId,
        placementId: created_.id,
        feeType: "MANUAL",
        amount: breakdown.total,
        currency: tenant.currency,
        policyVersion: breakdown.policyVersion,
        status: "PENDING",
        recordedById: input.actorUserId,
      },
    });

    if (application) {
      await tx.tuitionApplication.update({
        where: { id: application.id },
        data: { status: "PLACEMENT_CONFIRMED" },
      });
      await tx.applicationStatusEvent.create({
        data: {
          tenantId,
          applicationId: application.id,
          fromStatus: application.status,
          toStatus: "PLACEMENT_CONFIRMED",
          actorUserId: input.actorUserId,
          note: "Placement recorded",
        },
      });
    }

    if (circular.status === "PUBLISHED") {
      await tx.tuitionCircular.update({ where: { id: circular.id }, data: { status: "FILLED" } });
    }

    return created_;
  });

  await refreshFeeSummary(tenantId);

  await recordAudit({
    actorUserId: input.actorUserId,
    tenantId,
    action: "placement.created",
    entityType: "Placement",
    entityId: placement.id,
    metadata: { agreedSalary: toMoneyString(input.agreedSalary), feeAmount: breakdown.total },
  });

  await notify({
    userId: tutor.userId,
    tenantId,
    type: "PLACEMENT_UPDATED",
    params: { circularTitle: circular.title },
    link: "/tutor/applications",
  });

  return { placement, feeBreakdown: breakdown };
}

export async function refreshFeeSummary(tenantId: string) {
  const fees = await prisma.agencyFee.findMany({ where: { tenantId } });
  let billed = 0;
  let collected = 0;
  for (const fee of fees) {
    const amount = fee.amount.toNumber();
    if (fee.status === "WAIVED") continue;
    billed += amount;
    if (fee.status === "PAID") collected += amount;
  }
  await prisma.tenantFeeSummary.upsert({
    where: { tenantId },
    create: {
      tenantId,
      totalBilled: billed,
      totalCollected: collected,
      outstanding: billed - collected,
    },
    update: {
      totalBilled: billed,
      totalCollected: collected,
      outstanding: billed - collected,
    },
  });
  return { billed, collected, outstanding: billed - collected };
}

export type PlacementTransition = {
  from: string;
  to: string;
};

export const PLACEMENT_TRANSITIONS: Record<string, string[]> = {
  PENDING_CONFIRMATION: ["CONFIRMED", "CANCELLED"],
  CONFIRMED: ["ACTIVE", "CANCELLED", "REPLACEMENT_REQUESTED"],
  ACTIVE: ["COMPLETED", "CANCELLED", "REPLACEMENT_REQUESTED"],
  COMPLETED: [],
  CANCELLED: [],
  REPLACEMENT_REQUESTED: ["CANCELLED", "CONFIRMED"],
};

export function canTransitionPlacement(from: string, to: string): boolean {
  if (from === to) return false;
  return (PLACEMENT_TRANSITIONS[from] ?? []).includes(to);
}

export function assertFeeEvidence(status: string, evidence: { paymentMethod?: string; paymentReference?: string }) {
  if (status !== "PAID") return;
  if (!evidence.paymentMethod || !evidence.paymentReference || evidence.paymentReference.trim().length < 3) {
    throw badRequest(
      "A payment method and a payment reference of at least three characters are required before a fee can be marked as paid.",
    );
  }
}

export type FeeWithPlacement = Prisma.AgencyFeeGetPayload<{
  include: { placement: { include: { circular: true; tutorProfile: true; guardianProfile: true } } };
}>;
