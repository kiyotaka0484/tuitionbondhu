import type { Tenant } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { conflict, notFound } from "../../lib/errors.js";
import { slug as slugSchema } from "../../validation/common.js";
import type { FeePolicy } from "../../lib/money.js";

export const DEFAULT_FEE_POLICY: FeePolicy = {
  version: 1,
  rules: [{ type: "FIXED", amount: 2000, label: "Media fee (fixed)", appliesTo: "EVERY_PLACEMENT" }],
  disclaimer:
    "The media fee is agreed by this agency and confirmed before a placement is created. " +
    "No payment is taken automatically.",
};

export type CreateTenantInput = {
  name: string;
  slug: string;
  contactEmail: string;
  contactPhone: string;
  portalTitle?: string;
  primaryColor?: string;
  secondaryColor?: string;
  defaultLocale?: string;
  feePolicy?: FeePolicy;
};

export async function createTenant(input: CreateTenantInput): Promise<Tenant> {
  const slug = slugSchema.parse(input.slug);
  const existing = await prisma.tenant.findUnique({ where: { slug } });
  if (existing) throw conflict("That agency URL is already taken. Try a different one.");

  return prisma.tenant.create({
    data: {
      name: input.name,
      slug,
      portalTitle: input.portalTitle ?? input.name,
      contactEmail: input.contactEmail.toLowerCase(),
      contactPhone: input.contactPhone,
      primaryColor: input.primaryColor ?? "#0f766e",
      secondaryColor: input.secondaryColor ?? "#f59e0b",
      defaultLocale: input.defaultLocale ?? "bn",
      status: "ACTIVE",
      feePolicyVersion: input.feePolicy?.version ?? 1,
      feePolicy: (input.feePolicy ?? DEFAULT_FEE_POLICY) as never,
      tuitionCategories: defaultCategories() as never,
      serviceAreas: [] as never,
      settings: defaultSettings() as never,
    },
  });
}

export function defaultCategories(): Array<{ en: string; bn: string }> {
  return [
    { en: "Home tuition", bn: "বাসায় টিউশন" },
    { en: "Online tuition", bn: "অনলাইন টিউশন" },
    { en: "Hybrid tuition", bn: "হাইব্রিড টিউশন" },
    { en: "Exam preparation", bn: "পরীক্ষার প্রস্তুতি" },
    { en: "Admission test", bn: "ভর্তি পরীক্ষা" },
  ];
}

export function defaultSettings(): Record<string, unknown> {
  return {
    allowTutorRegistration: true,
    allowGuardianRequests: true,
    allowDuplicateApplications: false,
    requireReviewBeforePublish: false,
    requireGuardianConsentToPublish: true,
    defaultClassLevels: ["Primary", "Secondary", "SSC", "HSC", "Admission", "University"],
    supportedCurricula: ["BANGLA_MEDIUM", "ENGLISH_VERSION", "ENGLISH_MEDIUM", "MADRASA", "UNIVERSITY"],
    notificationPreferences: { inApp: true, email: false },
    logoUrl: null,
  };
}

export async function requireTenant(slug: string): Promise<Tenant> {
  const tenant = await prisma.tenant.findUnique({ where: { slug } });
  if (!tenant) throw notFound("That agency portal could not be found.");
  return tenant;
}
