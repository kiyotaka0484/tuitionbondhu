import { createRouter } from "../../lib/router.js";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { conflict, forbidden, notFound } from "../../lib/errors.js";
import { ok, created } from "../../lib/response.js";
import { toMoneyString } from "../../lib/money.js";
import { validate } from "../../middleware/validate.js";
import { requireAuth, requireTenantAccess } from "../../middleware/auth.js";
import { optionalText, shortText } from "../../validation/common.js";
import { isValidDistrict } from "../locations/data.js";
import { referenceCode } from "../../lib/ids.js";
import { recordAudit } from "../audit/service.js";
import { recommendTutorsForRequest } from "../matching/service.js";

const router = createRouter();

router.use(requireAuth);

const guardianProfileSchema = z.object({
  fullName: shortText(120, "Name").optional(),
  relationship: optionalText(60),
  studentCount: z.coerce.number().int().min(1).max(20).optional(),
  preferredAreas: z
    .array(z.object({ division: z.string().max(80), district: z.string().max(80), locality: z.string().max(120).optional() }))
    .max(20)
    .optional(),
  contactPreferences: z
    .object({
      allowTutorContact: z.boolean().default(false),
      preferredChannel: z.enum(["PHONE", "MESSAGE"]).default("PHONE"),
      bestTime: z.string().max(60).optional(),
    })
    .optional(),
  consentStatus: z.enum(["PENDING", "GRANTED", "WITHDRAWN"]).optional(),
});

router.get("/profile", async (req, res) => {
  const profile = await prisma.guardianProfile.findUnique({ where: { userId: req.auth!.user.id } });
  if (!profile) throw notFound("No guardian profile exists for this account yet.");
  ok(res, { profile });
});

router.patch("/profile", validate({ body: guardianProfileSchema }), async (req, res) => {
  const input = req.body as z.infer<typeof guardianProfileSchema>;
  const existing = await prisma.guardianProfile.findUnique({ where: { userId: req.auth!.user.id } });
  if (!existing) throw notFound("No guardian profile exists for this account yet.");

  const profile = await prisma.guardianProfile.update({
    where: { id: existing.id },
    data: {
      ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
      ...(input.relationship !== undefined ? { relationship: input.relationship ?? null } : {}),
      ...(input.studentCount !== undefined ? { studentCount: input.studentCount } : {}),
      ...(input.preferredAreas !== undefined ? { preferredAreas: input.preferredAreas as never } : {}),
      ...(input.contactPreferences !== undefined ? { contactPreferences: input.contactPreferences as never } : {}),
      ...(input.consentStatus !== undefined ? { consentStatus: input.consentStatus } : {}),
    },
  });

  ok(res, { profile });
});

const requestSchema = z.object({
  title: shortText(160, "Title"),
  curriculum: z.enum(["BANGLA_MEDIUM", "ENGLISH_VERSION", "ENGLISH_MEDIUM", "MADRASA", "UNIVERSITY", "OTHER"]),
  classLevel: shortText(60, "Class or level"),
  subjects: z.array(z.string().trim().min(1).max(80)).min(1, "Add at least one subject.").max(20),
  budgetMin: z.coerce.number().min(0).max(10_000_000).optional(),
  budgetMax: z.coerce.number().min(0).max(10_000_000).optional(),
  teachingMode: z.enum(["HOME", "ONLINE", "HYBRID"]),
  division: shortText(80, "Division"),
  district: shortText(80, "District"),
  locality: optionalText(120),
  details: optionalText(1500),
  schedule: z.record(z.string(), z.array(z.string())).optional(),
  tutorPreferences: z
    .object({
      genderPreference: z.enum(["ANY", "FEMALE", "MALE"]).default("ANY"),
      minimumQualification: z.string().trim().max(120).optional(),
      minimumExperienceYears: z.coerce.number().int().min(0).max(30).optional(),
    })
    .optional(),
});

router.get("/requests", async (req, res) => {
  const profile = await prisma.guardianProfile.findUnique({ where: { userId: req.auth!.user.id } });
  if (!profile) return ok(res, { requests: [] });

  const requests = await prisma.tuitionRequest.findMany({
    where: { guardianProfileId: profile.id },
    orderBy: { createdAt: "desc" },
  });

  ok(res, {
    requests: requests.map((request) => ({
      ...request,
      budgetMin: request.budgetMin ? toMoneyString(request.budgetMin) : null,
      budgetMax: request.budgetMax ? toMoneyString(request.budgetMax) : null,
    })),
  });
});

router.post("/requests", validate({ body: requestSchema }), async (req, res) => {
  const input = req.body as z.infer<typeof requestSchema>;

  const profile = await prisma.guardianProfile.findUnique({ where: { userId: req.auth!.user.id } });
  if (!profile) throw notFound("No guardian profile exists for this account yet.");
  if (!isValidDistrict(input.division, input.district)) {
    throw conflict("Select a district that belongs to the chosen division.");
  }
  if (input.budgetMin !== undefined && input.budgetMax !== undefined && input.budgetMin > input.budgetMax) {
    throw conflict("The minimum budget cannot be higher than the maximum budget.");
  }

  const tenant = await resolveGuardianTenant(req);
  const settings = (tenant.settings ?? {}) as Record<string, unknown>;
  if (settings.allowGuardianRequests === false) {
    throw forbidden("This agency is not accepting new tuition requests at the moment.");
  }

  const request = await prisma.tuitionRequest.create({
    data: {
      tenantId: tenant.id,
      guardianProfileId: profile.id,
      referenceCode: referenceCode("REQ"),
      title: input.title,
      curriculum: input.curriculum as never,
      classLevel: input.classLevel,
      subjects: input.subjects,
      budgetMin: input.budgetMin ?? null,
      budgetMax: input.budgetMax ?? null,
      teachingMode: input.teachingMode as never,
      division: input.division,
      district: input.district,
      locality: input.locality ?? null,
      details: input.details ?? null,
      schedule: (input.schedule ?? {}) as never,
      tutorPreferences: (input.tutorPreferences ?? { genderPreference: "ANY" }) as never,
      status: "OPEN",
    },
  });

  await recordAudit({
    actorUserId: req.auth!.user.id,
    tenantId: tenant.id,
    action: "guardian.request_created",
    entityType: "TuitionRequest",
    entityId: request.id,
  });

  created(res, {
    request: {
      ...request,
      budgetMin: request.budgetMin ? toMoneyString(request.budgetMin) : null,
      budgetMax: request.budgetMax ? toMoneyString(request.budgetMax) : null,
    },
  });
});

router.patch("/requests/:id", validate({ params: z.object({ id: z.string().min(1) }), body: requestSchema.partial().extend({ status: z.enum(["OPEN", "MATCHING", "MATCHED", "CLOSED", "WITHDRAWN", "CANCELLED"]).optional() }) }), async (req, res) => {
  const { id } = req.params as { id: string };
  const input = req.body as Partial<z.infer<typeof requestSchema>> & { status?: string };

  const profile = await prisma.guardianProfile.findUnique({ where: { userId: req.auth!.user.id } });
  const request = await prisma.tuitionRequest.findFirst({
    where: { id, ...(profile ? { guardianProfileId: profile.id } : {}) },
  });
  if (!request) throw notFound("That tuition request could not be found.");

  if (["CLOSED", "WITHDRAWN", "CANCELLED"].includes(request.status) && input.status && input.status !== request.status) {
    throw conflict("A closed request can no longer be reopened.");
  }

  const updated = await prisma.tuitionRequest.update({
    where: { id: request.id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.curriculum !== undefined ? { curriculum: input.curriculum as never } : {}),
      ...(input.classLevel !== undefined ? { classLevel: input.classLevel } : {}),
      ...(input.subjects !== undefined ? { subjects: input.subjects } : {}),
      ...(input.budgetMin !== undefined ? { budgetMin: input.budgetMin } : {}),
      ...(input.budgetMax !== undefined ? { budgetMax: input.budgetMax } : {}),
      ...(input.teachingMode !== undefined ? { teachingMode: input.teachingMode as never } : {}),
      ...(input.division !== undefined ? { division: input.division } : {}),
      ...(input.district !== undefined ? { district: input.district } : {}),
      ...(input.locality !== undefined ? { locality: input.locality ?? null } : {}),
      ...(input.details !== undefined ? { details: input.details ?? null } : {}),
      ...(input.schedule !== undefined ? { schedule: input.schedule as never } : {}),
      ...(input.tutorPreferences !== undefined ? { tutorPreferences: input.tutorPreferences as never } : {}),
      ...(input.status !== undefined ? { status: input.status as never } : {}),
    },
  });

  ok(res, {
    request: { ...updated, budgetMin: updated.budgetMin?.toString() ?? null, budgetMax: updated.budgetMax?.toString() ?? null },
  });
});

router.get("/requests/:id/recommendations", validate({ params: z.object({ id: z.string().min(1) }) }), async (req, res) => {
  const { id } = req.params as { id: string };
  const profile = await prisma.guardianProfile.findUnique({ where: { userId: req.auth!.user.id } });
  const request = await prisma.tuitionRequest.findFirst({
    where: { id, ...(profile ? { guardianProfileId: profile.id } : {}) },
  });
  if (!request) throw notFound("That tuition request could not be found.");

  const recommendations = await recommendTutorsForRequest(request.tenantId, request, 10);
  ok(res, { recommendations });
});

router.post(
  "/tutors/:id/review",
  validate({
    params: z.object({ id: z.string().min(1) }),
    body: z.object({
      rating: z.coerce.number().int().min(1).max(5),
      comment: optionalText(1000),
      circularId: z.string().optional(),
    }),
  }),
  async (req, res) => {
    const { id } = req.params as { id: string };
    const { rating, comment, circularId } = req.body as { rating: number; comment?: string; circularId?: string };

    const profile = await prisma.guardianProfile.findUnique({ where: { userId: req.auth!.user.id } });
    if (!profile) throw notFound("No guardian profile exists for this account yet.");

    const tutor = await prisma.tutorProfile.findUnique({ where: { id } });
    if (!tutor) throw notFound("That tutor could not be found.");

    const placement = await prisma.placement.findFirst({
      where: { tutorProfileId: id, guardianProfileId: profile.id },
      select: { tenantId: true },
    });
    const tenantId = placement?.tenantId ?? (await resolveGuardianTenant(req)).id;

    const review = await prisma.tutorReview.upsert({
      where: { tutorProfileId_guardianProfileId_circularId: {
        tutorProfileId: id,
        guardianProfileId: profile.id,
        circularId: circularId ?? null as never,
      } },
      create: {
        tenantId,
        tutorProfileId: id,
        guardianProfileId: profile.id,
        circularId: circularId ?? null,
        rating,
        comment: comment ?? null,
        status: "PENDING",
      },
      update: { rating, comment: comment ?? null, status: "PENDING" },
    });

    created(res, { review });
  },
);

async function resolveGuardianTenant(req: Parameters<Parameters<typeof router.get>[1]>[0]) {
  const tenantId = req.headers["x-tenant-slug"];
  if (typeof tenantId === "string" && tenantId.length > 0) {
    const tenant = await prisma.tenant.findUnique({ where: { slug: tenantId.toLowerCase() } });
    if (tenant) return tenant;
  }
  const membership = await prisma.tenantMembership.findFirst({
    where: { userId: req.auth!.user.id, status: "ACTIVE" },
    include: { tenant: true },
  });
  if (membership) return membership.tenant;
  const tenant = await prisma.tenant.findFirst({ where: { status: "ACTIVE" }, orderBy: { createdAt: "asc" } });
  if (!tenant) throw notFound("No agency portal is available yet.");
  return tenant;
}

export default router;
