import { Router } from "express";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { forbidden, notFound } from "../../lib/errors.js";
import { ok } from "../../lib/response.js";
import { validate } from "../../middleware/validate.js";
import { requireAuth, requirePermission, requireTenantAccess } from "../../middleware/auth.js";
import { PERMISSIONS } from "../auth/permissions.js";
import { optionalText } from "../../validation/common.js";
import { recordAudit } from "../audit/service.js";
import { notify } from "../../services/notifications.js";
import { createRouter } from "../../lib/router.js";

const router = createRouter();

router.use(requireAuth, requireTenantAccess);

router.get(
  "/tutors",
  requirePermission(PERMISSIONS.tutorRead),
  validate({
    query: z.object({
      q: z.string().trim().max(120).optional(),
      verification: z.string().optional(),
      page: z.coerce.number().optional(),
      pageSize: z.coerce.number().optional(),
    }),
  }),
  async (req, res) => {
    const tenantId = req.tenant!.id;
    const query = req.query as Record<string, unknown>;
    const page = Number(query.page ?? 1);
    const pageSize = Math.min(Number(query.pageSize ?? 20), 100);
    const skip = (page - 1) * pageSize;

    const where = {
      homeTenantId: tenantId,
      ...(query.verification ? { verificationStatus: String(query.verification) as never } : {}),
      ...(query.q
        ? {
            OR: [
              { fullName: { contains: String(query.q), mode: "insensitive" as const } },
              { institution: { contains: String(query.q), mode: "insensitive" as const } },
              { preferredSubjects: { has: String(query.q) } },
            ],
          }
        : {}),
    };

    const [items, total] = await Promise.all([
      prisma.tutorProfile.findMany({
        where,
        include: {
          user: { select: { id: true, email: true, accountStatus: true, createdAt: true } },
          _count: { select: { applications: true, placements: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
      prisma.tutorProfile.count({ where }),
    ]);

    ok(res, {
      tutors: items.map((tutor) => ({
        id: tutor.id,
        fullName: tutor.fullName,
        email: tutor.user.email,
        institution: tutor.institution,
        department: tutor.department,
        degree: tutor.degree,
        preferredSubjects: tutor.preferredSubjects,
        preferredClasses: tutor.preferredClasses,
        teachingModes: tutor.teachingModes,
        verificationStatus: tutor.verificationStatus,
        verificationNote: tutor.verificationNote,
        profileCompletion: tutor.profileCompletion,
        accountStatus: tutor.accountStatus,
        expectedSalary: tutor.expectedSalary?.toString() ?? null,
        applications: tutor._count.applications,
        placements: tutor._count.placements,
        createdAt: tutor.createdAt,
      })),
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
        hasNext: page * pageSize < total,
        hasPrev: page > 1,
      },
    });
  },
);

router.patch(
  "/tutors/:id/verification",
  requirePermission(PERMISSIONS.tutorVerify),
  validate({
    params: z.object({ id: z.string().min(1) }),
    body: z.object({
      status: z.enum(["NOT_VERIFIED", "PENDING", "VERIFIED", "REJECTED"]),
      note: optionalText(600),
    }),
  }),
  async (req, res) => {
    const { id } = req.params as { id: string };
    const { status, note } = req.body as { status: string; note?: string };

    const tutor = await prisma.tutorProfile.findFirst({
      where: { id, homeTenantId: req.tenant!.id },
      include: { user: { select: { id: true, email: true } } },
    });
    if (!tutor) throw notFound("That tutor could not be found.");

    const updated = await prisma.tutorProfile.update({
      where: { id: tutor.id },
      data: { verificationStatus: status as never, verificationNote: note ?? null },
    });

    await recordAudit({
      actorUserId: req.auth!.user.id,
      tenantId: req.tenant!.id,
      action: "tutor.verification_updated",
      entityType: "TutorProfile",
      entityId: tutor.id,
      metadata: { from: tutor.verificationStatus, to: status, note: note ?? null },
      ipAddress: req.ip,
    });

    await notify({
      userId: tutor.user.id,
      tenantId: req.tenant!.id,
      type: "MODERATION_ACTION",
      params: { status },
      inAppOnly: true,
    });

    ok(res, { tutor: updated });
  },
);

router.patch(
  "/tutors/:id/suspend",
  requirePermission(PERMISSIONS.tutorSuspend),
  validate({
    params: z.object({ id: z.string().min(1) }),
    body: z.object({ suspended: z.boolean(), reason: optionalText(600) }),
  }),
  async (req, res) => {
    const { id } = req.params as { id: string };
    const { suspended, reason } = req.body as { suspended: boolean; reason?: string };

    const tutor = await prisma.tutorProfile.findFirst({
      where: { id, homeTenantId: req.tenant!.id },
      include: { user: { select: { id: true } } },
    });
    if (!tutor) throw notFound("That tutor could not be found.");

    await prisma.$transaction(async (tx) => {
      await tx.tutorProfile.update({
        where: { id: tutor.id },
        data: { accountStatus: suspended ? "SUSPENDED" : "ACTIVE" },
      });
      if (suspended) {
        await tx.session.deleteMany({ where: { userId: tutor.user.id } });
      }
    });

    await recordAudit({
      actorUserId: req.auth!.user.id,
      tenantId: req.tenant!.id,
      action: suspended ? "tutor.suspended" : "tutor.reactivated",
      entityType: "TutorProfile",
      entityId: tutor.id,
      metadata: { reason: reason ?? null },
      ipAddress: req.ip,
    });

    ok(res, { suspended });
  },
);

router.get(
  "/guardians",
  requirePermission(PERMISSIONS.guardianRead),
  validate({
    query: z.object({
      q: z.string().trim().max(120).optional(),
      page: z.coerce.number().optional(),
      pageSize: z.coerce.number().optional(),
    }),
  }),
  async (req, res) => {
    const tenantId = req.tenant!.id;
    const query = req.query as Record<string, unknown>;
    const page = Number(query.page ?? 1);
    const pageSize = Math.min(Number(query.pageSize ?? 20), 100);
    const skip = (page - 1) * pageSize;

    const where = {
      homeTenantId: tenantId,
      ...(query.q ? { fullName: { contains: String(query.q), mode: "insensitive" as const } } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.guardianProfile.findMany({
        where,
        include: {
          user: { select: { id: true, email: true, accountStatus: true, phone: true, createdAt: true } },
          _count: { select: { requests: true, placements: true } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
      prisma.guardianProfile.count({ where }),
    ]);

    ok(res, {
      guardians: items.map((guardian) => ({
        id: guardian.id,
        fullName: guardian.fullName,
        email: guardian.user.email,
        phone: guardian.user.phone,
        relationship: guardian.relationship,
        studentCount: guardian.studentCount,
        consentStatus: guardian.consentStatus,
        accountStatus: guardian.user.accountStatus,
        requests: guardian._count.requests,
        placements: guardian._count.placements,
        createdAt: guardian.createdAt,
      })),
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
        hasNext: page * pageSize < total,
        hasPrev: page > 1,
      },
    });
  },
);

router.get(
  "/requests",
  requirePermission(PERMISSIONS.requestRead),
  validate({
    query: z.object({
      status: z.string().optional(),
      page: z.coerce.number().optional(),
      pageSize: z.coerce.number().optional(),
    }),
  }),
  async (req, res) => {
    const tenantId = req.tenant!.id;
    const query = req.query as Record<string, unknown>;
    const page = Number(query.page ?? 1);
    const pageSize = Math.min(Number(query.pageSize ?? 20), 100);
    const skip = (page - 1) * pageSize;

    const where = {
      tenantId,
      ...(query.status ? { status: String(query.status) as never } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.tuitionRequest.findMany({
        where,
        include: {
          guardianProfile: { select: { id: true, fullName: true, user: { select: { email: true } } } },
        },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
      prisma.tuitionRequest.count({ where }),
    ]);

    ok(res, {
      requests: items.map((request) => ({
        id: request.id,
        referenceCode: request.referenceCode,
        title: request.title,
        curriculum: request.curriculum,
        classLevel: request.classLevel,
        subjects: request.subjects,
        budgetMin: request.budgetMin?.toString() ?? null,
        budgetMax: request.budgetMax?.toString() ?? null,
        teachingMode: request.teachingMode,
        division: request.division,
        district: request.district,
        locality: request.locality,
        details: request.details,
        status: request.status,
        createdAt: request.createdAt,
        guardian: {
          id: request.guardianProfile.id,
          fullName: request.guardianProfile.fullName,
          email: request.guardianProfile.user.email,
        },
      })),
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
        hasNext: page * pageSize < total,
        hasPrev: page > 1,
      },
    });
  },
);

router.get(
  "/audit",
  requirePermission(PERMISSIONS.auditView),
  validate({
    query: z.object({
      action: z.string().optional(),
      page: z.coerce.number().optional(),
      pageSize: z.coerce.number().optional(),
    }),
  }),
  async (req, res) => {
    const query = req.query as Record<string, unknown>;
    const page = Number(query.page ?? 1);
    const pageSize = Math.min(Number(query.pageSize ?? 30), 100);
    const skip = (page - 1) * pageSize;

    const where = {
      tenantId: req.tenant!.id,
      ...(query.action ? { action: { contains: String(query.action) } } : {}),
    };

    const [items, total] = await Promise.all([
      prisma.auditLog.findMany({
        where,
        include: { actor: { select: { id: true, fullName: true, email: true } } },
        orderBy: { createdAt: "desc" },
        skip,
        take: pageSize,
      }),
      prisma.auditLog.count({ where }),
    ]);

    ok(res, {
      logs: items,
      meta: {
        page,
        pageSize,
        total,
        totalPages: Math.max(1, Math.ceil(total / pageSize)),
        hasNext: page * pageSize < total,
        hasPrev: page > 1,
      },
    });
  },
);

export default router;
