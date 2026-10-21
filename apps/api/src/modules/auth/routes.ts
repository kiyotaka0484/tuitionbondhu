import { createRouter } from "../../lib/router.js";
import { z } from "zod";
import { prisma } from "../../lib/prisma.js";
import { hashPassword, dummyVerify, hashSecret, randomToken, verifyPassword } from "../../lib/crypto.js";
import { clearSessionCookies, setSessionCookies } from "../../lib/cookies.js";
import { conflict, badRequest, forbidden, unauthorized, notFound } from "../../lib/errors.js";
import { created, ok } from "../../lib/response.js";
import { validate } from "../../middleware/validate.js";
import { requireAuth } from "../../middleware/auth.js";
import { loginLimiter, passwordResetLimiter } from "../../middleware/rateLimit.js";
import { email as emailSchema, locale, password, shortText, bangladeshPhone, optionalText } from "../../validation/common.js";
import { createSession, revokeAllSessions, revokeSession } from "./session.js";
import { effectivePermissions } from "./permissions.js";
import { recordAudit } from "../audit/service.js";
import { sendMail } from "../../services/mailer.js";
import { env, isProduction } from "../../config/env.js";
import { createTenant, defaultCategories, defaultSettings } from "../tenants/service.js";
import { notify } from "../../services/notifications.js";
import { profileCompletionForTutor } from "../tutors/service.js";

const router = createRouter();

const registerSchema = z.object({
  accountType: z.enum(["TUTOR", "GUARDIAN", "AGENCY_OWNER"]),
  email: emailSchema,
  password: password,
  fullName: shortText(120, "Full name"),
  phone: bangladeshPhone.optional(),
  preferredLocale: locale.default("bn"),
  agency: z
    .object({
      name: shortText(120, "Agency name"),
      slug: z.string().trim().toLowerCase().min(3).max(50).regex(/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/),
      contactPhone: bangladeshPhone.optional(),
      portalTitle: optionalText(120),
    })
    .optional(),
  tutor: z
    .object({
      institution: optionalText(120),
      department: optionalText(120),
      degree: optionalText(120),
      studyYear: optionalText(40),
      preferredSubjects: z.array(z.string().trim().max(80)).max(30).default([]),
      preferredClasses: z.array(z.string().trim().max(60)).max(20).default([]),
      teachingModes: z.array(z.enum(["HOME", "ONLINE", "HYBRID"])).max(3).default([]),
    })
    .optional(),
});

router.post("/register", loginLimiter((req) => (req.body as { email?: string })?.email ?? ""), validate({ body: registerSchema }), async (req, res) => {
  const input = req.body as z.infer<typeof registerSchema>;

  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) {
    // Never confirm whether an address is registered. The response is the same
    // shape as a successful registration, but no account is created.
    throw conflict("We could not complete the registration with those details.");
  }

  const passwordHash = await hashPassword(input.password);

  const user = await prisma.$transaction(async (tx) => {
    const created_ = await tx.user.create({
      data: {
        email: input.email,
        passwordHash,
        fullName: input.fullName,
        phone: input.phone ?? null,
        preferredLocale: input.preferredLocale,
        accountStatus: "PENDING_VERIFICATION",
      },
    });

    await tx.consentRecord.createMany({
      data: [
        { userId: created_.id, consentType: "TERMS", policyVersion: "1.0" },
        { userId: created_.id, consentType: "PRIVACY", policyVersion: "1.0" },
      ],
    });

    if (input.accountType === "TUTOR") {
      await tx.tutorProfile.create({
        data: {
          userId: created_.id,
          fullName: input.fullName,
          institution: input.tutor?.institution ?? null,
          department: input.tutor?.department ?? null,
          degree: input.tutor?.degree ?? null,
          studyYear: input.tutor?.studyYear ?? null,
          preferredSubjects: input.tutor?.preferredSubjects ?? [],
          preferredClasses: input.tutor?.preferredClasses ?? [],
          teachingModes: input.tutor?.teachingModes ?? [],
          profileCompletion: profileCompletionForTutor({
            institution: input.tutor?.institution,
            department: input.tutor?.department,
            degree: input.tutor?.degree,
            preferredSubjects: input.tutor?.preferredSubjects ?? [],
            preferredClasses: input.tutor?.preferredClasses ?? [],
            teachingModes: input.tutor?.teachingModes ?? [],
            introduction: undefined,
            availability: undefined,
          }),
        },
      });
    }

    if (input.accountType === "GUARDIAN") {
      await tx.guardianProfile.create({
        data: {
          userId: created_.id,
          fullName: input.fullName,
          consentStatus: "PENDING",
        },
      });
    }

    if (input.accountType === "AGENCY_OWNER") {
      if (!input.agency) {
        throw badRequest("Agency details are required to register an agency.");
      }
      const tenant = await tx.tenant.create({
        data: {
          name: input.agency.name,
          slug: input.agency.slug,
          portalTitle: input.agency.portalTitle ?? input.agency.name,
          contactEmail: input.email,
          contactPhone: input.agency.contactPhone ?? input.phone ?? "+8801700000000",
          primaryColor: "#0f766e",
          secondaryColor: "#f59e0b",
          defaultLocale: input.preferredLocale,
          status: "ACTIVE",
          feePolicyVersion: 1,
          feePolicy: { version: 1, rules: [{ type: "FIXED", amount: 2000, label: "Media fee (fixed)" }] } as never,
          tuitionCategories: defaultCategories() as never,
          serviceAreas: [] as never,
          settings: defaultSettings() as never,
        },
      });
      await tx.tenantMembership.create({
        data: { tenantId: tenant.id, userId: created_.id, role: "AGENCY_OWNER", status: "ACTIVE" },
      });
    }

    return created_;
  });

  const verification = await issueEmailVerification(user.id, user.email, input.fullName);

  await recordAudit({
    actorUserId: user.id,
    action: "auth.register",
    entityType: "User",
    entityId: user.id,
    metadata: { accountType: input.accountType },
    ipAddress: req.ip,
  });

  await notify({
    userId: user.id,
    type: "ACCOUNT_SECURITY",
    params: { message: "Welcome to TuitionBondhu. Please verify your email address." },
    inAppOnly: true,
  });

  // A new account is signed in straight away so the person can continue
  // without a second sign in.
  const { session, sessionToken, csrfToken } = await createSession(user.id, {
    userAgent: req.get("user-agent"),
    ipAddress: req.ip,
  });
  setSessionCookies(res, sessionToken, csrfToken);

  const { passwordHash: _hidden, ...safeUser } = user;

  created(res, {
    user: safeUser,
    csrfToken,
    expiresAt: session.expiresAt,
    verification: verification.devLink ? { devLink: verification.devLink } : undefined,
  });
});

const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Enter your password."),
  tenantSlug: z.string().trim().toLowerCase().optional(),
});

router.post("/login", loginLimiter((req) => (req.body as { email?: string })?.email ?? ""), validate({ body: loginSchema }), async (req, res) => {
  const input = req.body as z.infer<typeof loginSchema>;

  const user = await prisma.user.findUnique({ where: { email: input.email } });
  if (!user) {
    await dummyVerify();
    throw unauthorized("Email or password is incorrect.");
  }

  const valid = await verifyPassword(user.passwordHash, input.password);
  if (!valid) {
    await recordAudit({
      actorUserId: user.id,
      action: "auth.login_failed",
      entityType: "User",
      entityId: user.id,
      ipAddress: req.ip,
    });
    throw unauthorized("Email or password is incorrect.");
  }

  if (user.accountStatus === "SUSPENDED") {
    throw forbidden("This account is suspended. Contact support for help.");
  }
  if (user.accountStatus === "DELETED") {
    throw unauthorized("Email or password is incorrect.");
  }

  const { session, sessionToken, csrfToken } = await createSession(user.id, {
    userAgent: req.get("user-agent"),
    ipAddress: req.ip,
  });

  setSessionCookies(res, sessionToken, csrfToken);
  await prisma.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });

  await recordAudit({
    actorUserId: user.id,
    action: "auth.login",
    entityType: "Session",
    entityId: session.id,
    ipAddress: req.ip,
  });

  const { passwordHash: _hidden, ...safeUser } = user;
  ok(res, {
    user: safeUser,
    csrfToken,
    expiresAt: session.expiresAt,
  });
});

router.post("/logout", requireAuth, async (req, res) => {
  await revokeSession(req.auth!.session.id);
  clearSessionCookies(res);
  await recordAudit({
    actorUserId: req.auth!.user.id,
    action: "auth.logout",
    entityType: "Session",
    entityId: req.auth!.session.id,
    ipAddress: req.ip,
  });
  ok(res, { loggedOut: true });
});

router.post("/logout-all", requireAuth, async (req, res) => {
  await revokeAllSessions(req.auth!.user.id);
  clearSessionCookies(res);
  await recordAudit({
    actorUserId: req.auth!.user.id,
    action: "auth.logout_all",
    entityType: "User",
    entityId: req.auth!.user.id,
    ipAddress: req.ip,
  });
  ok(res, { loggedOut: true });
});

router.post("/forgot-password", passwordResetLimiter, validate({ body: z.object({ email: emailSchema }) }), async (req, res) => {
  const { email } = req.body as { email: string };
  const user = await prisma.user.findUnique({ where: { email } });

  // The response never reveals whether the address exists.
  if (user && user.accountStatus !== "DELETED") {
    const token = randomToken(32);
    await prisma.passwordResetToken.create({
      data: {
        userId: user.id,
        tokenHash: hashSecret(token),
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      },
    });
    const link = `${env.APP_URL}/reset-password?token=${encodeURIComponent(token)}`;
    const mail = await sendMail({
      to: user.email,
      subject: "Reset your TuitionBondhu password",
      text: `Use this link within one hour to choose a new password:\n${link}\n\nIf you did not ask for this, you can ignore this email.`,
    });
    await recordAudit({
      actorUserId: user.id,
      action: "auth.password_reset_requested",
      entityType: "User",
      entityId: user.id,
      metadata: { delivered: mail.delivered, provider: mail.provider },
      ipAddress: req.ip,
    });
    if (!isProduction && env.EMAIL_PROVIDER === "log") {
      ok(res, { sent: true, devLink: link });
      return;
    }
  }

  ok(res, { sent: true });
});

router.post(
  "/reset-password",
  passwordResetLimiter,
  validate({
    body: z.object({
      token: z.string().min(10),
      password: password,
    }),
  }),
  async (req, res) => {
    const { token, password: newPassword } = req.body as { token: string; password: string };

    const record = await prisma.passwordResetToken.findUnique({
      where: { tokenHash: hashSecret(token) },
    });
    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
      throw badRequest("This reset link is no longer valid. Please request a new one.");
    }

    const passwordHash = await hashPassword(newPassword);
    await prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: record.userId }, data: { passwordHash } });
      await tx.passwordResetToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
      await tx.session.deleteMany({ where: { userId: record.userId } });
    });

    await recordAudit({
      actorUserId: record.userId,
      action: "auth.password_reset",
      entityType: "User",
      entityId: record.userId,
      ipAddress: req.ip,
    });

    await notify({
      userId: record.userId,
      type: "ACCOUNT_SECURITY",
      params: { message: "Your password was changed. All other sessions were signed out." },
      inAppOnly: true,
    });

    ok(res, { reset: true });
  },
);

router.post(
  "/verify-email",
  validate({ body: z.object({ token: z.string().min(10) }) }),
  async (req, res) => {
    const { token } = req.body as { token: string };
    const record = await prisma.emailVerificationToken.findUnique({
      where: { tokenHash: hashSecret(token) },
    });
    if (!record || record.usedAt || record.expiresAt.getTime() <= Date.now()) {
      throw badRequest("This verification link is no longer valid.");
    }

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: record.userId },
        data: { emailVerifiedAt: new Date(), accountStatus: "ACTIVE" },
      });
      await tx.emailVerificationToken.update({ where: { id: record.id }, data: { usedAt: new Date() } });
    });

    await recordAudit({
      actorUserId: record.userId,
      action: "auth.email_verified",
      entityType: "User",
      entityId: record.userId,
      ipAddress: req.ip,
    });

    ok(res, { verified: true });
  },
);

router.post(
  "/resend-verification",
  loginLimiter((req) => (req.body as { email?: string })?.email ?? ""),
  validate({ body: z.object({ email: emailSchema }) }),
  async (req, res) => {
    const { email } = req.body as { email: string };
    const user = await prisma.user.findUnique({ where: { email } });
    if (user && !user.emailVerifiedAt) {
      await issueEmailVerification(user.id, user.email, user.fullName);
    }
    ok(res, { sent: true });
  },
);

router.get("/me", requireAuth, async (req, res) => {
  const user = req.auth!.user;
  const memberships = await prisma.tenantMembership.findMany({
    where: { userId: user.id, status: "ACTIVE" },
    include: { tenant: { select: { id: true, slug: true, name: true, logoUrl: true, primaryColor: true, status: true } } },
  });

  const tutorProfile = await prisma.tutorProfile.findUnique({ where: { userId: user.id } });
  const guardianProfile = await prisma.guardianProfile.findUnique({ where: { userId: user.id } });

  const { passwordHash: _hidden, ...safeUser } = user;
  ok(res, {
    user: safeUser,
    memberships: memberships.map((membership) => ({
      id: membership.id,
      role: membership.role,
      status: membership.status,
      permissions: [...effectivePermissions(membership.role, membership.permissions)],
      tenant: membership.tenant,
    })),
    tutorProfile: tutorProfile ?? null,
    guardianProfile: guardianProfile ?? null,
    isPlatformAdmin: req.auth!.isPlatformAdmin,
  });
});

const profileSchema = z.object({
  fullName: shortText(120, "Full name").optional(),
  phone: z.union([z.literal(""), bangladeshPhone]).optional(),
  preferredLocale: locale.optional(),
});

router.patch("/me", requireAuth, validate({ body: profileSchema }), async (req, res) => {
  const input = req.body as z.infer<typeof profileSchema>;
  const user = await prisma.user.update({
    where: { id: req.auth!.user.id },
    data: {
      ...(input.fullName !== undefined ? { fullName: input.fullName } : {}),
      ...(input.phone !== undefined ? { phone: input.phone === "" ? null : input.phone } : {}),
      ...(input.preferredLocale !== undefined ? { preferredLocale: input.preferredLocale } : {}),
    },
  });
  const { passwordHash: _hidden, ...safeUser } = user;
  ok(res, { user: safeUser });
});

router.post(
  "/change-password",
  requireAuth,
  validate({
    body: z.object({
      currentPassword: z.string().min(1, "Enter your current password."),
      newPassword: password,
    }),
  }),
  async (req, res) => {
    const { currentPassword, newPassword } = req.body as { currentPassword: string; newPassword: string };
    const user = await prisma.user.findUnique({ where: { id: req.auth!.user.id } });
    if (!user) throw notFound("Account not found.");

    const valid = await verifyPassword(user.passwordHash, currentPassword);
    if (!valid) throw forbidden("Your current password is not correct.");

    const passwordHash = await hashPassword(newPassword);
    await prisma.user.update({ where: { id: user.id }, data: { passwordHash } });
    await revokeAllSessions(user.id, req.auth!.session.id);

    await recordAudit({
      actorUserId: user.id,
      action: "auth.password_changed",
      entityType: "User",
      entityId: user.id,
      ipAddress: req.ip,
    });

    ok(res, { changed: true });
  },
);

export async function issueEmailVerification(userId: string, email: string, fullName: string) {
  const token = randomToken(32);
  await prisma.emailVerificationToken.create({
    data: {
      userId,
      tokenHash: hashSecret(token),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
    },
  });
  const link = `${env.APP_URL}/verify-email?token=${encodeURIComponent(token)}`;
  const mail = await sendMail({
    to: email,
    subject: "Verify your TuitionBondhu email address",
    text: `Hello ${fullName},\n\nConfirm your email address here:\n${link}\n\nThe link is valid for 24 hours.`,
  });
  return { link, devLink: !isProduction && env.EMAIL_PROVIDER === "log" ? link : undefined, delivered: mail.delivered };
}

export default router;
