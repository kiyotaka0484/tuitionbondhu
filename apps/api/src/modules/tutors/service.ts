import type { TutorProfile } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";
import { notFound } from "../../lib/errors.js";

export type TutorProfileInput = {
  institution?: string | null;
  department?: string | null;
  degree?: string | null;
  studyYear?: string | null;
  graduationStatus?: string | null;
  experienceYears?: number;
  preferredSubjects?: string[];
  preferredClasses?: string[];
  curricula?: string[];
  preferredAreas?: unknown;
  maxTravelKm?: number | null;
  teachingModes?: string[];
  availability?: unknown;
  expectedSalary?: unknown;
  languages?: string[];
  introduction?: string | null;
  qualifications?: unknown;
  references?: unknown;
};

/**
 * Profile completion is a weighted checklist.
 *
 * It is a usability hint only - it never grants a verification badge.
 */
export function profileCompletionForTutor(input: {
  institution?: string | null;
  department?: string | null;
  degree?: string | null;
  studyYear?: string | null;
  preferredSubjects?: string[];
  preferredClasses?: string[];
  teachingModes?: string[];
  introduction?: string | null;
  availability?: unknown;
}): number {
  const checks: Array<[boolean, number]> = [
    [Boolean(input.institution), 10],
    [Boolean(input.department), 8],
    [Boolean(input.degree || input.studyYear), 8],
    [(input.preferredSubjects?.length ?? 0) > 0, 15],
    [(input.preferredClasses?.length ?? 0) > 0, 12],
    [(input.teachingModes?.length ?? 0) > 0, 12],
    [Boolean(input.introduction), 15],
    [hasAvailability(input.availability), 10],
    [Boolean(input.degree || input.studyYear), 10],
  ];
  const total = checks.reduce((sum, [passed, weight]) => (passed ? sum + weight : sum), 0);
  return Math.min(100, total);
}

function hasAvailability(availability: unknown): boolean {
  if (!availability || typeof availability !== "object") return false;
  const value = availability as Record<string, unknown>;
  return Object.values(value).some((entry) => Array.isArray(entry) ? entry.length > 0 : Boolean(entry));
}

export async function getTutorProfile(userId: string): Promise<TutorProfile> {
  const profile = await prisma.tutorProfile.findUnique({ where: { userId } });
  if (!profile) throw notFound("No tutor profile exists for this account yet.");
  return profile;
}

export async function ensureTutorProfile(userId: string, fullName: string): Promise<TutorProfile> {
  const existing = await prisma.tutorProfile.findUnique({ where: { userId } });
  if (existing) return existing;
  return prisma.tutorProfile.create({ data: { userId, fullName } });
}

/**
 * The public view of a tutor.
 *
 * Verification claims, private references and identity documents are never
 * part of the public payload.
 */
export function publicTutorView(profile: {
  id: string;
  fullName: string;
  photoUrl: string | null;
  institution: string | null;
  department: string | null;
  degree: string | null;
  studyYear: string | null;
  graduationStatus: string | null;
  experienceYears: number;
  preferredSubjects: string[];
  preferredClasses: string[];
  curricula: string[];
  teachingModes: string[];
  languages: string[];
  introduction: string | null;
  verificationStatus: string;
  profileCompletion: number;
}) {
  return {
    id: profile.id,
    fullName: profile.fullName,
    photoUrl: profile.photoUrl,
    institution: profile.institution,
    department: profile.department,
    degree: profile.degree,
    studyYear: profile.studyYear,
    graduationStatus: profile.graduationStatus,
    experienceYears: profile.experienceYears,
    preferredSubjects: profile.preferredSubjects,
    preferredClasses: profile.preferredClasses,
    curricula: profile.curricula,
    teachingModes: profile.teachingModes,
    languages: profile.languages,
    introduction: profile.introduction,
    verificationStatus: profile.verificationStatus,
    profileCompletion: profile.profileCompletion,
  };
}
