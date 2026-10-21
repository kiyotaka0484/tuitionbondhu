import { createRouter } from "../../lib/router.js";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { notFound } from "../../lib/errors.js";
import { ok } from "../../lib/response.js";
import { validate } from "../../middleware/validate.js";
import { resolveTenantParam } from "../../middleware/tenant.js";
import { publicCircularView } from "../circulars/service.js";
import { parsePaging, pageMeta } from "../../lib/pagination.js";
import { publicTutorView } from "../tutors/service.js";

const router = createRouter();

/**
 * Public portal.
 *
 * These routes never require an account and only ever expose fields that an
 * agency has chosen to publish. Guardian identity, phone numbers, exact home
 * addresses and internal notes are never part of a public payload.
 */

const tenantPublicView = (tenant: {
  id: string;
  slug: string;
  name: string;
  logoUrl: string | null;
  primaryColor: string;
  secondaryColor: string;
  portalTitle: string;
  portalDescription: string | null;
  contactEmail: string;
  contactPhone: string;
  defaultLocale: string;
  timeZone: string;
  currency: string;
  tuitionCategories: unknown;
  serviceAreas: unknown;
}) => ({
  id: tenant.id,
  slug: tenant.slug,
  name: tenant.name,
  logoUrl: tenant.logoUrl,
  primaryColor: tenant.primaryColor,
  secondaryColor: tenant.secondaryColor,
  portalTitle: tenant.portalTitle,
  portalDescription: tenant.portalDescription,
  contactEmail: tenant.contactEmail,
  contactPhone: tenant.contactPhone,
  defaultLocale: tenant.defaultLocale,
  timeZone: tenant.timeZone,
  currency: tenant.currency,
  tuitionCategories: tenant.tuitionCategories,
  serviceAreas: tenant.serviceAreas,
});

router.get("/agencies", async (_req, res) => {
  const tenants = await prisma.tenant.findMany({
    where: { status: "ACTIVE" },
    orderBy: { name: "asc" },
    select: {
      id: true,
      slug: true,
      name: true,
      logoUrl: true,
      primaryColor: true,
      secondaryColor: true,
      portalTitle: true,
      portalDescription: true,
      defaultLocale: true,
      settings: true,
    },
  });

  // The internal platform tenant is not a customer facing agency. The flag
  // is read here rather than in the query, because a JSON path filter on a
  // missing key evaluates to null in SQL and would exclude every agency that
  // does not set the flag.
  const agencies = tenants
    .filter((tenant) => {
      const settings = (tenant.settings ?? {}) as Record<string, unknown>;
      return settings.internal !== true;
    })
    .map(({ settings: _settings, ...tenant }) => tenant);

  ok(res, { agencies });
});

router.get("/tenants/:slug", resolveTenantParam, async (req, res) => {
  const tenant = req.tenant!;
  if (tenant.status !== "ACTIVE") throw notFound("That agency portal is not available at the moment.");
  ok(res, { tenant: tenantPublicView(tenant) });
});

router.get(
  "/tenants/:slug/circulars",
  resolveTenantParam,
  validate({
    query: z.object({
      q: z.string().trim().max(120).optional(),
      curriculum: z.string().optional(),
      classLevel: z.string().optional(),
      division: z.string().optional(),
      district: z.string().optional(),
      teachingMode: z.string().optional(),
      subject: z.string().optional(),
      minSalary: z.coerce.number().optional(),
      maxSalary: z.coerce.number().optional(),
      sort: z.enum(["recent", "salary_asc", "salary_desc", "deadline"]).default("recent"),
      page: z.coerce.number().optional(),
      pageSize: z.coerce.number().optional(),
    }),
  }),
  async (req, res) => {
    const tenant = req.tenant!;
    if (tenant.status !== "ACTIVE") throw notFound("That agency portal is not available at the moment.");

    const query = req.query as Record<string, unknown>;
    const { page, pageSize, skip, take } = parsePaging(query);

    const where = {
      tenantId: tenant.id,
      status: "PUBLISHED" as const,
      ...(query.curriculum ? { curriculum: String(query.curriculum) as never } : {}),
      ...(query.classLevel ? { classLevel: String(query.classLevel) } : {}),
      ...(query.division ? { division: String(query.division) } : {}),
      ...(query.district ? { district: String(query.district) } : {}),
      ...(query.teachingMode ? { teachingMode: String(query.teachingMode) as never } : {}),
      ...(query.subject ? { subjects: { has: String(query.subject) } } : {}),
      ...(query.minSalary !== undefined || query.maxSalary !== undefined
        ? {
            salaryAmount: {
              ...(query.minSalary !== undefined ? { gte: Number(query.minSalary) } : {}),
              ...(query.maxSalary !== undefined ? { lte: Number(query.maxSalary) } : {}),
            },
          }
        : {}),
      ...(query.q
        ? {
            OR: [
              { title: { contains: String(query.q), mode: "insensitive" as const } },
              { locality: { contains: String(query.q), mode: "insensitive" as const } },
              { district: { contains: String(query.q), mode: "insensitive" as const } },
              { subjects: { has: String(query.q) } },
            ],
          }
        : {}),
    };

    const orderBy =
      query.sort === "salary_asc"
        ? ({ salaryAmount: "asc" } as const)
        : query.sort === "salary_desc"
          ? ({ salaryAmount: "desc" } as const)
          : query.sort === "deadline"
            ? ({ deadline: "asc" } as const)
            : ({ publishedAt: "desc" } as const);

    const [items, total] = await Promise.all([
      prisma.tuitionCircular.findMany({
        where,
        orderBy,
        skip,
        take,
        include: {
          tenant: { select: { name: true, slug: true, logoUrl: true, primaryColor: true, portalTitle: true } },
        },
      }),
      prisma.tuitionCircular.count({ where }),
    ]);

    ok(res, {
      circulars: items.map((circular) => publicCircularView(circular)),
      meta: pageMeta(page, pageSize, total),
    });
  },
);

router.get("/circulars/:id", validate({ params: z.object({ id: z.string().min(1) }) }), async (req, res) => {
  const { id } = req.params as { id: string };
  const circular = await prisma.tuitionCircular.findFirst({
    where: { id, status: "PUBLISHED" },
    include: { tenant: { select: { name: true, slug: true, logoUrl: true, primaryColor: true, portalTitle: true, status: true } } },
  });
  if (!circular) throw notFound("That tuition circular could not be found.");
  if (circular.tenant.status !== "ACTIVE") throw notFound("That tuition circular could not be found.");

  ok(res, { circular: publicCircularView(circular) });
});

router.get(
  "/tenants/:slug/tutors",
  resolveTenantParam,
  validate({
    query: z.object({
      q: z.string().trim().max(120).optional(),
      subject: z.string().optional(),
      classLevel: z.string().optional(),
      teachingMode: z.string().optional(),
      page: z.coerce.number().optional(),
      pageSize: z.coerce.number().optional(),
    }),
  }),
  async (req, res) => {
    const tenant = req.tenant!;
    if (tenant.status !== "ACTIVE") throw notFound("That agency portal is not available at the moment.");

    const settings = (tenant.settings ?? {}) as Record<string, unknown>;
    if (settings.allowTutorDirectory === false) {
      ok(res, { tutors: [], meta: pageMeta(1, 20, 0), directoryEnabled: false });
      return;
    }

    const query = req.query as Record<string, unknown>;
    const { page, pageSize, skip, take } = parsePaging(query);

    const where = {
      homeTenantId: tenant.id,
      accountStatus: "ACTIVE" as const,
      ...(query.subject ? { preferredSubjects: { has: String(query.subject) } } : {}),
      ...(query.classLevel ? { preferredClasses: { has: String(query.classLevel) } } : {}),
      ...(query.teachingMode ? { teachingModes: { has: String(query.teachingMode) } } : {}),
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
      prisma.tutorProfile.findMany({ where, orderBy: { verificationStatus: "desc" }, skip, take }),
      prisma.tutorProfile.count({ where }),
    ]);

    ok(res, {
      tutors: items.map(publicTutorView),
      meta: pageMeta(page, pageSize, total),
      directoryEnabled: true,
    });
  },
);

router.get("/tutors/:id", validate({ params: z.object({ id: z.string().min(1) }) }), async (req, res) => {
  const { id } = req.params as { id: string };
  const tutor = await prisma.tutorProfile.findFirst({
    where: { id, accountStatus: "ACTIVE", homeTenantId: { not: null } },
    include: { user: { select: { id: true } } },
  });
  if (!tutor) throw notFound("That tutor profile could not be found.");

  const reviews = await prisma.tutorReview.findMany({
    where: { tutorProfileId: tutor.id, status: "PUBLISHED" },
    select: { id: true, rating: true, comment: true, createdAt: true },
    orderBy: { createdAt: "desc" },
    take: 20,
  });

  ok(res, { tutor: publicTutorView(tutor), reviews });
});

export default router;
