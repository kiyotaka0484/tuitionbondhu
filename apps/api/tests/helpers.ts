import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import { hash } from "@node-rs/argon2";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "..");

export const prisma = new PrismaClient();

const TABLES = [
  "NotificationDelivery",
  "Notification",
  "AuditLog",
  "AbuseReport",
  "SuspiciousActivity",
  "ConsentRecord",
  "DataExportRequest",
  "DataDeletionRequest",
  "UploadedAsset",
  "TutorReview",
  "AgencyFee",
  "TenantFeeSummary",
  "PlacementNote",
  "Placement",
  "ApplicationStatusEvent",
  "TuitionApplication",
  "TutorMatch",
  "SavedCircular",
  "TuitionCircular",
  "TuitionRequest",
  "GuardianProfile",
  "TutorProfile",
  "AgencyInvitation",
  "Session",
  "PasswordResetToken",
  "EmailVerificationToken",
  "TenantMembership",
  "User",
  "Tenant",
];

/** Removes every row so each test starts from a known state. */
export async function resetDatabase(): Promise<void> {
  await prisma.$executeRawUnsafe(
    `TRUNCATE TABLE ${TABLES.map((table) => `"${table}"`).join(", ")} RESTART IDENTITY CASCADE;`,
  );
}

export async function closeDatabase(): Promise<void> {
  await prisma.$disconnect();
}

export const PASSWORD = "TestPass123!";

export async function hashTestPassword(): Promise<string> {
  return hash(PASSWORD, { memoryCost: 19_456, timeCost: 2, parallelism: 1 });
}

export type TestAgency = {
  id: string;
  slug: string;
  name: string;
};

export async function createAgency(input: {
  slug: string;
  name: string;
  primaryColor?: string;
  feeAmount?: number;
}): Promise<TestAgency> {
  const tenant = await prisma.tenant.create({
    data: {
      slug: input.slug,
      name: input.name,
      portalTitle: input.name,
      contactEmail: `contact@${input.slug}.test`,
      contactPhone: "+8801700000000",
      status: "ACTIVE",
      feePolicyVersion: 1,
      feePolicy: {
        version: 1,
        rules: [{ type: "FIXED", amount: input.feeAmount ?? 2000, label: "Test media fee" }],
      },
      tuitionCategories: [],
      serviceAreas: [],
      settings: {},
    },
  });
  return { id: tenant.id, slug: tenant.slug, name: tenant.name };
}

export async function createUser(input: {
  email: string;
  fullName?: string;
  role?: "PLATFORM_ADMIN" | "AGENCY_OWNER" | "AGENCY_STAFF";
  tenantId?: string;
  permissions?: string[];
  password?: string;
}): Promise<{ id: string; email: string }> {
  const passwordHash = await hashTestPassword();
  const user = await prisma.user.create({
    data: {
      email: input.email,
      fullName: input.fullName ?? "Test User",
      passwordHash,
      accountStatus: "ACTIVE",
      emailVerifiedAt: new Date(),
    },
  });
  if (input.tenantId) {
    await prisma.tenantMembership.create({
      data: {
        tenantId: input.tenantId,
        userId: user.id,
        role: input.role ?? "AGENCY_STAFF",
        permissions: input.permissions ?? [],
        status: "ACTIVE",
      },
    });
  }
  return { id: user.id, email: user.email };
}

export async function createTutor(input: {
  email: string;
  fullName: string;
  tenantId?: string;
  subjects?: string[];
  classes?: string[];
  teachingModes?: string[];
  areas?: Array<{ division: string; district: string }>;
  expectedSalary?: number;
  verificationStatus?: "NOT_VERIFIED" | "PENDING" | "VERIFIED";
}): Promise<string> {
  const user = await prisma.user.create({
    data: {
      email: input.email,
      fullName: input.fullName,
      passwordHash: await hashTestPassword(),
      accountStatus: "ACTIVE",
      emailVerifiedAt: new Date(),
    },
  });
  const profile = await prisma.tutorProfile.create({
    data: {
      userId: user.id,
      homeTenantId: input.tenantId ?? null,
      fullName: input.fullName,
      preferredSubjects: input.subjects ?? [],
      preferredClasses: input.classes ?? [],
      curricula: ["BANGLA_MEDIUM"],
      teachingModes: input.teachingModes ?? ["HOME"],
      preferredAreas: (input.areas ?? []) as never,
      expectedSalary: input.expectedSalary ?? null,
      availability: { Sunday: ["10:00-12:00"] } as never,
      verificationStatus: input.verificationStatus ?? "NOT_VERIFIED",
      profileCompletion: 80,
    },
  });
  return profile.id;
}

export async function createGuardian(input: {
  email: string;
  fullName: string;
  tenantId?: string;
}): Promise<string> {
  const user = await prisma.user.create({
    data: {
      email: input.email,
      fullName: input.fullName,
      passwordHash: await hashTestPassword(),
      accountStatus: "ACTIVE",
      emailVerifiedAt: new Date(),
    },
  });
  const profile = await prisma.guardianProfile.create({
    data: { userId: user.id, homeTenantId: input.tenantId ?? null, fullName: input.fullName, consentStatus: "GRANTED" },
  });
  return profile.id;
}

export async function createCircular(input: {
  tenantId: string;
  createdById: string;
  title: string;
  status?: "DRAFT" | "PUBLISHED" | "PENDING_REVIEW";
  guardianProfileId?: string;
  salaryAmount?: number;
  subjects?: string[];
  division?: string;
  district?: string;
  classLevel?: string;
  teachingMode?: "HOME" | "ONLINE" | "HYBRID";
  deadline?: Date | null;
}): Promise<string> {
  const circular = await prisma.tuitionCircular.create({
    data: {
      tenantId: input.tenantId,
      referenceCode: `CIR-${Math.random().toString(36).slice(2, 8).toUpperCase()}`,
      title: input.title,
      curriculum: "BANGLA_MEDIUM",
      classLevel: input.classLevel ?? "SSC",
      subjects: input.subjects ?? ["Mathematics"],
      studentCount: 1,
      teachingMode: input.teachingMode ?? "HOME",
      division: input.division ?? "Dhaka",
      district: input.district ?? "Dhaka",
      locality: "Uttara",
      daysPerWeek: 2,
      minutesPerSession: 60,
      salaryAmount: input.salaryAmount ?? 8000,
      agencyFeeDisclosure: "FIXED",
      agencyFeeAmount: 2000,
      guardianConsent: true,
      publicationStatus: (input.status ?? "PUBLISHED") === "PUBLISHED" ? "PUBLIC" : "PRIVATE",
      status: input.status ?? "PUBLISHED",
      guardianProfileId: input.guardianProfileId ?? null,
      createdById: input.createdById,
      publishedAt: (input.status ?? "PUBLISHED") === "PUBLISHED" ? new Date() : null,
      deadline: input.deadline === undefined ? new Date(Date.now() + 10 * 86400000) : input.deadline,
    },
  });
  return circular.id;
}

export function repoRoot(): string {
  return ROOT;
}
