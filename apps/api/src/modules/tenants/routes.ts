import { createRouter } from "../../lib/router.js";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { conflict, forbidden, notFound } from "../../lib/errors.js";
import { ok, created } from "../../lib/response.js";
import { validate } from "../../middleware/validate.js";
import { requireAuth, requireOwner, requirePermission, requireTenantAccess } from "../../middleware/auth.js";
import { PERMISSIONS, OWNER_ONLY_PERMISSIONS } from "../auth/permissions.js";
import { email as emailSchema, hexColor, optionalText, shortText } from "../../validation/common.js";
import { recordAudit } from "../audit/service.js";
import { hashSecret, randomToken } from "../../lib/crypto.js";
import { sendMail } from "../../services/mailer.js";
import { env, isProduction } from "../../config/env.js";
import { defaultCategories, defaultSettings } from "./service.js";

const router = createRouter();

router.use(requireAuth, requireTenantAccess);

const settingsSchema = z.object({
  name: shortText(120, "Agency name").optional(),
  portalTitle: shortText(120, "Portal title").optional(),
  portalDescription: optionalText(600),
  logoUrl: optionalText(300),
  primaryColor: hexColor.optional(),
  secondaryColor: hexColor.optional(),
  contactEmail: emailSchema.optional(),
  contactPhone: z.string().trim().min(6).max(30).optional(),
  defaultLocale: z.enum(["en", "bn"]).optional(),
  serviceAreas: z.array(z.object({ division: z.string().max(80), district: z.string().max(80) })).max(64).optional(),
  tuitionCategories: z.array(z.object({ en: z.string().max(80), bn: z.string().max(80) })).max(30).optional(),
  feePolicy: z
    .object({
      version: z.number().int().min(1).optional(),
      disclaimer: optionalText(600),
      rules: z
        .array(
          z.object({
            type: z.enum(["FIXED", "PERCENTAGE", "ONE_TIME", "MANUAL"]),
            amount: z.coerce.number().min(0).max(10_000_000).optional(),
            percent: z.coerce.number().min(0).max(100).optional(),
            label: z.string().trim().max(120).optional(),
            appliesTo: z.enum(["EVERY_PLACEMENT", "FIRST_PLACEMENT_ONLY"]).optional(),
          }),
        )
        .max(10)
        .optional(),
    })
    .optional(),
  settings: z
    .object({
      allowTutorRegistration: z.boolean().optional(),
      allowGuardianRequests: z.boolean().optional(),
      allowDuplicateApplications: z.boolean().optional(),
      requireReviewBeforePublish: z.boolean().optional(),
      requireGuardianConsentToPublish: z.boolean().optional(),
      defaultClassLevels: z.array(z.string().max(60)).max(40).optional(),
      supportedCurricula: z.array(z.string().max(40)).max(20).optional(),
      notificationPreferences: z
        .object({ inApp: z.boolean().optional(), email: z.boolean().optional() })
        .optional(),
    })
    .optional(),
});

router.get("/settings", requirePermission(PERMISSIONS.reportsView), async (req, res) => {
  const tenant = req.tenant!;
  ok(res, {
    settings: {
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
      status: tenant.status,
      feePolicy: tenant.feePolicy,
      feePolicyVersion: tenant.feePolicyVersion,
      tuitionCategories: tenant.tuitionCategories,
      serviceAreas: tenant.serviceAreas,
      settings: tenant.settings,
      customDomain: tenant.customDomain,
      domainVerifiedAt: tenant.domainVerifiedAt,
    },
    defaults: { tuitionCategories: defaultCategories(), settings: defaultSettings() },
  });
});

router.patch("/settings", requireOwner, validate({ body: settingsSchema }), async (req, res) => {
  const input = req.body as z.infer<typeof settingsSchema>;
  const tenant = req.tenant!;

  const feePolicyChanged =
    input.feePolicy !== undefined &&
    JSON.stringify(input.feePolicy) !== JSON.stringify(tenant.feePolicy);

  const updated = await prisma.tenant.update({
    where: { id: tenant.id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.portalTitle !== undefined ? { portalTitle: input.portalTitle } : {}),
      ...(input.portalDescription !== undefined ? { portalDescription: input.portalDescription ?? null } : {}),
      ...(input.logoUrl !== undefined ? { logoUrl: input.logoUrl ?? null } : {}),
      ...(input.primaryColor !== undefined ? { primaryColor: input.primaryColor } : {}),
      ...(input.secondaryColor !== undefined ? { secondaryColor: input.secondaryColor } : {}),
      ...(input.contactEmail !== undefined ? { contactEmail: input.contactEmail } : {}),
      ...(input.contactPhone !== undefined ? { contactPhone: input.contactPhone } : {}),
      ...(input.defaultLocale !== undefined ? { defaultLocale: input.defaultLocale } : {}),
      ...(input.serviceAreas !== undefined ? { serviceAreas: input.serviceAreas as never } : {}),
      ...(input.tuitionCategories !== undefined ? { tuitionCategories: input.tuitionCategories as never } : {}),
      ...(feePolicyChanged
        ? {
            feePolicy: {
              ...(input.feePolicy as object),
              version: (tenant.feePolicyVersion ?? 1) + 1,
            } as never,
            feePolicyVersion: (tenant.feePolicyVersion ?? 1) + 1,
          }
        : {}),
      ...(input.settings !== undefined
        ? { settings: { ...(tenant.settings as object), ...input.settings } as never }
        : {}),
    },
  });

  await recordAudit({
    actorUserId: req.auth!.user.id,
    tenantId: tenant.id,
    action: "tenant.settings_updated",
    entityType: "Tenant",
    entityId: tenant.id,
    metadata: {
      feePolicyChanged,
      fields: Object.keys(input).filter((key) => key !== "settings"),
    },
    ipAddress: req.ip,
  });

  ok(res, {
    settings: {
      ...updated,
      feePolicy: updated.feePolicy,
      tuitionCategories: updated.tuitionCategories,
      serviceAreas: updated.serviceAreas,
      settings: updated.settings,
    },
  });
});

// ---------------------------------------------------------------------------
// Staff management
// ---------------------------------------------------------------------------

router.get("/staff", requireOwner, async (req, res) => {
  const members = await prisma.tenantMembership.findMany({
    where: { tenantId: req.tenant!.id },
    include: { user: { select: { id: true, fullName: true, email: true, accountStatus: true, createdAt: true } } },
    orderBy: { createdAt: "asc" },
  });

  ok(res, {
    staff: members.map((member) => ({
      id: member.id,
      role: member.role,
      status: member.status,
      permissions: member.permissions,
      user: member.user,
      createdAt: member.createdAt,
    })),
    ownerOnlyPermissions: OWNER_ONLY_PERMISSIONS,
  });
});

router.post(
  "/staff",
  requireOwner,
  validate({
    body: z.object({
      email: emailSchema,
      role: z.enum(["AGENCY_OWNER", "AGENCY_STAFF"]).default("AGENCY_STAFF"),
      permissions: z.array(z.string().max(80)).max(40).default([]),
      fullName: optionalText(120),
    }),
  }),
  async (req, res) => {
    const { email, role, permissions, fullName } = req.body as {
      email: string;
      role: "AGENCY_OWNER" | "AGENCY_STAFF";
      permissions: string[];
      fullName?: string;
    };

    const existingUser = await prisma.user.findUnique({ where: { email } });
    if (existingUser) {
      const existingMembership = await prisma.tenantMembership.findUnique({
        where: { tenantId_userId: { tenantId: req.tenant!.id, userId: existingUser.id } },
      });
      if (existingMembership) throw conflict("That person is already a member of this agency.");
    }

    const token = randomToken(32);
    const invitation = await prisma.agencyInvitation.create({
      data: {
        tenantId: req.tenant!.id,
        email,
        role,
        permissions,
        tokenHash: hashSecret(token),
        invitedById: req.auth!.user.id,
        expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      },
    });

    const link = `${env.APP_URL}/accept-invite?token=${encodeURIComponent(token)}`;
    const mail = await sendMail({
      to: email,
      subject: `You were invited to join ${req.tenant!.name}`,
      text: `Join the agency workspace here:\n${link}\n\nThe invitation expires in 7 days.`,
    });

    await recordAudit({
      actorUserId: req.auth!.user.id,
      tenantId: req.tenant!.id,
      action: "tenant.staff_invited",
      entityType: "AgencyInvitation",
      entityId: invitation.id,
      metadata: { email, role, permissions },
      ipAddress: req.ip,
    });

    created(res, {
      invitation: { id: invitation.id, email, role, permissions, expiresAt: invitation.expiresAt },
      delivery: { delivered: mail.delivered, provider: mail.provider, detail: mail.detail },
      ...(!isProduction && env.EMAIL_PROVIDER === "log" ? { devLink: link } : {}),
    });
  },
);

router.patch(
  "/staff/:id",
  requireOwner,
  validate({
    params: z.object({ id: z.string().min(1) }),
    body: z.object({
      role: z.enum(["AGENCY_OWNER", "AGENCY_STAFF"]).optional(),
      permissions: z.array(z.string().max(80)).max(40).optional(),
      status: z.enum(["INVITED", "ACTIVE", "SUSPENDED"]).optional(),
    }),
  }),
  async (req, res) => {
    const { id } = req.params as { id: string };
    const body = req.body as { role?: string; permissions?: string[]; status?: string };

    const membership = await prisma.tenantMembership.findFirst({
      where: { id, tenantId: req.tenant!.id },
      include: { user: { select: { id: true, email: true, fullName: true } } },
    });
    if (!membership) throw notFound("That team member could not be found.");

    const sanitisedPermissions = (body.permissions ?? membership.permissions).filter(
      (permission) => !OWNER_ONLY_PERMISSIONS.includes(permission as never),
    );

    const updated = await prisma.tenantMembership.update({
      where: { id: membership.id },
      data: {
        ...(body.role ? { role: body.role as never } : {}),
        ...(body.permissions ? { permissions: sanitisedPermissions } : {}),
        ...(body.status ? { status: body.status as never } : {}),
      },
    });

    await recordAudit({
      actorUserId: req.auth!.user.id,
      tenantId: req.tenant!.id,
      action: "tenant.staff_updated",
      entityType: "TenantMembership",
      entityId: membership.id,
      metadata: { from: { role: membership.role, status: membership.status }, to: { role: updated.role, status: updated.status } },
      ipAddress: req.ip,
    });

    ok(res, { member: updated });
  },
);

router.delete("/staff/:id", requireOwner, validate({ params: z.object({ id: z.string().min(1) }) }), async (req, res) => {
  const { id } = req.params as { id: string };
  const membership = await prisma.tenantMembership.findFirst({
    where: { id, tenantId: req.tenant!.id },
    include: { user: { select: { id: true } } },
  });
  if (!membership) throw notFound("That team member could not be found.");
  if (membership.role === "AGENCY_OWNER") {
    const owners = await prisma.tenantMembership.count({
      where: { tenantId: req.tenant!.id, role: "AGENCY_OWNER", status: "ACTIVE" },
    });
    if (owners <= 1) throw conflict("An agency must keep at least one active owner.");
  }

  await prisma.tenantMembership.delete({ where: { id: membership.id } });

  await recordAudit({
    actorUserId: req.auth!.user.id,
    tenantId: req.tenant!.id,
    action: "tenant.staff_removed",
    entityType: "TenantMembership",
    entityId: membership.id,
    ipAddress: req.ip,
  });

  ok(res, { removed: true });
});

// ---------------------------------------------------------------------------
// Invitation acceptance (public)
// ---------------------------------------------------------------------------

export const acceptInvitationRouter = createRouter();

acceptInvitationRouter.post(
  "/accept-invite",
  validate({
    body: z.object({
      token: z.string().min(10),
      fullName: shortText(120, "Full name"),
      password: z.string().min(8).max(200),
    }),
  }),
  async (req, res) => {
    const { token, fullName, password } = req.body as { token: string; fullName: string; password: string };

    const invitation = await prisma.agencyInvitation.findUnique({
      where: { tokenHash: hashSecret(token) },
      include: { tenant: true },
    });
    if (!invitation || invitation.acceptedAt || invitation.expiresAt.getTime() < Date.now()) {
      throw notFound("That invitation is no longer valid. Ask the agency owner for a new one.");
    }

    const { hashPassword } = await import("../../lib/crypto.js");
    const passwordHash = await hashPassword(password);

    const user = await prisma.$transaction(async (tx) => {
      const existing = await tx.user.findUnique({ where: { email: invitation.email } });
      const account =
        existing ??
        (await tx.user.create({
          data: {
            email: invitation.email,
            passwordHash,
            fullName,
            accountStatus: "ACTIVE",
            emailVerifiedAt: new Date(),
            preferredLocale: invitation.tenant.defaultLocale === "en" ? "en" : "bn",
          },
        }));

      await tx.tenantMembership.upsert({
        where: { tenantId_userId: { tenantId: invitation.tenantId, userId: account.id } },
        create: {
          tenantId: invitation.tenantId,
          userId: account.id,
          role: invitation.role,
          permissions: invitation.permissions,
          status: "ACTIVE",
        },
        update: { role: invitation.role, permissions: invitation.permissions, status: "ACTIVE" },
      });

      await tx.agencyInvitation.update({ where: { id: invitation.id }, data: { acceptedAt: new Date() } });
      return account;
    });

    await recordAudit({
      actorUserId: user.id,
      tenantId: invitation.tenantId,
      action: "tenant.invitation_accepted",
      entityType: "TenantMembership",
      entityId: invitation.id,
    });

    ok(res, { accepted: true, email: user.email });
  },
);

export default router;
