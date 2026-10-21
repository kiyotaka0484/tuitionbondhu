import { createRouter } from "../../lib/router.js";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { ok } from "../../lib/response.js";
import { validate } from "../../middleware/validate.js";
import { requireAuth, requirePermission, requireTenantAccess } from "../../middleware/auth.js";
import { PERMISSIONS } from "../auth/permissions.js";
import { expireOverdueCirculars } from "../circulars/service.js";
import { toMoneyString } from "../../lib/money.js";

const router = createRouter();

router.use(requireAuth, requireTenantAccess);

router.get(
  "/",
  requirePermission(PERMISSIONS.reportsView),
  validate({ query: z.object({ days: z.coerce.number().int().min(7).max(365).default(30) }) }),
  async (req, res) => {
    const tenantId = req.tenant!.id;
    const days = Number((req.query as Record<string, unknown>).days ?? 30);
    const since = new Date(Date.now() - days * 24 * 60 * 60 * 1000);

    await expireOverdueCirculars();

    const [
      circularCounts,
      applicationCounts,
      applicationTotal,
      applicationsSince,
      placementCounts,
      placementsSince,
      feeSummary,
      lowResponse,
      upcomingFollowUps,
      recentActivity,
      tutorCount,
      guardianCount,
    ] = await Promise.all([
      prisma.tuitionCircular.groupBy({ by: ["status"], where: { tenantId }, _count: { _all: true } }),
      prisma.tuitionApplication.groupBy({ by: ["status"], where: { tenantId }, _count: { _all: true } }),
      prisma.tuitionApplication.count({ where: { tenantId } }),
      prisma.tuitionApplication.count({ where: { tenantId, createdAt: { gte: since } } }),
      prisma.placement.groupBy({ by: ["status"], where: { tenantId }, _count: { _all: true } }),
      prisma.placement.count({ where: { tenantId, createdAt: { gte: since } } }),
      prisma.tenantFeeSummary.findUnique({ where: { tenantId } }),
      prisma.tuitionCircular.findMany({
        where: { tenantId, status: "PUBLISHED", applications: { none: {} } },
        select: { id: true, title: true, referenceCode: true, publishedAt: true, deadline: true },
        orderBy: { publishedAt: "asc" },
        take: 10,
      }),
      prisma.placement.findMany({
        where: { tenantId, followUpAt: { not: null, gte: new Date() } },
        select: { id: true, followUpAt: true, agreedSalary: true, status: true, tutorProfile: { select: { fullName: true } } },
        orderBy: { followUpAt: "asc" },
        take: 10,
      }),
      prisma.auditLog.findMany({
        where: { tenantId },
        include: { actor: { select: { fullName: true } } },
        orderBy: { createdAt: "desc" },
        take: 12,
      }),
      prisma.tutorProfile.count({ where: { homeTenantId: tenantId } }),
      prisma.guardianProfile.count({ where: { homeTenantId: tenantId } }),
    ]);

    const circularStatus = Object.fromEntries(circularCounts.map((entry) => [entry.status, entry._count._all]));
    const applicationStatus = Object.fromEntries(applicationCounts.map((entry) => [entry.status, entry._count._all]));
    const placementStatus = Object.fromEntries(placementCounts.map((entry) => [entry.status, entry._count._all]));

    const shortlisted = applicationStatus.SHORTLISTED ?? 0;
    const selected = applicationStatus.SELECTED ?? 0;
    const confirmed = applicationStatus.PLACEMENT_CONFIRMED ?? 0;
    const reachedShortlist = shortlisted + selected + confirmed;
    const conversionRate = applicationTotal === 0 ? 0 : Math.round(((selected + confirmed) / applicationTotal) * 1000) / 10;

    const { applicationTrend, placementTrend } = await buildTrends(tenantId, days);

    ok(res, {
      window: { days, since },
      circulars: {
        active: circularStatus.PUBLISHED ?? 0,
        draft: circularStatus.DRAFT ?? 0,
        pendingReview: circularStatus.PENDING_REVIEW ?? 0,
        paused: circularStatus.PAUSED ?? 0,
        filled: circularStatus.FILLED ?? 0,
        expired: (circularStatus.EXPIRED ?? 0) + (circularStatus.CANCELLED ?? 0),
        total: Object.values(circularStatus).reduce((sum, value) => sum + value, 0),
      },
      applications: {
        total: applicationTotal,
        newSince: applicationsSince,
        byStatus: applicationStatus,
        shortlisted,
        pendingGuardianDecision: applicationStatus.GUARDIAN_REVIEW ?? 0,
        conversionRate,
        shortlistedRate: applicationTotal === 0 ? 0 : Math.round((reachedShortlist / applicationTotal) * 1000) / 10,
      },
      placements: {
        total: Object.values(placementStatus).reduce((sum, value) => sum + value, 0),
        confirmed: placementStatus.CONFIRMED ?? 0,
        active: placementStatus.ACTIVE ?? 0,
        completed: placementStatus.COMPLETED ?? 0,
        pendingConfirmation: placementStatus.PENDING_CONFIRMATION ?? 0,
        newSince: placementsSince,
        byStatus: placementStatus,
      },
      fees: {
        outstanding: toMoneyString(feeSummary?.outstanding ?? 0),
        collected: toMoneyString(feeSummary?.totalCollected ?? 0),
        billed: toMoneyString(feeSummary?.totalBilled ?? 0),
      },
      people: { tutors: tutorCount, guardians: guardianCount },
      lowResponseCirculars: lowResponse,
      upcomingFollowUps: upcomingFollowUps.map((placement) => ({
        ...placement,
        agreedSalary: toMoneyString(placement.agreedSalary),
      })),
      recentActivity: recentActivity.map((entry) => ({
        id: entry.id,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId,
        actor: entry.actor?.fullName ?? "System",
        createdAt: entry.createdAt,
      })),
      trends: { applications: applicationTrend, placements: placementTrend },
    });
  },
);

async function buildTrends(tenantId: string, days: number) {
  const months = Math.min(12, Math.max(3, Math.ceil(days / 30)));
  const buckets: Array<{ key: string; from: Date; to: Date }> = [];
  const now = new Date();
  for (let index = months - 1; index >= 0; index -= 1) {
    const to = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const from = new Date(now.getFullYear(), now.getMonth() - index, 1);
    buckets.push({ key: `${from.getFullYear()}-${String(from.getMonth() + 1).padStart(2, "0")}`, from, to });
  }

  const applicationTrend: Array<{ month: string; count: number }> = [];
  const placementTrend: Array<{ month: string; count: number }> = [];

  for (const bucket of buckets) {
    const [applications, placements] = await Promise.all([
      prisma.tuitionApplication.count({
        where: { tenantId, createdAt: { gte: bucket.from, lt: bucket.to } },
      }),
      prisma.placement.count({
        where: { tenantId, createdAt: { gte: bucket.from, lt: bucket.to } },
      }),
    ]);
    applicationTrend.push({ month: bucket.key, count: applications });
    placementTrend.push({ month: bucket.key, count: placements });
  }

  return { applicationTrend, placementTrend };
}

export default router;
