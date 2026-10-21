import { createRouter } from "../../lib/router.js";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { conflict, forbidden, notFound, badRequest } from "../../lib/errors.js";
import { ok, created } from "../../lib/response.js";
import { validate } from "../../middleware/validate.js";
import { requireAuth } from "../../middleware/auth.js";
import { optionalText, shortText } from "../../validation/common.js";
import { ensureTutorProfile, profileCompletionForTutor, publicTutorView } from "./service.js";
import { recordAudit } from "../audit/service.js";
import { notify } from "../../services/notifications.js";
import { toMoneyString } from "../../lib/money.js";

const router = createRouter();

router.use(requireAuth);

const profileSchema = z.object({
  institution: optionalText(120),
  department: optionalText(120),
  degree: optionalText(80),
  studyYear: optionalText(40),
  graduationStatus: optionalText(60),
  experienceYears: z.coerce.number().int().min(0).max(60).optional(),
  preferredSubjects: z.array(z.string().trim().min(1).max(80)).max(30).optional(),
  preferredClasses: z.array(z.string().trim().min(1).max(60)).max(20).optional(),
  curricula: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  preferredAreas: z.array(z.object({ division: z.string().max(80), district: z.string().max(80), locality: z.string().max(120).optional() })).max(20).optional(),
  maxTravelKm: z.coerce.number().int().min(0).max(500).nullable().optional(),
  teachingModes: z.array(z.enum(["HOME", "ONLINE", "HYBRID"])).max(3).optional(),
  availability: z.record(z.string(), z.array(z.string())).optional(),
  expectedSalary: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
  languages: z.array(z.string().trim().min(1).max(40)).max(10).optional(),
  introduction: optionalText(2000),
  qualifications: z.array(z.object({ title: z.string().trim().max(160), institution: z.string().trim().max(160).optional(), year: z.string().trim().max(10).optional() })).max(20).optional(),
  photoUrl: optionalText(300),
});

router.get("/profile", async (req, res) => {
  const profile = await ensureTutorProfile(req.auth!.user.id, req.auth!.user.fullName);
  ok(res, { profile });
});

router.patch("/profile", validate({ body: profileSchema }), async (req, res) => {
  const input = req.body as z.infer<typeof profileSchema>;
  const current = await ensureTutorProfile(req.auth!.user.id, req.auth!.user.fullName);

  if (current.verificationStatus === "VERIFIED" && input.degree !== undefined && input.degree !== current.degree) {
    throw forbidden("A verified qualification cannot be changed. Ask support to update it.");
  }

  const merged = {
    institution: input.institution ?? current.institution,
    department: input.department ?? current.department,
    degree: input.degree ?? current.degree,
    studyYear: input.studyYear ?? current.studyYear,
    preferredSubjects: input.preferredSubjects ?? current.preferredSubjects,
    preferredClasses: input.preferredClasses ?? current.preferredClasses,
    teachingModes: input.teachingModes ?? current.teachingModes,
    introduction: input.introduction ?? current.introduction,
    availability: input.availability ?? current.availability,
  };

  const profile = await prisma.tutorProfile.update({
    where: { id: current.id },
    data: {
      ...(input.institution !== undefined ? { institution: input.institution ?? null } : {}),
      ...(input.department !== undefined ? { department: input.department ?? null } : {}),
      ...(input.degree !== undefined ? { degree: input.degree ?? null } : {}),
      ...(input.studyYear !== undefined ? { studyYear: input.studyYear ?? null } : {}),
      ...(input.graduationStatus !== undefined ? { graduationStatus: input.graduationStatus ?? null } : {}),
      ...(input.experienceYears !== undefined ? { experienceYears: input.experienceYears } : {}),
      ...(input.preferredSubjects !== undefined ? { preferredSubjects: input.preferredSubjects } : {}),
      ...(input.preferredClasses !== undefined ? { preferredClasses: input.preferredClasses } : {}),
      ...(input.curricula !== undefined ? { curricula: input.curricula } : {}),
      ...(input.preferredAreas !== undefined ? { preferredAreas: input.preferredAreas as never } : {}),
      ...(input.maxTravelKm !== undefined ? { maxTravelKm: input.maxTravelKm } : {}),
      ...(input.teachingModes !== undefined ? { teachingModes: input.teachingModes } : {}),
      ...(input.availability !== undefined ? { availability: input.availability as never } : {}),
      ...(input.expectedSalary !== undefined ? { expectedSalary: input.expectedSalary } : {}),
      ...(input.languages !== undefined ? { languages: input.languages } : {}),
      ...(input.introduction !== undefined ? { introduction: input.introduction ?? null } : {}),
      ...(input.qualifications !== undefined ? { qualifications: input.qualifications as never } : {}),
      ...(input.photoUrl !== undefined ? { photoUrl: input.photoUrl ?? null } : {}),
      profileCompletion: profileCompletionForTutor(merged),
    },
  });

  await recordAudit({
    actorUserId: req.auth!.user.id,
    action: "tutor.profile_updated",
    entityType: "TutorProfile",
    entityId: profile.id,
  });

  ok(res, { profile });
});

router.post("/verification-request", async (req, res) => {
  const profile = await ensureTutorProfile(req.auth!.user.id, req.auth!.user.fullName);
  if (profile.verificationStatus === "VERIFIED") {
    throw conflict("Your profile is already verified.");
  }
  if (profile.verificationStatus === "PENDING") {
    throw conflict("A verification request is already being reviewed.");
  }

  const updated = await prisma.tutorProfile.update({
    where: { id: profile.id },
    data: { verificationStatus: "PENDING", verificationNote: null },
  });

  await recordAudit({
    actorUserId: req.auth!.user.id,
    action: "tutor.verification_requested",
    entityType: "TutorProfile",
    entityId: profile.id,
  });

  ok(res, { profile: updated });
});

router.get("/applications", async (req, res) => {
  const profile = await ensureTutorProfile(req.auth!.user.id, req.auth!.user.fullName);
  const applications = await prisma.tuitionApplication.findMany({
    where: { tutorProfileId: profile.id },
    include: {
      circular: {
        select: {
          id: true,
          title: true,
          referenceCode: true,
          curriculum: true,
          classLevel: true,
          subjects: true,
          teachingMode: true,
          division: true,
          district: true,
          locality: true,
          salaryAmount: true,
          deadline: true,
          status: true,
        },
      },
      events: { orderBy: { createdAt: "desc" }, take: 10 },
    },
    orderBy: { createdAt: "desc" },
  });

  ok(res, { applications: applications.map((application) => ({ ...application, circular: { ...application.circular, salaryAmount: toMoneyString(application.circular.salaryAmount) } })) });
});

router.post("/circulars/:id/apply", validate({ params: z.object({ id: z.string().min(1) }), body: z.object({ coverMessage: optionalText(1200) }) }), async (req, res) => {
  const { id } = req.params as { id: string };
  const { coverMessage } = req.body as { coverMessage?: string };

  const circular = await prisma.tuitionCircular.findUnique({
    where: { id },
    include: { tenant: { select: { settings: true } } },
  });
  if (!circular) throw notFound("That tuition circular could not be found.");
  if (circular.status !== "PUBLISHED") {
    throw badRequest("This circular is not accepting applications.");
  }
  if (circular.deadline && circular.deadline.getTime() < Date.now()) {
    throw badRequest("The application deadline for this circular has passed.");
  }

  const profile = await ensureTutorProfile(req.auth!.user.id, req.auth!.user.fullName);
  if (profile.accountStatus === "SUSPENDED") {
    throw forbidden("Your account is suspended, so you cannot apply for tuition.");
  }

  const tenantSettings = (circular.tenant.settings ?? {}) as Record<string, unknown>;
  const allowDuplicates = Boolean(tenantSettings.allowDuplicateApplications);

  const existing = await prisma.tuitionApplication.findUnique({
    where: { circularId_tutorProfileId: { circularId: circular.id, tutorProfileId: profile.id } },
  });

  if (existing && !allowDuplicates) {
    const reopenable = existing.status === "WITHDRAWN" || existing.status === "REJECTED";
    if (!reopenable) {
      throw conflict("You have already applied for this circular.");
    }
    const reopened = await prisma.$transaction(async (tx) => {
      const updated = await tx.tuitionApplication.update({
        where: { id: existing.id },
        data: { status: "SUBMITTED", coverMessage: coverMessage ?? null, declineReason: null },
      });
      await tx.applicationStatusEvent.create({
        data: {
          tenantId: circular.tenantId,
          applicationId: existing.id,
          fromStatus: existing.status,
          toStatus: "SUBMITTED",
          actorUserId: req.auth!.user.id,
          note: "Application submitted again",
        },
      });
      return updated;
    });
    await notifyAgencyOfNewApplication(circular.tenantId, circular.id, circular.title, req.auth!.user.id);
    ok(res, { application: reopened });
    return;
  }

  const application = await prisma.$transaction(async (tx) => {
    const created_ = await tx.tuitionApplication.create({
      data: {
        tenantId: circular.tenantId,
        circularId: circular.id,
        tutorProfileId: profile.id,
        status: "SUBMITTED",
        coverMessage: coverMessage ?? null,
      },
    });
    await tx.applicationStatusEvent.create({
      data: {
        tenantId: circular.tenantId,
        applicationId: created_.id,
        toStatus: "SUBMITTED",
        actorUserId: req.auth!.user.id,
        note: "Application submitted",
      },
    });
    return created_;
  });

  await notifyAgencyOfNewApplication(circular.tenantId, circular.id, circular.title, req.auth!.user.id);
  await recordAudit({
    actorUserId: req.auth!.user.id,
    tenantId: circular.tenantId,
    action: "application.created",
    entityType: "TuitionApplication",
    entityId: application.id,
  });

  created(res, { application });
});

router.post("/circulars/:id/withdraw", validate({ params: z.object({ id: z.string().min(1) }) }), async (req, res) => {
  const { id } = req.params as { id: string };
  const profile = await ensureTutorProfile(req.auth!.user.id, req.auth!.user.fullName);
  const application = await prisma.tuitionApplication.findUnique({
    where: { circularId_tutorProfileId: { circularId: id, tutorProfileId: profile.id } },
  });
  if (!application) throw notFound("No application was found for this circular.");
  if (application.status === "WITHDRAWN") throw conflict("This application was already withdrawn.");

  const updated = await prisma.$transaction(async (tx) => {
    const result = await tx.tuitionApplication.update({
      where: { id: application.id },
      data: { status: "WITHDRAWN" },
    });
    await tx.applicationStatusEvent.create({
      data: {
        tenantId: application.tenantId,
        applicationId: application.id,
        fromStatus: application.status,
        toStatus: "WITHDRAWN",
        actorUserId: req.auth!.user.id,
        note: "Withdrawn by the tutor",
      },
    });
    return result;
  });

  await recordAudit({
    actorUserId: req.auth!.user.id,
    tenantId: application.tenantId,
    action: "application.withdrawn",
    entityType: "TuitionApplication",
    entityId: application.id,
  });

  ok(res, { application: updated });
});

router.get("/saved", async (req, res) => {
  const saved = await prisma.savedCircular.findMany({
    where: { userId: req.auth!.user.id },
    include: { circular: true },
    orderBy: { createdAt: "desc" },
  });
  ok(res, {
    saved: saved.map((entry) => ({
      id: entry.circular.id,
      title: entry.circular.title,
      referenceCode: entry.circular.referenceCode,
      curriculum: entry.circular.curriculum,
      classLevel: entry.circular.classLevel,
      subjects: entry.circular.subjects,
      teachingMode: entry.circular.teachingMode,
      division: entry.circular.division,
      district: entry.circular.district,
      locality: entry.circular.locality,
      salaryAmount: toMoneyString(entry.circular.salaryAmount),
      deadline: entry.circular.deadline,
      status: entry.circular.status,
      savedAt: entry.createdAt,
    })),
  });
});

router.post("/circulars/:id/save", validate({ params: z.object({ id: z.string().min(1) }) }), async (req, res) => {
  const { id } = req.params as { id: string };
  const circular = await prisma.tuitionCircular.findUnique({ where: { id } });
  if (!circular) throw notFound("That tuition circular could not be found.");

  await prisma.savedCircular.upsert({
    where: { userId_circularId: { userId: req.auth!.user.id, circularId: id } },
    create: { tenantId: circular.tenantId, userId: req.auth!.user.id, circularId: id },
    update: {},
  });
  ok(res, { saved: true });
});

router.delete("/circulars/:id/save", validate({ params: z.object({ id: z.string().min(1) }) }), async (req, res) => {
  const { id } = req.params as { id: string };
  await prisma.savedCircular.deleteMany({ where: { userId: req.auth!.user.id, circularId: id } });
  ok(res, { saved: false });
});

router.post("/deletion-request", async (req, res) => {
  const request = await prisma.dataDeletionRequest.create({
    data: { userId: req.auth!.user.id, status: "PENDING" },
  });
  await recordAudit({
    actorUserId: req.auth!.user.id,
    action: "privacy.deletion_requested",
    entityType: "DataDeletionRequest",
    entityId: request.id,
  });
  created(res, { request: { id: request.id, status: request.status, requestedAt: request.requestedAt } });
});

router.post("/export-request", async (req, res) => {
  const request = await prisma.dataExportRequest.create({
    data: {
      userId: req.auth!.user.id,
      status: "IN_PROGRESS",
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
    },
  });
  await recordAudit({
    actorUserId: req.auth!.user.id,
    action: "privacy.export_requested",
    entityType: "DataExportRequest",
    entityId: request.id,
  });
  created(res, { request: { id: request.id, status: request.status, requestedAt: request.requestedAt } });
});

async function notifyAgencyOfNewApplication(
  tenantId: string,
  circularId: string,
  circularTitle: string,
  tutorUserId: string,
) {
  const members = await prisma.tenantMembership.findMany({
    where: { tenantId, role: { in: ["AGENCY_OWNER", "AGENCY_STAFF"] }, status: "ACTIVE" },
    select: { userId: true },
  });
  for (const member of members) {
    await notify({
      userId: member.userId,
      tenantId,
      type: "APPLICATION_RECEIVED",
      params: { circularTitle },
      link: `/agency/circulars/${circularId}/applications`,
    });
  }
}

export { publicTutorView };
export default router;
