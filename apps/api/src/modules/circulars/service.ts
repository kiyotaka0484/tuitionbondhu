import type { CircularStatus, Prisma, TuitionCircular } from "@prisma/client";import { prisma } from "../../lib/prisma.js";
import { toMoneyString } from "../../lib/money.js";

/**
 * Allowed circular status transitions.
 *
 * The map is enforced on the server so a client cannot publish a cancelled
 * circular or revive an expired one.
 */
export const CIRCULAR_TRANSITIONS: Record<CircularStatus, CircularStatus[]> = {
  DRAFT: ["PENDING_REVIEW", "PUBLISHED", "CANCELLED"],
  PENDING_REVIEW: ["PUBLISHED", "REJECTED", "DRAFT", "CANCELLED"],
  PUBLISHED: ["PAUSED", "FILLED", "EXPIRED", "CANCELLED"],
  PAUSED: ["PUBLISHED", "EXPIRED", "CANCELLED"],
  FILLED: ["EXPIRED", "CANCELLED"],
  EXPIRED: [],
  CANCELLED: [],
  REJECTED: ["DRAFT", "CANCELLED"],
};

export function canTransition(from: CircularStatus, to: CircularStatus): boolean {
  if (from === to) return false;
  return CIRCULAR_TRANSITIONS[from].includes(to);
}

/**
 * The fields a tutor is allowed to see on a public circular.
 *
 * Guardian identity, the exact address, the guardian phone number and the
 * internal notes are deliberately absent.
 */
export function publicCircularView(circular: {
  id: string;
  tenantId: string;
  referenceCode: string;
  title: string;
  curriculum: string;
  classLevel: string;
  subjects: string[];
  studentCount: number;
  teachingMode: string;
  division: string;
  district: string;
  locality: string | null;
  daysPerWeek: number;
  minutesPerSession: number;
  salaryAmount: Prisma.Decimal | string | number;
  agencyFeeDisclosure: string;
  agencyFeeAmount: Prisma.Decimal | string | number | null;
  agencyFeeNote: string | null;
  preferredStartDate: Date | null;
  deadline: Date | null;
  specialRequirements: string | null;
  status: string;
  publishedAt: Date | null;
  createdAt: Date;
  tenant?: { name: string; slug: string; logoUrl: string | null; primaryColor: string; portalTitle: string };
}) {
  return {
    id: circular.id,
    referenceCode: circular.referenceCode,
    title: circular.title,
    curriculum: circular.curriculum,
    classLevel: circular.classLevel,
    subjects: circular.subjects,
    studentCount: circular.studentCount,
    teachingMode: circular.teachingMode,
    division: circular.division,
    district: circular.district,
    locality: circular.locality,
    daysPerWeek: circular.daysPerWeek,
    minutesPerSession: circular.minutesPerSession,
    salaryAmount: toMoneyString(circular.salaryAmount),
    agencyFeeDisclosure: circular.agencyFeeDisclosure,
    agencyFeeAmount: circular.agencyFeeAmount ? toMoneyString(circular.agencyFeeAmount) : null,
    agencyFeeNote: circular.agencyFeeNote,
    preferredStartDate: circular.preferredStartDate,
    deadline: circular.deadline,
    specialRequirements: circular.specialRequirements,
    status: circular.status,
    publishedAt: circular.publishedAt,
    createdAt: circular.createdAt,
    agency: circular.tenant
      ? {
          name: circular.tenant.name,
          slug: circular.tenant.slug,
          logoUrl: circular.tenant.logoUrl,
          primaryColor: circular.tenant.primaryColor,
          portalTitle: circular.tenant.portalTitle,
        }
      : undefined,
  };
}

/**
 * A fingerprint of the commercial content of a circular.
 *
 * Two circulars with the same fingerprint in the same agency are treated as
 * probable duplicates. The check is deterministic - it does not claim to
 * detect fraud on its own.
 */
export function duplicateFingerprint(input: {
  title: string;
  curriculum: string;
  classLevel: string;
  subjects: string[];
  division: string;
  district: string;
  locality?: string | null;
  salaryAmount: number | string;
  teachingMode: string;
}): string {
  const parts = [
    input.title.trim().toLowerCase().replace(/\s+/g, " "),
    input.curriculum,
    input.classLevel.trim().toLowerCase(),
    [...input.subjects].map((subject) => subject.trim().toLowerCase()).sort().join(","),
    input.division,
    input.district,
    (input.locality ?? "").trim().toLowerCase(),
    input.teachingMode,
    toMoneyString(input.salaryAmount),
  ];
  return parts.join("|");
}

export type DuplicateCandidate = {
  id: string;
  referenceCode: string;
  title: string;
  status: CircularStatus;
  deadline: Date | null;
};

export async function findPotentialDuplicates(
  tenantId: string,
  fingerprint: string,
  excludeCircularId?: string,
): Promise<DuplicateCandidate[]> {
  const candidates = await prisma.tuitionCircular.findMany({
    where: {
      tenantId,
      id: excludeCircularId ? { not: excludeCircularId } : undefined,
      status: { notIn: ["CANCELLED", "EXPIRED"] },
    },
    select: {
      id: true,
      referenceCode: true,
      title: true,
      curriculum: true,
      classLevel: true,
      subjects: true,
      division: true,
      district: true,
      locality: true,
      teachingMode: true,
      salaryAmount: true,
      status: true,
      deadline: true,
      createdAt: true,
    },
  });

  return candidates
    .filter((candidate) => {
      const candidateFingerprint = duplicateFingerprint({
        title: candidate.title,
        curriculum: candidate.curriculum,
        classLevel: candidate.classLevel,
        subjects: candidate.subjects,
        division: candidate.division,
        district: candidate.district,
        locality: candidate.locality,
        salaryAmount: toMoneyString(candidate.salaryAmount),
        teachingMode: candidate.teachingMode,
      });
      return candidateFingerprint === fingerprint;
    })
    .map((candidate) => ({
      id: candidate.id,
      referenceCode: candidate.referenceCode,
      title: candidate.title,
      status: candidate.status,
      deadline: candidate.deadline,
    }));
}

/**
 * Marks published circulars whose deadline has passed as expired.
 *
 * Called by the dashboard loader and by the platform health check so the
 * lists never show a stale circular as open.
 */
export async function expireOverdueCirculars(): Promise<number> {
  const { count } = await prisma.tuitionCircular.updateMany({
    where: { status: "PUBLISHED", deadline: { not: null, lt: new Date() } },
    data: { status: "EXPIRED" },
  });
  return count;
}

export type CircularListFilters = {
  status?: CircularStatus[];
  curriculum?: string;
  classLevel?: string;
  division?: string;
  district?: string;
  teachingMode?: string;
  minSalary?: number;
  maxSalary?: number;
  q?: string;
  subject?: string;
  onlyWithApplications?: boolean;
};

export function buildCircularWhere(tenantId: string, filters: CircularListFilters): Prisma.TuitionCircularWhereInput {
  const where: Prisma.TuitionCircularWhereInput = { tenantId };
  if (filters.status?.length) where.status = { in: filters.status };
  if (filters.curriculum) where.curriculum = filters.curriculum as never;
  if (filters.classLevel) where.classLevel = filters.classLevel;
  if (filters.division) where.division = filters.division;
  if (filters.district) where.district = filters.district;
  if (filters.teachingMode) where.teachingMode = filters.teachingMode as never;
  if (filters.subject) where.subjects = { has: filters.subject };
  if (filters.minSalary !== undefined || filters.maxSalary !== undefined) {
    where.salaryAmount = {
      ...(filters.minSalary !== undefined ? { gte: filters.minSalary } : {}),
      ...(filters.maxSalary !== undefined ? { lte: filters.maxSalary } : {}),
    };
  }
  if (filters.q) {
    where.OR = [
      { title: { contains: filters.q, mode: "insensitive" } },
      { referenceCode: { contains: filters.q, mode: "insensitive" } },
      { locality: { contains: filters.q, mode: "insensitive" } },
      { district: { contains: filters.q, mode: "insensitive" } },
      { subjects: { has: filters.q } },
    ];
  }
  if (filters.onlyWithApplications) {
    where.applications = { some: {} };
  }
  return where;
}
