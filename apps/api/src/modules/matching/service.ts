import type { Prisma, TuitionCircular, TutorProfile } from "@prisma/client";
import { prisma } from "../../lib/prisma.js";

/**
 * Matching weights.
 *
 * The weights are fixed, documented and explainable. There is no opaque
 * score and no paid AI dependency: every point comes from a rule that is
 * listed in the reasons the user sees.
 */
export const MATCH_WEIGHTS = {
  subject: 30,
  classLevel: 12,
  curriculum: 8,
  location: 15,
  teachingMode: 10,
  availability: 10,
  budget: 10,
  qualification: 5,
} as const;

export type MatchReason = {
  key: string;
  label: string;
  labelBn: string;
  points: number;
  max: number;
  detail: string;
  detailBn: string;
};

export type MatchResult = {
  score: number;
  reasons: MatchReason[];
};

const normalise = (value: string) => value.trim().toLowerCase();

function overlap(a: string[], b: string[]): string[] {
  const setB = new Set(b.map(normalise));
  return a.filter((item) => setB.has(normalise(item)));
}

/**
 * Scores one tutor against a circular.
 *
 * The result is deterministic: the same tutor and circular always produce the
 * same score and the same reasons.
 */
export function scoreTutorForCircular(
  circular: Pick<
    TuitionCircular,
    "subjects" | "classLevel" | "curriculum" | "teachingMode" | "division" | "district" | "salaryAmount" | "daysPerWeek" | "tutorPreferences"
  >,
  tutor: Pick<
    TutorProfile,
    | "preferredSubjects"
    | "preferredClasses"
    | "curricula"
    | "teachingModes"
    | "preferredAreas"
    | "availability"
    | "expectedSalary"
    | "experienceYears"
    | "verificationStatus"
  >,
): MatchResult {
  const reasons: MatchReason[] = [];

  // --- subjects -----------------------------------------------------------
  const sharedSubjects = overlap(tutor.preferredSubjects, circular.subjects);
  const subjectPoints =
    circular.subjects.length === 0 ? 0 : (sharedSubjects.length / circular.subjects.length) * MATCH_WEIGHTS.subject;
  reasons.push({
    key: "subject",
    label: "Subject match",
    labelBn: "বিষয়ের মিল",
    points: round(subjectPoints),
    max: MATCH_WEIGHTS.subject,
    detail: sharedSubjects.length
      ? `Teaches ${sharedSubjects.join(", ")}`
      : "No shared subjects with the requested list",
    detailBn: sharedSubjects.length
      ? `${sharedSubjects.join(", ")} পড়াতে পারেন`
      : "চাওয়া তালিকার সাথে কোনো বিষয় মেলেনি",
  });

  // --- class level --------------------------------------------------------
  const classMatch = overlap(tutor.preferredClasses, [circular.classLevel]);
  const classPoints = classMatch.length ? MATCH_WEIGHTS.classLevel : 0;
  reasons.push({
    key: "classLevel",
    label: "Class experience",
    labelBn: "শ্রেণির অভিজ্ঞতা",
    points: classPoints,
    max: MATCH_WEIGHTS.classLevel,
    detail: classMatch.length ? `Comfortable with ${circular.classLevel}` : `Has not listed ${circular.classLevel}`,
    detailBn: classMatch.length ? `${circular.classLevel} শ্রেণিতে অভিজ্ঞ` : `${circular.classLevel} শ্রেণি উল্লেখ করা নেই`,
  });

  // --- curriculum ----------------------------------------------------------
  const curriculumMatch = overlap(tutor.curricula, [circular.curriculum]);
  const curriculumPoints = curriculumMatch.length ? MATCH_WEIGHTS.curriculum : 0;
  reasons.push({
    key: "curriculum",
    label: "Curriculum experience",
    labelBn: "পাঠ্যক্রমের অভিজ্ঞতা",
    points: curriculumPoints,
    max: MATCH_WEIGHTS.curriculum,
    detail: curriculumMatch.length ? `Teaches the ${circular.curriculum} curriculum` : "Curriculum not listed",
    detailBn: curriculumMatch.length ? `${circular.curriculum} পাঠ্যক্রমে অভিজ্ঞ` : "পাঠ্যক্রম উল্লেখ করা নেই",
  });

  // --- location ------------------------------------------------------------
  const areas = Array.isArray(tutor.preferredAreas) ? (tutor.preferredAreas as Array<{ division?: string; district?: string }>) : [];
  const areaMatch = areas.find(
    (area) =>
      (area.division ? normalise(area.division) === normalise(circular.division) : false) &&
      (area.district ? normalise(area.district) === normalise(circular.district) : true),
  );
  const locationPoints = areas.length === 0 ? MATCH_WEIGHTS.location / 2 : areaMatch ? MATCH_WEIGHTS.location : 0;
  reasons.push({
    key: "location",
    label: "Location",
    labelBn: "অবস্থান",
    points: round(locationPoints),
    max: MATCH_WEIGHTS.location,
    detail: areaMatch
      ? `Prefers ${areaMatch.district ?? circular.district}`
      : areas.length === 0
        ? "No preferred area listed yet"
        : "Prefers a different area",
    detailBn: areaMatch
      ? `${areaMatch.district ?? circular.district} এলাকা পছন্দ করেন`
      : areas.length === 0
        ? "পছন্দের এলাকা এখনো দেওয়া হয়নি"
        : "ভিন্ন এলাকা পছন্দ করেন",
  });

  // --- teaching mode -------------------------------------------------------
  const modeMatch = overlap(tutor.teachingModes, [circular.teachingMode]);
  const modePoints = modeMatch.length ? MATCH_WEIGHTS.teachingMode : 0;
  reasons.push({
    key: "teachingMode",
    label: "Teaching mode",
    labelBn: "পড়ানোর ধরন",
    points: modePoints,
    max: MATCH_WEIGHTS.teachingMode,
    detail: modeMatch.length ? `Available for ${circular.teachingMode.toLowerCase()} tuition` : "Teaching mode not listed",
    detailBn: modeMatch.length ? `${circular.teachingMode.toLowerCase()} টিউশনের জন্য উপলব্ধ` : "পড়ানোর ধরন উল্লেখ করা নেই",
  });

  // --- availability --------------------------------------------------------
  const availability = (tutor.availability ?? {}) as Record<string, unknown>;
  const availabilityDays = Object.keys(availability).filter((key) => {
    const slots = availability[key];
    return Array.isArray(slots) ? slots.length > 0 : Boolean(slots);
  });
  const daysWanted = circular.daysPerWeek;
  const availabilityRatio = daysWanted === 0 ? 1 : Math.min(availabilityDays.length / daysWanted, 1);
  const availabilityPoints = availabilityDays.length === 0 ? 0 : availabilityRatio * MATCH_WEIGHTS.availability;
  reasons.push({
    key: "availability",
    label: "Availability",
    labelBn: "সময়ের সুবিধা",
    points: round(availabilityPoints),
    max: MATCH_WEIGHTS.availability,
    detail: availabilityDays.length
      ? `${availabilityDays.length} day(s) marked as available`
      : "Availability not set",
    detailBn: availabilityDays.length ? `${availabilityDays.length} দিন সুবিধা আছে` : "সময়ের তথ্য দেওয়া হয়নি",
  });

  // --- budget --------------------------------------------------------------
  const salary = circular.salaryAmount;
  let budgetPoints = 0;
  let budgetDetail = "Expected salary not set";
  let budgetDetailBn = "প্রত্যাশিত সম্মানী দেওয়া হয়নি";
  if (tutor.expectedSalary) {
    const expected = tutor.expectedSalary;
    if (expected.lte(salary)) {
      budgetPoints = MATCH_WEIGHTS.budget;
      budgetDetail = "Expectation is within the offered salary";
      budgetDetailBn = "প্রত্যাশিত সম্মানী প্রদত্ত সম্মানীর মধ্যে";
    } else {
      const ratio = salary.div(expected).toNumber();
      budgetPoints = Math.max(0, ratio) * MATCH_WEIGHTS.budget;
      budgetDetail = "Expectation is above the offered salary";
      budgetDetailBn = "প্রত্যাশিত সম্মানী প্রদত্ত সম্মানীর চেয়ে বেশি";
    }
  }
  reasons.push({
    key: "budget",
    label: "Salary fit",
    labelBn: "সম্মানীর সঙ্গে মিল",
    points: round(budgetPoints),
    max: MATCH_WEIGHTS.budget,
    detail: budgetDetail,
    detailBn: budgetDetailBn,
  });

  // --- qualification -------------------------------------------------------
  const preferences = (circular.tutorPreferences ?? {}) as {
    minimumExperienceYears?: number;
    minimumQualification?: string;
  };
  const requiredExperience = preferences.minimumExperienceYears ?? 0;
  const qualificationPoints = tutor.experienceYears >= requiredExperience ? MATCH_WEIGHTS.qualification : 0;
  reasons.push({
    key: "qualification",
    label: "Experience requirement",
    labelBn: "অভিজ্ঞতার শর্ত",
    points: qualificationPoints,
    max: MATCH_WEIGHTS.qualification,
    detail:
      requiredExperience === 0
        ? "No minimum experience required"
        : tutor.experienceYears >= requiredExperience
          ? `${tutor.experienceYears} year(s) of experience`
          : `${requiredExperience} year(s) of experience required`,
    detailBn:
      requiredExperience === 0
        ? "সর্বনিম্ন অভিজ্ঞতার শর্ত নেই"
        : tutor.experienceYears >= requiredExperience
          ? `${tutor.experienceYears} বছরের অভিজ্ঞতা আছে`
          : `${requiredExperience} বছরের অভিজ্ঞতা প্রয়োজন`,
  });

  const score = round(reasons.reduce((total, reason) => total + reason.points, 0));
  return { score: Math.min(100, score), reasons };
}

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

/**
 * Recomputes and stores the match list for a circular.
 *
 * Only tutors of the same tenant are considered, and the circular's own
 * applicants are always included.
 */
export async function runMatchingForCircular(tenantId: string, circularId: string, limit = 25) {
  const circular = await prisma.tuitionCircular.findFirst({ where: { id: circularId, tenantId } });
  if (!circular) return [];

  const applicants = await prisma.tuitionApplication.findMany({
    where: { circularId, tenantId },
    select: { tutorProfileId: true },
  });
  const applicantIds = applicants.map((applicant) => applicant.tutorProfileId);

  const tutors = await prisma.tutorProfile.findMany({
    where: {
      accountStatus: "ACTIVE",
      ...(applicantIds.length ? { OR: [{ id: { in: applicantIds } }, { homeTenantId: tenantId }] } : { homeTenantId: tenantId }),
    },
    take: 200,
  });

  const scored = tutors
    .map((tutor) => ({ tutor, result: scoreTutorForCircular(circular, tutor) }))
    .sort((a, b) => b.result.score - a.result.score)
    .slice(0, limit);

  await prisma.$transaction(async (tx) => {
    for (const entry of scored) {
      await tx.tutorMatch.upsert({
        where: { circularId_tutorProfileId: { circularId, tutorProfileId: entry.tutor.id } },
        create: {
          tenantId,
          circularId,
          tutorProfileId: entry.tutor.id,
          score: entry.result.score,
          matchReasons: entry.result.reasons as never,
          status: "SUGGESTED",
        },
        update: {
          score: entry.result.score,
          matchReasons: entry.result.reasons as never,
        },
      });
    }
  });

  return scored.map((entry) => ({
    tutorProfileId: entry.tutor.id,
    fullName: entry.tutor.fullName,
    score: entry.result.score,
    reasons: entry.result.reasons,
  }));
}

/**
 * Recommends tutors for a guardian request.
 */
export async function recommendTutorsForRequest(
  tenantId: string,
  request: {
    subjects: string[];
    classLevel: string;
    curriculum: string;
    teachingMode: string;
    division: string;
    district: string;
    budgetMin: Prisma.Decimal | null;
    budgetMax: Prisma.Decimal | null;
  },
  limit = 10,
) {
  const tutors = await prisma.tutorProfile.findMany({
    where: { accountStatus: "ACTIVE", homeTenantId: tenantId },
    take: 200,
  });

  const pseudoCircular = {
    subjects: request.subjects,
    classLevel: request.classLevel,
    curriculum: request.curriculum,
    teachingMode: request.teachingMode,
    division: request.division,
    district: request.district,
    salaryAmount: request.budgetMax ?? request.budgetMin ?? 0,
    daysPerWeek: 2,
    tutorPreferences: {},
  } as unknown as TuitionCircular;

  return tutors
    .map((tutor) => ({ tutor, result: scoreTutorForCircular(pseudoCircular, tutor) }))
    .sort((a, b) => b.result.score - a.result.score)
    .slice(0, limit)
    .map((entry) => ({
      tutorProfileId: entry.tutor.id,
      fullName: entry.tutor.fullName,
      photoUrl: entry.tutor.photoUrl,
      verificationStatus: entry.tutor.verificationStatus,
      score: entry.result.score,
      reasons: entry.result.reasons,
    }));
}
