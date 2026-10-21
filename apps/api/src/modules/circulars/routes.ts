import { createRouter } from "../../lib/router.js";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { badRequest, conflict, forbidden, notFound } from "../../lib/errors.js";
import { ok, created } from "../../lib/response.js";
import { validate } from "../../middleware/validate.js";
import { requireAuth, requirePermission, requireTenantAccess } from "../../middleware/auth.js";
import { PERMISSIONS } from "../auth/permissions.js";
import { optionalText, shortText, hexColor } from "../../validation/common.js";
import { isValidDistrict, findDivision } from "../locations/data.js";
import {
  buildCircularWhere,
  canTransition,
  duplicateFingerprint,
  findPotentialDuplicates,
  type CircularListFilters,
} from "./service.js";
import { parsePaging, pageMeta } from "../../lib/pagination.js";
import { toCsv } from "../../lib/csv.js";
import { recordAudit } from "../audit/service.js";
import { notify } from "../../services/notifications.js";
import { referenceCode } from "../../lib/ids.js";
import { toMoneyString } from "../../lib/money.js";

const router = createRouter();

router.use(requireAuth, requireTenantAccess);

const circularBodySchema = z.object({
  title: shortText(160, "Title"),
  curriculum: z.enum(["BANGLA_MEDIUM", "ENGLISH_VERSION", "ENGLISH_MEDIUM", "MADRASA", "UNIVERSITY", "OTHER"]),
  classLevel: shortText(60, "Class or level"),
  subjects: z.array(z.string().trim().min(1).max(80)).min(1, "Add at least one subject.").max(20),
  studentCount: z.coerce.number().int().min(1).max(20).default(1),
  teachingMode: z.enum(["HOME", "ONLINE", "HYBRID"]),
  division: shortText(80, "Division"),
  district: shortText(80, "District"),
  locality: optionalText(120),
  locationDetails: optionalText(500),
  daysPerWeek: z.coerce.number().int().min(1).max(7).default(2),
  minutesPerSession: z.coerce.number().int().min(20).max(300).default(60),
  salaryAmount: z.coerce.number().min(0).max(10_000_000),
  agencyFeeDisclosure: z.enum(["NOT_DISCLOSED", "FIXED", "PERCENTAGE", "NEGOTIATED"]).default("NOT_DISCLOSED"),
  agencyFeeAmount: z.coerce.number().min(0).max(10_000_000).nullable().optional(),
  agencyFeeNote: optionalText(300),
  preferredStartDate: z.coerce.date().nullable().optional(),
  deadline: z.coerce.date().nullable().optional(),
  specialRequirements: optionalText(1500),
  guardianConsent: z.boolean().default(false),
  tutorPreferences: z
    .object({
      genderPreference: z.enum(["ANY", "FEMALE", "MALE"]).default("ANY"),
      minimumQualification: z.string().trim().max(120).optional(),
      minimumExperienceYears: z.coerce.number().int().min(0).max(30).optional(),
      preferredCurricula: z.array(z.string().trim().max(40)).max(10).optional(),
    })
    .default({ genderPreference: "ANY" }),
});

router.get("/", requirePermission(PERMISSIONS.circularRead), validate({ query: z.object({
  status: z.union([z.string(), z.array(z.string())]).optional(),
  curriculum: z.string().optional(),
  classLevel: z.string().optional(),
  division: z.string().optional(),
  district: z.string().optional(),
  teachingMode: z.string().optional(),
  subject: z.string().optional(),
  minSalary: z.coerce.number().optional(),
  maxSalary: z.coerce.number().optional(),
  q: z.string().optional(),
  onlyWithApplications: z.coerce.boolean().optional(),
  page: z.coerce.number().optional(),
  pageSize: z.coerce.number().optional(),
}) }), async (req, res) => {
  const tenantId = req.tenant!.id;
  const query = req.query as Record<string, unknown>;
  const statusFilter = query.status
    ? (Array.isArray(query.status) ? query.status : String(query.status).split(","))
        .map((value) => value.trim())
        .filter(Boolean)
    : undefined;

  const filters: CircularListFilters = {
    status: statusFilter as CircularListFilters["status"],
    curriculum: query.curriculum as string | undefined,
    classLevel: query.classLevel as string | undefined,
    division: query.division as string | undefined,
    district: query.district as string | undefined,
    teachingMode: query.teachingMode as string | undefined,
    subject: query.subject as string | undefined,
    minSalary: query.minSalary as number | undefined,
    maxSalary: query.maxSalary as number | undefined,
    q: query.q as string | undefined,
    onlyWithApplications: query.onlyWithApplications as boolean | undefined,
  };

  const { page, pageSize, skip, take } = parsePaging(query);
  const where = buildCircularWhere(tenantId, filters);

  const [items, total, counts] = await Promise.all([
    prisma.tuitionCircular.findMany({
      where,
      include: { _count: { select: { applications: true, placements: true } } },
      orderBy: [{ createdAt: "desc" }],
      skip,
      take,
    }),
    prisma.tuitionCircular.count({ where }),
    prisma.tuitionCircular.groupBy({ by: ["status"], where: { tenantId }, _count: { _all: true } }),
  ]);

  ok(res, {
    circulars: items.map((item) => ({ ...item, salaryAmount: toMoneyString(item.salaryAmount) })),
    meta: pageMeta(page, pageSize, total),
    statusCounts: Object.fromEntries(counts.map((entry) => [entry.status, entry._count._all])),
  });
});

router.post("/", requirePermission(PERMISSIONS.circularCreate), validate({ body: circularBodySchema }), async (req, res) => {
  const input = req.body as z.infer<typeof circularBodySchema>;
  const tenantId = req.tenant!.id;

  if (!isValidDistrict(input.division, input.district)) {
    throw badRequest("Select a district that belongs to the chosen division.");
  }

  const settings = (req.tenant!.settings ?? {}) as Record<string, unknown>;
  if (settings.requireGuardianConsentToPublish && !input.guardianConsent && input.agencyFeeDisclosure !== "NOT_DISCLOSED") {
    // Publication is checked later; drafts may be created without consent.
  }

  const fingerprint = duplicateFingerprint({
    title: input.title,
    curriculum: input.curriculum,
    classLevel: input.classLevel,
    subjects: input.subjects,
    division: input.division,
    district: input.district,
    locality: input.locality,
    salaryAmount: input.salaryAmount,
    teachingMode: input.teachingMode,
  });
  const duplicates = await findPotentialDuplicates(tenantId, fingerprint);

  const circular = await prisma.tuitionCircular.create({
    data: {
      tenantId,
      referenceCode: referenceCode("CIR"),
      title: input.title,
      curriculum: input.curriculum as never,
      classLevel: input.classLevel,
      subjects: input.subjects,
      studentCount: input.studentCount,
      teachingMode: input.teachingMode as never,
      division: input.division,
      district: input.district,
      locality: input.locality ?? null,
      locationDetails: input.locationDetails ?? null,
      daysPerWeek: input.daysPerWeek,
      minutesPerSession: input.minutesPerSession,
      salaryAmount: input.salaryAmount,
      agencyFeeDisclosure: input.agencyFeeDisclosure,
      agencyFeeAmount: input.agencyFeeAmount ?? null,
      agencyFeeNote: input.agencyFeeNote ?? null,
      preferredStartDate: input.preferredStartDate ?? null,
      deadline: input.deadline ?? null,
      specialRequirements: input.specialRequirements ?? null,
      guardianConsent: input.guardianConsent,
      publicationStatus: "PRIVATE",
      tutorPreferences: input.tutorPreferences as never,
      status: "DRAFT",
      createdById: req.auth!.user.id,
    },
  });

  await recordAudit({
    actorUserId: req.auth!.user.id,
    tenantId,
    action: "circular.created",
    entityType: "TuitionCircular",
    entityId: circular.id,
    metadata: { referenceCode: circular.referenceCode },
    ipAddress: req.ip,
  });

  created(res, {
    circular: { ...circular, salaryAmount: toMoneyString(circular.salaryAmount) },
    potentialDuplicates: duplicates.map((duplicate) => ({
      id: duplicate.id,
      referenceCode: duplicate.referenceCode,
      title: duplicate.title,
      status: duplicate.status,
      deadline: duplicate.deadline,
    })),
  });
});

router.get("/export.csv", requirePermission(PERMISSIONS.circularExport), async (req, res) => {
  const circulars = await prisma.tuitionCircular.findMany({
    where: { tenantId: req.tenant!.id },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { applications: true, placements: true } } },
  });

  const csv = toCsv(
    ["Reference", "Title", "Curriculum", "Class", "Subjects", "Mode", "Division", "District", "Locality", "Salary (BDT)", "Days/Week", "Status", "Deadline", "Applications", "Placements", "Created"],
    circulars.map((circular) => [
      circular.referenceCode,
      circular.title,
      circular.curriculum,
      circular.classLevel,
      circular.subjects.join("; "),
      circular.teachingMode,
      circular.division,
      circular.district,
      circular.locality ?? "",
      toMoneyString(circular.salaryAmount),
      circular.daysPerWeek,
      circular.status,
      circular.deadline?.toISOString() ?? "",
      circular._count.applications,
      circular._count.placements,
      circular.createdAt.toISOString(),
    ]),
  );

  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="tuition-circulars-${req.tenant!.slug}.csv"`);
  res.send(csv);
});

router.get("/:id", requirePermission(PERMISSIONS.circularRead), validate({ params: z.object({ id: z.string().min(1) }) }), async (req, res) => {
  const { id } = req.params as { id: string };
  const circular = await prisma.tuitionCircular.findFirst({
    where: { id, tenantId: req.tenant!.id },
    include: {
      _count: { select: { applications: true, placements: true, matches: true } },
      applications: {
        take: 5,
        orderBy: { createdAt: "desc" },
        select: { id: true, status: true, createdAt: true },
      },
    },
  });
  if (!circular) throw notFound("That tuition circular could not be found.");
  ok(res, { circular: { ...circular, salaryAmount: toMoneyString(circular.salaryAmount) } });
});

router.patch("/:id", requirePermission(PERMISSIONS.circularEdit), validate({ params: z.object({ id: z.string().min(1) }), body: circularBodySchema.partial() }), async (req, res) => {
  const { id } = req.params as { id: string };
  const input = req.body as Partial<z.infer<typeof circularBodySchema>>;

  const circular = await prisma.tuitionCircular.findFirst({ where: { id, tenantId: req.tenant!.id } });
  if (!circular) throw notFound("That tuition circular could not be found.");
  if (circular.status === "CANCELLED" || circular.status === "EXPIRED") {
    throw conflict("A closed circular can no longer be edited.");
  }

  const updated = await prisma.tuitionCircular.update({
    where: { id: circular.id },
    data: {
      ...(input.title !== undefined ? { title: input.title } : {}),
      ...(input.curriculum !== undefined ? { curriculum: input.curriculum as never } : {}),
      ...(input.classLevel !== undefined ? { classLevel: input.classLevel } : {}),
      ...(input.subjects !== undefined ? { subjects: input.subjects } : {}),
      ...(input.studentCount !== undefined ? { studentCount: input.studentCount } : {}),
      ...(input.teachingMode !== undefined ? { teachingMode: input.teachingMode as never } : {}),
      ...(input.division !== undefined ? { division: input.division } : {}),
      ...(input.district !== undefined ? { district: input.district } : {}),
      ...(input.locality !== undefined ? { locality: input.locality ?? null } : {}),
      ...(input.locationDetails !== undefined ? { locationDetails: input.locationDetails ?? null } : {}),
      ...(input.daysPerWeek !== undefined ? { daysPerWeek: input.daysPerWeek } : {}),
      ...(input.minutesPerSession !== undefined ? { minutesPerSession: input.minutesPerSession } : {}),
      ...(input.salaryAmount !== undefined ? { salaryAmount: input.salaryAmount } : {}),
      ...(input.agencyFeeDisclosure !== undefined ? { agencyFeeDisclosure: input.agencyFeeDisclosure } : {}),
      ...(input.agencyFeeAmount !== undefined ? { agencyFeeAmount: input.agencyFeeAmount ?? null } : {}),
      ...(input.agencyFeeNote !== undefined ? { agencyFeeNote: input.agencyFeeNote ?? null } : {}),
      ...(input.preferredStartDate !== undefined ? { preferredStartDate: input.preferredStartDate ?? null } : {}),
      ...(input.deadline !== undefined ? { deadline: input.deadline ?? null } : {}),
      ...(input.specialRequirements !== undefined ? { specialRequirements: input.specialRequirements ?? null } : {}),
      ...(input.guardianConsent !== undefined ? { guardianConsent: input.guardianConsent } : {}),
      ...(input.tutorPreferences !== undefined ? { tutorPreferences: input.tutorPreferences as never } : {}),
    },
  });

  await recordAudit({
    actorUserId: req.auth!.user.id,
    tenantId: req.tenant!.id,
    action: "circular.updated",
    entityType: "TuitionCircular",
    entityId: updated.id,
    ipAddress: req.ip,
  });

  ok(res, { circular: { ...updated, salaryAmount: toMoneyString(updated.salaryAmount) } });
});

router.post("/:id/publish", requirePermission(PERMISSIONS.circularPublish), validate({ params: z.object({ id: z.string().min(1) }) }), async (req, res) => {
  const { id } = req.params as { id: string };
  const circular = await prisma.tuitionCircular.findFirst({ where: { id, tenantId: req.tenant!.id } });
  if (!circular) throw notFound("That tuition circular could not be found.");

  if (!canTransition(circular.status, "PUBLISHED")) {
    throw conflict(`A circular in "${circular.status}" cannot be published.`);
  }

  const settings = (req.tenant!.settings ?? {}) as Record<string, unknown>;
  if (settings.requireGuardianConsentToPublish && !circular.guardianConsent) {
    throw badRequest("The guardian has not consented to this circular being published.");
  }
  if (settings.requireReviewBeforePublish && circular.status === "DRAFT") {
    throw badRequest("This agency requires a review before a circular can be published.");
  }
  if (circular.deadline && circular.deadline.getTime() < Date.now()) {
    throw badRequest("The application deadline is already in the past.");
  }

  const updated = await prisma.tuitionCircular.update({
    where: { id: circular.id },
    data: { status: "PUBLISHED", publishedAt: new Date(), publicationStatus: "PUBLIC" },
  });

  await recordAudit({
    actorUserId: req.auth!.user.id,
    tenantId: req.tenant!.id,
    action: "circular.published",
    entityType: "TuitionCircular",
    entityId: circular.id,
    metadata: { referenceCode: circular.referenceCode },
    ipAddress: req.ip,
  });

  ok(res, { circular: { ...updated, salaryAmount: toMoneyString(updated.salaryAmount) } });
});

router.post("/:id/status", requirePermission(PERMISSIONS.circularPublish), validate({
  params: z.object({ id: z.string().min(1) }),
  body: z.object({
    status: z.enum(["DRAFT", "PENDING_REVIEW", "PUBLISHED", "PAUSED", "FILLED", "EXPIRED", "CANCELLED", "REJECTED"]),
    reason: optionalText(300),
  }),
}), async (req, res) => {
  const { id } = req.params as { id: string };
  const { status, reason } = req.body as { status: string; reason?: string };

  const circular = await prisma.tuitionCircular.findFirst({ where: { id, tenantId: req.tenant!.id } });
  if (!circular) throw notFound("That tuition circular could not be found.");

  const target = status as never;
  if (!canTransition(circular.status, target)) {
    throw conflict(`A circular cannot move from "${circular.status}" to "${status}".`);
  }

  const updated = await prisma.tuitionCircular.update({
    where: { id: circular.id },
    data: {
      status: target,
      ...(target === "PUBLISHED" ? { publishedAt: circular.publishedAt ?? new Date(), publicationStatus: "PUBLIC" } : {}),
      ...(target === "CANCELLED" ? { publicationStatus: "PRIVATE" } : {}),
    },
  });

  await recordAudit({
    actorUserId: req.auth!.user.id,
    tenantId: req.tenant!.id,
    action: `circular.${status.toLowerCase()}`,
    entityType: "TuitionCircular",
    entityId: circular.id,
    metadata: { from: circular.status, to: status, reason: reason ?? null },
    ipAddress: req.ip,
  });

  if (target === "PUBLISHED") {
    await notify({
      userId: circular.createdById,
      tenantId: req.tenant!.id,
      type: "CIRCULAR_PUBLISHED",
      params: { circularTitle: circular.title },
      link: `/agency/circulars/${circular.id}`,
    });
  }

  ok(res, { circular: { ...updated, salaryAmount: toMoneyString(updated.salaryAmount) } });
});

router.delete("/:id", requirePermission(PERMISSIONS.circularDelete), validate({ params: z.object({ id: z.string().min(1) }) }), async (req, res) => {
  const { id } = req.params as { id: string };
  const circular = await prisma.tuitionCircular.findFirst({ where: { id, tenantId: req.tenant!.id } });
  if (!circular) throw notFound("That tuition circular could not be found.");
  if (circular.status === "PUBLISHED") {
    throw conflict("Cancel the circular before deleting it.");
  }

  const applicationCount = await prisma.tuitionApplication.count({ where: { circularId: circular.id } });
  if (applicationCount > 0) {
    throw conflict("This circular already has applications. Cancel it instead so the history is kept.");
  }

  await prisma.tuitionCircular.delete({ where: { id: circular.id } });

  await recordAudit({
    actorUserId: req.auth!.user.id,
    tenantId: req.tenant!.id,
    action: "circular.deleted",
    entityType: "TuitionCircular",
    entityId: circular.id,
    metadata: { referenceCode: circular.referenceCode },
    ipAddress: req.ip,
  });

  ok(res, { deleted: true });
});

export default router;
