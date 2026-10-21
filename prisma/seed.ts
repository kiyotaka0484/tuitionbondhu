/**
 * TuitionBondhu demo seed.
 *
 * The dataset is fictional. Names, phone numbers, addresses and email
 * addresses are invented for demonstration and point at non-routable
 * `.test` domains, so nothing here can reach a real person.
 *
 * The seed is repeatable: every record is upserted on a stable natural key,
 * so running it twice leaves the database in the same state.
 *
 * It refuses to run unless ALLOW_DEMO_SEED=true, so a production deployment
 * cannot create demo accounts by accident.
 */
import { PrismaClient, type Prisma } from "@prisma/client";
import { hash } from "@node-rs/argon2";

const prisma = new PrismaClient();

const DEMO_PASSWORD = "DemoPass123!";
const EMAIL_DOMAIN = "tuitionbondhu.test";

const ARGON_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 } as const;

async function hashPassword(password: string): Promise<string> {
  return hash(password, ARGON_OPTIONS);
}

function daysFromNow(days: number): Date {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000);
}

function monthsAgo(months: number, day = 12): Date {
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth() - months, day, 10, 0, 0);
}

const CATEGORIES = [
  { en: "Home tuition", bn: "বাসায় টিউশন" },
  { en: "Online tuition", bn: "অনলাইন টিউশন" },
  { en: "Hybrid tuition", bn: "হাইব্রিড টিউশন" },
  { en: "Exam preparation", bn: "পরীক্ষার প্রস্তুতি" },
  { en: "Admission test", bn: "ভর্তি পরীক্ষা" },
];

function defaultSettings() {
  return {
    allowTutorRegistration: true,
    allowGuardianRequests: true,
    allowDuplicateApplications: false,
    requireReviewBeforePublish: false,
    requireGuardianConsentToPublish: true,
    allowTutorDirectory: true,
    defaultClassLevels: ["Primary", "Secondary", "SSC", "HSC", "Admission Test", "University"],
    supportedCurricula: ["BANGLA_MEDIUM", "ENGLISH_VERSION", "ENGLISH_MEDIUM", "MADRASA", "UNIVERSITY"],
    notificationPreferences: { inApp: true, email: false },
  };
}

async function upsertUser(
  email: string,
  fullName: string,
  passwordHash: string,
  extra: Prisma.UserCreateInput = {},
) {
  return prisma.user.upsert({
    where: { email },
    create: {
      email,
      fullName,
      passwordHash,
      accountStatus: "ACTIVE",
      emailVerifiedAt: new Date(),
      preferredLocale: "bn",
      ...extra,
    },
    update: {
      fullName,
      passwordHash,
      accountStatus: "ACTIVE",
      emailVerifiedAt: new Date(),
      ...extra,
    },
  });
}

async function main() {
  if (process.env.ALLOW_DEMO_SEED !== "true") {
    console.error(
      "\nThe demo seed is disabled. Set ALLOW_DEMO_SEED=true in your environment to load the demonstration dataset.\n" +
        "This guard exists so demo accounts can never be created in a production deployment.\n",
    );
    process.exit(1);
  }

  if (process.argv.includes("--purge")) {
    await purge();
    return;
  }

  console.log("Seeding TuitionBondhu demonstration data...\n");
  const passwordHash = await hashPassword(DEMO_PASSWORD);

  // -------------------------------------------------------------------------
  // Platform
  // -------------------------------------------------------------------------
  const platformTenant = await prisma.tenant.upsert({
    where: { slug: "platform" },
    create: {
      slug: "platform",
      name: "TuitionBondhu Platform",
      portalTitle: "TuitionBondhu Platform",
      contactEmail: `admin@${EMAIL_DOMAIN}`,
      contactPhone: "+8800000000000",
      status: "ACTIVE",
      defaultLocale: "en",
      feePolicy: { version: 1, rules: [] } as never,
      tuitionCategories: [] as never,
      serviceAreas: [] as never,
      settings: { internal: true } as never,
    },
    update: {},
  });

  const admin = await upsertUser(`admin@${EMAIL_DOMAIN}`, "Platform Administrator", passwordHash, {
    preferredLocale: "en",
    role: undefined as never,
  } as Prisma.UserCreateInput);

  await prisma.tenantMembership.upsert({
    where: { tenantId_userId: { tenantId: platformTenant.id, userId: admin.id } },
    create: { tenantId: platformTenant.id, userId: admin.id, role: "PLATFORM_ADMIN", status: "ACTIVE" },
    update: { role: "PLATFORM_ADMIN", status: "ACTIVE" },
  });

  // -------------------------------------------------------------------------
  // Agencies
  // -------------------------------------------------------------------------
  const shonno = await prisma.tenant.upsert({
    where: { slug: "shonno-tuition" },
    create: {
      slug: "shonno-tuition",
      name: "স্বপ্ন টিউশন মিডিয়া",
      portalTitle: "স্বপ্ন টিউশন মিডিয়া",
      portalDescription: "বাংলাদেশের শিক্ষার্থীদের জন্য বিশ্বস্ত হোম ও অনলাইন টিউশন মিডিয়া।",
      logoUrl: null,
      primaryColor: "#0f766e",
      secondaryColor: "#f59e0b",
      contactEmail: `owner@shonno.${EMAIL_DOMAIN}`,
      contactPhone: "+8801000000001",
      defaultLocale: "bn",
      status: "ACTIVE",
      feePolicyVersion: 1,
      feePolicy: {
        version: 1,
        rules: [{ type: "FIXED", amount: 2500, label: "মিডিয়া ফি (নির্দিষ্ট)", appliesTo: "EVERY_PLACEMENT" }],
        disclaimer: "টিউশন নিশ্চিত করার আগে মিডিয়া ফির পরিমাণ ও শর্ত উভয় পক্ষকে জানানো হয়।",
      } as never,
      tuitionCategories: CATEGORIES as never,
      serviceAreas: [
        { division: "Dhaka", district: "Dhaka" },
        { division: "Dhaka", district: "Gazipur" },
        { division: "Chattogram", district: "Chattogram" },
      ] as never,
      settings: defaultSettings() as never,
    },
    update: {},
  });

  const universal = await prisma.tenant.upsert({
    where: { slug: "universal-tutor" },
    create: {
      slug: "universal-tutor",
      name: "Universal Tutor House",
      portalTitle: "Universal Tutor House",
      portalDescription: "Verified tutors for SSC, HSC, admission tests and university subjects.",
      logoUrl: null,
      primaryColor: "#4338ca",
      secondaryColor: "#f97316",
      contactEmail: `owner@universal.${EMAIL_DOMAIN}`,
      contactPhone: "+8801000000002",
      defaultLocale: "en",
      status: "ACTIVE",
      feePolicyVersion: 2,
      feePolicy: {
        version: 2,
        rules: [{ type: "PERCENTAGE", percent: 8, label: "Media fee (8% of monthly salary)" }],
        disclaimer:
          "The media fee is a percentage of the agreed monthly salary and is disclosed before a placement is confirmed.",
      } as never,
      tuitionCategories: CATEGORIES as never,
      serviceAreas: [
        { division: "Dhaka", district: "Dhaka" },
        { division: "Sylhet", district: "Sylhet" },
        { division: "Rajshahi", district: "Rajshahi" },
      ] as never,
      settings: defaultSettings() as never,
    },
    update: {},
  });

  const nobin = await prisma.tenant.upsert({
    where: { slug: "nobin-tuition" },
    create: {
      slug: "nobin-tuition",
      name: "নবীন টিউশন সলিউশন",
      portalTitle: "নবীন টিউশন সলিউশন",
      portalDescription: "উত্তরবঙ্গ ও ঢাকার ছাত্র-ছাত্রীদের জন্য অনলাইন টিউশন।",
      logoUrl: null,
      primaryColor: "#be123c",
      secondaryColor: "#0891b2",
      contactEmail: `owner@nobin.${EMAIL_DOMAIN}`,
      contactPhone: "+8801000000003",
      defaultLocale: "bn",
      status: "ACTIVE",
      feePolicyVersion: 1,
      feePolicy: {
        version: 1,
        rules: [{ type: "MANUAL", amount: 0, label: "Agreed case by case" }],
        disclaimer: "The media fee for each placement is agreed between the agency, guardian and tutor.",
      } as never,
      tuitionCategories: CATEGORIES as never,
      serviceAreas: [
        { division: "Rajshahi", district: "Rajshahi" },
        { division: "Rangpur", district: "Rangpur" },
      ] as never,
      settings: defaultSettings() as never,
    },
    update: {},
  });

  // -------------------------------------------------------------------------
  // People
  // -------------------------------------------------------------------------
  const owners: Array<{ email: string; name: string; tenantId: string }> = [
    { email: `owner@shonno.${EMAIL_DOMAIN}`, name: "রফিকুল ইসলাম", tenantId: shonno.id },
    { email: `owner@universal.${EMAIL_DOMAIN}`, name: "Sadia Rahman", tenantId: universal.id },
    { email: `owner@nobin.${EMAIL_DOMAIN}`, name: "সাব্বির হোসেন", tenantId: nobin.id },
  ];

  const ownerUsers = new Map<string, string>();
  for (const owner of owners) {
    const user = await upsertUser(owner.email, owner.name, passwordHash);
    ownerUsers.set(owner.email, user.id);
    await prisma.tenantMembership.upsert({
      where: { tenantId_userId: { tenantId: owner.tenantId, userId: user.id } },
      create: { tenantId: owner.tenantId, userId: user.id, role: "AGENCY_OWNER", status: "ACTIVE" },
      update: { role: "AGENCY_OWNER", status: "ACTIVE" },
    });
  }

  const staffUser = await upsertUser(`staff@shonno.${EMAIL_DOMAIN}`, "তানজিয়া আক্তার", passwordHash);
  await prisma.tenantMembership.upsert({
    where: { tenantId_userId: { tenantId: shonno.id, userId: staffUser.id } },
    create: {
      tenantId: shonno.id,
      userId: staffUser.id,
      role: "AGENCY_STAFF",
      status: "ACTIVE",
      permissions: ["circular.export", "placement.create", "placement.update", "fee.update"],
    },
    update: { role: "AGENCY_STAFF", status: "ACTIVE" },
  });

  const universalStaff = await upsertUser(`staff@universal.${EMAIL_DOMAIN}`, "Tanvir Hasan", passwordHash, {
    preferredLocale: "en",
  });
  await prisma.tenantMembership.upsert({
    where: { tenantId_userId: { tenantId: universal.id, userId: universalStaff.id } },
    create: { tenantId: universal.id, userId: universalStaff.id, role: "AGENCY_STAFF", status: "ACTIVE" },
    update: { role: "AGENCY_STAFF", status: "ACTIVE" },
  });

  type TutorSeed = {
    key: string;
    name: string;
    email: string;
    tenantId: string;
    institution: string;
    department: string;
    degree: string;
    studyYear: string;
    subjects: string[];
    classes: string[];
    curricula: string[];
    modes: string[];
    areas: Array<{ division: string; district: string; locality?: string }>;
    experience: number;
    salary: number;
    verification: "VERIFIED" | "PENDING" | "NOT_VERIFIED";
    languages: string[];
    introduction: string;
    availability: Record<string, string[]>;
  };

  const tutorSeeds: TutorSeed[] = [
    {
      key: "nusrat",
      name: "নুসরাত জাহান",
      email: `tutor.nusrat@${EMAIL_DOMAIN}`,
      tenantId: shonno.id,
      institution: "University of Dhaka",
      department: "Physics",
      degree: "BSc",
      studyYear: "3rd year",
      subjects: ["Physics", "Higher Mathematics", "Mathematics"],
      classes: ["SSC", "HSC", "Admission Test"],
      curricula: ["BANGLA_MEDIUM", "ENGLISH_VERSION"],
      modes: ["HOME", "ONLINE"],
      areas: [{ division: "Dhaka", district: "Dhaka", locality: "Uttara" }],
      experience: 2,
      salary: 9000,
      verification: "VERIFIED",
      languages: ["Bangla", "English"],
      introduction:
        "ঢাকা বিশ্ববিদ্যালয়ের পদার্থবিজ্ঞান বিভাগের শিক্ষার্থী। আমি SSC থেকে বিশ্ববিদ্যালয় পর্যায়ের উচ্চতর গণিত ও পদার্থবিজ্ঞান পড়াই। প্রতি সপ্তাহে ৩ দিন উত্তরা এলাকায় বাসায় টিউশন নেওয়া হয়।",
      availability: { Sunday: ["10:00-12:00"], Tuesday: ["18:00-20:00"], Thursday: ["17:00-19:00"] },
    },
    {
      key: "tanvir",
      name: "Tanvir Ahmed",
      email: `tutor.tanvir@${EMAIL_DOMAIN}`,
      tenantId: universal.id,
      institution: "BUET",
      department: "Mathematics",
      degree: "BSc Engineering",
      studyYear: "3rd year",
      subjects: ["Mathematics", "Physics", "ICT"],
      classes: ["Admission Test", "HSC", "University"],
      curricula: ["ENGLISH_MEDIUM", "ENGLISH_VERSION"],
      modes: ["ONLINE", "HYBRID"],
      areas: [{ division: "Dhaka", district: "Dhaka", locality: "Banani" }],
      experience: 3,
      salary: 14000,
      verification: "VERIFIED",
      languages: ["Bangla", "English"],
      introduction:
        "BUET mathematics student with three years of online tutoring experience. I teach admission test mathematics and ICT on Zoom and Google Meet.",
      availability: { Saturday: ["09:00-11:00"], Sunday: ["09:00-11:00"], Wednesday: ["20:00-21:30"] },
    },
    {
      key: "farzana",
      name: "ফারজানা পারভীন",
      email: `tutor.farzana@${EMAIL_DOMAIN}`,
      tenantId: shonno.id,
      institution: "Rajshahi University of Engineering & Technology",
      department: "Chemistry",
      degree: "BSc Engineering",
      studyYear: "2nd year",
      subjects: ["Chemistry", "Biology", "General Science"],
      classes: ["Secondary", "SSC"],
      curricula: ["BANGLA_MEDIUM"],
      modes: ["HOME"],
      areas: [{ division: "Dhaka", district: "Dhaka", locality: "Mirpur" }],
      experience: 1,
      salary: 7000,
      verification: "PENDING",
      languages: ["Bangla"],
      introduction:
        "রুয়েটের রসায়ন বিভাগের শিক্ষার্থী। মাধ্যমিক পর্যায়ে বিজ্ঞান বিষয়ে বাসায় পড়ানোর অভিজ্ঞতা আছে।",
      availability: { Friday: ["16:00-18:00"], Saturday: ["16:00-18:00"] },
    },
    {
      key: "sabbir",
      name: "সাব্বির হাসান",
      email: `tutor.sabbir@${EMAIL_DOMAIN}`,
      tenantId: nobin.id,
      institution: "Khulna University of Engineering & Technology",
      department: "Computer Science & Engineering",
      degree: "BSc Engineering",
      studyYear: "4th year",
      subjects: ["ICT", "Mathematics", "English"],
      classes: ["Secondary", "SSC", "HSC"],
      curricula: ["BANGLA_MEDIUM", "ENGLISH_MEDIUM"],
      modes: ["ONLINE"],
      areas: [{ division: "Rajshahi", district: "Rajshahi", locality: "Boalia" }],
      experience: 2,
      salary: 8000,
      verification: "VERIFIED",
      languages: ["Bangla", "English"],
      introduction:
        "KUET-এর কম্পিউটার সায়েন্স বিভাগের শিক্ষার্থী। আইসিটি ও গণিতে অনলাইন ক্লাস নিই।",
      availability: { Monday: ["19:00-21:00"], Wednesday: ["19:00-21:00"], Friday: ["19:00-21:00"] },
    },
    {
      key: "meghna",
      name: "মেঘলা চৌধুরী",
      email: `tutor.meghna@${EMAIL_DOMAIN}`,
      tenantId: universal.id,
      institution: "BRAC University",
      department: "English",
      degree: "BA",
      studyYear: "3rd year",
      subjects: ["English", "Bangla", "General Science"],
      classes: ["Primary", "Secondary", "SSC"],
      curricula: ["ENGLISH_VERSION", "BANGLA_MEDIUM"],
      modes: ["HOME", "ONLINE"],
      areas: [{ division: "Sylhet", district: "Sylhet", locality: "Zindabazar" }],
      experience: 2,
      salary: 6000,
      verification: "VERIFIED",
      languages: ["Bangla", "English"],
      introduction:
        "BRAC University-র ইংরেজি বিভাগের শিক্ষার্থী। প্রাথমিক থেকে এসএসসি পর্যন্ত ইংরেজি ও বাংলা পড়ানোর অভিজ্ঞতা।",
      availability: { Sunday: ["15:00-17:00"], Tuesday: ["15:00-17:00"], Thursday: ["15:00-17:00"] },
    },
    {
      key: "rubein",
      name: "রুবেইন হাসান",
      email: `tutor.rubein@${EMAIL_DOMAIN}`,
      tenantId: shonno.id,
      institution: "Shahjalal University of Science & Technology",
      department: "Mathematics",
      degree: "BSc",
      studyYear: "2nd year",
      subjects: ["Mathematics", "Physics", "ICT"],
      classes: ["SSC", "HSC"],
      curricula: ["BANGLA_MEDIUM"],
      modes: ["HOME"],
      areas: [{ division: "Dhaka", district: "Gazipur", locality: "Sreepur" }],
      experience: 1,
      salary: 6500,
      verification: "NOT_VERIFIED",
      languages: ["Bangla"],
      introduction: "শাজালাল বিশ্ববিদ্যালয়ের গণিত বিভাগের শিক্ষার্থী। গাজীপুর এলাকায় বাসায় টিউশন নেওয়া হয়।",
      availability: { Tuesday: ["16:00-18:00"], Thursday: ["16:00-18:00"] },
    },
    {
      key: "tanizia",
      name: "তানজিয়া রহমান",
      email: `tutor.tanizia@${EMAIL_DOMAIN}`,
      tenantId: universal.id,
      institution: "Independent University, Bangladesh",
      department: "Biochemistry",
      degree: "BSc",
      studyYear: "4th year",
      subjects: ["Biology", "Chemistry", "English"],
      classes: ["HSC", "Admission Test", "University"],
      curricula: ["ENGLISH_VERSION", "ENGLISH_MEDIUM"],
      modes: ["ONLINE"],
      areas: [{ division: "Dhaka", district: "Dhaka", locality: "Mohammadpur" }],
      experience: 1,
      salary: 7500,
      verification: "PENDING",
      languages: ["Bangla", "English"],
      introduction: "IUB biochemistry student. Biology and chemistry for HSC and medical admission tests, online only.",
      availability: { Sunday: ["11:00-13:00"], Monday: ["11:00-13:00"], Wednesday: ["11:00-13:00"] },
    },
    {
      key: "ariful",
      name: "আরিফুল ইসলাম",
      email: `tutor.ariful@${EMAIL_DOMAIN}`,
      tenantId: nobin.id,
      institution: "Chittagong University",
      department: "Physics",
      degree: "BSc",
      studyYear: "3rd year",
      subjects: ["Physics", "Mathematics", "General Science"],
      classes: ["Secondary", "SSC"],
      curricula: ["BANGLA_MEDIUM"],
      modes: ["HOME", "HYBRID"],
      areas: [{ division: "Rangpur", district: "Rangpur", locality: "Station Road" }],
      experience: 3,
      salary: 5500,
      verification: "VERIFIED",
      languages: ["Bangla"],
      introduction:
        "চট্টগ্রাম বিশ্ববিদ্যালয়ের পদার্থবিজ্ঞান বিভাগের শিক্ষার্থী। রংপুর শহরে মাধ্যমিক পর্যায়ে পড়ানোর অভিজ্ঞতা।",
      availability: { Saturday: ["11:00-13:00"], Sunday: ["11:00-13:00"] },
    },
  ];

  const tutorProfiles = new Map<string, string>();
  for (const tutor of tutorSeeds) {
    const user = await upsertUser(tutor.email, tutor.name, passwordHash);
    const profile = await prisma.tutorProfile.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        homeTenantId: tutor.tenantId,
        fullName: tutor.name,
        institution: tutor.institution,
        department: tutor.department,
        degree: tutor.degree,
        studyYear: tutor.studyYear,
        experienceYears: tutor.experience,
        preferredSubjects: tutor.subjects,
        preferredClasses: tutor.classes,
        curricula: tutor.curricula,
        preferredAreas: tutor.areas as never,
        teachingModes: tutor.modes,
        availability: tutor.availability as never,
        expectedSalary: tutor.salary,
        languages: tutor.languages,
        introduction: tutor.introduction,
        qualifications: [{ title: `${tutor.degree} in ${tutor.department}`, institution: tutor.institution }] as never,
        verificationStatus: tutor.verification,
        profileCompletion: 92,
        accountStatus: "ACTIVE",
      },
      update: {
        homeTenantId: tutor.tenantId,
        fullName: tutor.name,
        institution: tutor.institution,
        department: tutor.department,
        degree: tutor.degree,
        preferredSubjects: tutor.subjects,
        preferredClasses: tutor.classes,
        curricula: tutor.curricula,
        preferredAreas: tutor.areas as never,
        teachingModes: tutor.modes,
        availability: tutor.availability as never,
        expectedSalary: tutor.salary,
        languages: tutor.languages,
        introduction: tutor.introduction,
        verificationStatus: tutor.verification,
      },
    });
    tutorProfiles.set(tutor.key, profile.id);
  }

  type GuardianSeed = {
    key: string;
    name: string;
    email: string;
    tenantId: string;
    areas: Array<{ division: string; district: string; locality?: string }>;
    relationship: string;
  };

  const guardianSeeds: GuardianSeed[] = [
    {
      key: "salman",
      name: "মোহাম্মদ সালমান",
      email: `guardian.salman@${EMAIL_DOMAIN}`,
      tenantId: shonno.id,
      areas: [{ division: "Dhaka", district: "Dhaka", locality: "Uttara Sector 4" }],
      relationship: "Father",
    },
    {
      key: "rahima",
      name: "রহিমা বেগম",
      email: `guardian.rahima@${EMAIL_DOMAIN}`,
      tenantId: shonno.id,
      areas: [{ division: "Dhaka", district: "Dhaka", locality: "Mirpur DOHS" }],
      relationship: "Mother",
    },
    {
      key: "shahriar",
      name: "শাহরিয়ার আহমেদ",
      email: `guardian.shahriar@${EMAIL_DOMAIN}`,
      tenantId: universal.id,
      areas: [{ division: "Chattogram", district: "Chattogram", locality: "Agrabad" }],
      relationship: "Father",
    },
    {
      key: "nazma",
      name: "নাজমা সুলতানা",
      email: `guardian.nazma@${EMAIL_DOMAIN}`,
      tenantId: universal.id,
      areas: [{ division: "Sylhet", district: "Sylhet", locality: "Zindabazar" }],
      relationship: "Mother",
    },
    {
      key: "abul",
      name: "আবুল কালাম",
      email: `guardian.abul@${EMAIL_DOMAIN}`,
      tenantId: nobin.id,
      areas: [{ division: "Rajshahi", district: "Rajshahi", locality: "Shaheed Kamaruzzaman Central" }],
      relationship: "Father",
    },
    {
      key: "fatema",
      name: "ফাতেমা খাতুন",
      email: `guardian.fatema@${EMAIL_DOMAIN}`,
      tenantId: nobin.id,
      areas: [{ division: "Rangpur", district: "Rangpur", locality: "Carmichael College" }],
      relationship: "Mother",
    },
  ];

  const guardianProfiles = new Map<string, string>();
  for (const guardian of guardianSeeds) {
    const user = await upsertUser(guardian.email, guardian.name, passwordHash);
    const profile = await prisma.guardianProfile.upsert({
      where: { userId: user.id },
      create: {
        userId: user.id,
        homeTenantId: guardian.tenantId,
        fullName: guardian.name,
        relationship: guardian.relationship,
        studentCount: 1,
        preferredAreas: guardian.areas as never,
        contactPreferences: { allowTutorContact: true, preferredChannel: "PHONE", bestTime: "After 5pm" } as never,
        consentStatus: "GRANTED",
      },
      update: { homeTenantId: guardian.tenantId, fullName: guardian.name, consentStatus: "GRANTED" },
    });
    guardianProfiles.set(guardian.key, profile.id);
  }

  // -------------------------------------------------------------------------
  // Circulars
  // -------------------------------------------------------------------------
  type CircularSeed = {
    referenceCode: string;
    tenantId: string;
    createdById: string;
    guardianProfileId?: string;
    title: string;
    curriculum: Prisma.TuitionCircularCreateInput["curriculum"];
    classLevel: string;
    subjects: string[];
    studentCount: number;
    teachingMode: Prisma.TuitionCircularCreateInput["teachingMode"];
    division: string;
    district: string;
    locality?: string;
    locationDetails?: string;
    daysPerWeek: number;
    minutesPerSession: number;
    salaryAmount: number;
    agencyFeeDisclosure: string;
    agencyFeeAmount?: number;
    status: Prisma.TuitionCircularCreateInput["status"];
    daysToDeadline: number;
    publishedDaysAgo?: number;
    preferredStartDate?: Date;
    tutorPreferences: Prisma.InputJsonValue;
  };

  const circularSeeds: CircularSeed[] = [
    {
      referenceCode: "CIR-DEMO001",
      tenantId: shonno.id,
      createdById: ownerUsers.get(`owner@shonno.${EMAIL_DOMAIN}`)!,
      guardianProfileId: guardianProfiles.get("salman"),
      title: "উচ্চতর গণিত ও পদার্থবিজ্ঞান (এসএসসি সাপ্লিমেন্টালি)",
      curriculum: "BANGLA_MEDIUM",
      classLevel: "SSC",
      subjects: ["Mathematics", "Physics"],
      studentCount: 1,
      teachingMode: "HOME",
      division: "Dhaka",
      district: "Dhaka",
      locality: "Uttara Sector 4",
      locationDetails: "বাসার কাছাকাছি, বিকেল ৫টার পরে",
      daysPerWeek: 3,
      minutesPerSession: 90,
      salaryAmount: 9000,
      agencyFeeDisclosure: "FIXED",
      agencyFeeAmount: 2500,
      status: "PUBLISHED",
      daysToDeadline: 12,
      publishedDaysAgo: 6,
      preferredStartDate: daysFromNow(20),
      tutorPreferences: { genderPreference: "ANY", minimumExperienceYears: 1 },
    },
    {
      referenceCode: "CIR-DEMO002",
      tenantId: shonno.id,
      createdById: staffUser.id,
      guardianProfileId: guardianProfiles.get("rahima"),
      title: "মাধ্যমিক বিজ্ঞান (রসায়ন ও জীববিজ্ঞান)",
      curriculum: "BANGLA_MEDIUM",
      classLevel: "Secondary",
      subjects: ["Chemistry", "Biology"],
      studentCount: 1,
      teachingMode: "HOME",
      division: "Dhaka",
      district: "Dhaka",
      locality: "Mirpur DOHS",
      daysPerWeek: 2,
      minutesPerSession: 60,
      salaryAmount: 7000,
      agencyFeeDisclosure: "FIXED",
      agencyFeeAmount: 2500,
      status: "PUBLISHED",
      daysToDeadline: 8,
      publishedDaysAgo: 3,
      preferredStartDate: daysFromNow(14),
      tutorPreferences: { genderPreference: "FEMALE", minimumExperienceYears: 1 },
    },
    {
      referenceCode: "CIR-DEMO003",
      tenantId: shonno.id,
      createdById: ownerUsers.get(`owner@shonno.${EMAIL_DOMAIN}`)!,
      title: "ইংরেজি ভার্সন - মাধ্যমিক ইংরেজি (গ্রামার ফোকাস)",
      curriculum: "ENGLISH_VERSION",
      classLevel: "Secondary",
      subjects: ["English"],
      studentCount: 1,
      teachingMode: "ONLINE",
      division: "Dhaka",
      district: "Dhaka",
      locality: "Mohammadpur",
      daysPerWeek: 2,
      minutesPerSession: 60,
      salaryAmount: 6000,
      agencyFeeDisclosure: "NOT_DISCLOSED",
      status: "DRAFT",
      daysToDeadline: 20,
      tutorPreferences: { genderPreference: "ANY" },
    },
    {
      referenceCode: "CIR-DEMO004",
      tenantId: shonno.id,
      createdById: ownerUsers.get(`owner@shonno.${EMAIL_DOMAIN}`)!,
      title: "গণিত - এইচএসসি (ডিজিটাল ভার্সন)",
      curriculum: "BANGLA_MEDIUM",
      classLevel: "HSC",
      subjects: ["Mathematics"],
      studentCount: 1,
      teachingMode: "ONLINE",
      division: "Dhaka",
      district: "Gazipur",
      locality: "Sreepur",
      daysPerWeek: 2,
      minutesPerSession: 60,
      salaryAmount: 8000,
      agencyFeeDisclosure: "FIXED",
      agencyFeeAmount: 2500,
      status: "PUBLISHED",
      daysToDeadline: -2,
      publishedDaysAgo: 40,
      tutorPreferences: { genderPreference: "ANY" },
    },
    {
      referenceCode: "CIR-DEMO005",
      tenantId: shonno.id,
      createdById: ownerUsers.get(`owner@shonno.${EMAIL_DOMAIN}`)!,
      title: "আইসিটি - অনলাইন কোর্স (ক্লাস ৬-৮)",
      curriculum: "BANGLA_MEDIUM",
      classLevel: "Primary",
      subjects: ["ICT"],
      studentCount: 1,
      teachingMode: "ONLINE",
      division: "Dhaka",
      district: "Dhaka",
      daysPerWeek: 1,
      minutesPerSession: 45,
      salaryAmount: 5000,
      agencyFeeDisclosure: "NOT_DISCLOSED",
      status: "PENDING_REVIEW",
      daysToDeadline: 15,
      tutorPreferences: { genderPreference: "ANY" },
    },
    {
      referenceCode: "CIR-DEMO006",
      tenantId: universal.id,
      createdById: ownerUsers.get(`owner@universal.${EMAIL_DOMAIN}`)!,
      guardianProfileId: guardianProfiles.get("shahriar"),
      title: "Admission Test Mathematics (University & Medical)",
      curriculum: "ENGLISH_MEDIUM",
      classLevel: "Admission Test",
      subjects: ["Mathematics", "Higher Mathematics"],
      studentCount: 1,
      teachingMode: "HYBRID",
      division: "Chattogram",
      district: "Chattogram",
      locality: "Agrabad",
      daysPerWeek: 3,
      minutesPerSession: 90,
      salaryAmount: 15000,
      agencyFeeDisclosure: "PERCENTAGE",
      status: "PUBLISHED",
      daysToDeadline: 10,
      publishedDaysAgo: 9,
      preferredStartDate: daysFromNow(10),
      tutorPreferences: { genderPreference: "ANY", minimumExperienceYears: 2, minimumQualification: "University student" },
    },
    {
      referenceCode: "CIR-DEMO007",
      tenantId: universal.id,
      createdById: universalStaff.id,
      guardianProfileId: guardianProfiles.get("nazma"),
      title: "English Language & Literature (HSC)",
      curriculum: "ENGLISH_VERSION",
      classLevel: "HSC",
      subjects: ["English"],
      studentCount: 1,
      teachingMode: "HOME",
      division: "Sylhet",
      district: "Sylhet",
      locality: "Zindabazar",
      daysPerWeek: 3,
      minutesPerSession: 60,
      salaryAmount: 7500,
      agencyFeeDisclosure: "PERCENTAGE",
      status: "PUBLISHED",
      daysToDeadline: 18,
      publishedDaysAgo: 4,
      preferredStartDate: daysFromNow(25),
      tutorPreferences: { genderPreference: "ANY" },
    },
    {
      referenceCode: "CIR-DEMO008",
      tenantId: universal.id,
      createdById: ownerUsers.get(`owner@universal.${EMAIL_DOMAIN}`)!,
      title: "Biology for Medical Admission",
      curriculum: "ENGLISH_VERSION",
      classLevel: "Admission Test",
      subjects: ["Biology", "Chemistry"],
      studentCount: 1,
      teachingMode: "ONLINE",
      division: "Dhaka",
      district: "Dhaka",
      locality: "Mohammadpur",
      daysPerWeek: 2,
      minutesPerSession: 90,
      salaryAmount: 12000,
      agencyFeeDisclosure: "PERCENTAGE",
      status: "FILLED",
      daysToDeadline: 5,
      publishedDaysAgo: 20,
      tutorPreferences: { genderPreference: "ANY", minimumExperienceYears: 1 },
    },
    {
      referenceCode: "CIR-DEMO009",
      tenantId: universal.id,
      createdById: universalStaff.id,
      title: "Primary School Mathematics (Class 4-5)",
      curriculum: "ENGLISH_VERSION",
      classLevel: "Primary",
      subjects: ["Mathematics"],
      studentCount: 1,
      teachingMode: "HOME",
      division: "Dhaka",
      district: "Dhaka",
      locality: "Banani",
      daysPerWeek: 2,
      minutesPerSession: 60,
      salaryAmount: 5500,
      agencyFeeDisclosure: "PERCENTAGE",
      status: "EXPIRED",
      daysToDeadline: -20,
      publishedDaysAgo: 60,
      tutorPreferences: { genderPreference: "ANY" },
    },
    {
      referenceCode: "CIR-DEMO010",
      tenantId: nobin.id,
      createdById: ownerUsers.get(`owner@nobin.${EMAIL_DOMAIN}`)!,
      guardianProfileId: guardianProfiles.get("abul"),
      title: "পদার্থবিজ্ঞান - মাধ্যমিক (রাজশাহী)",
      curriculum: "BANGLA_MEDIUM",
      classLevel: "Secondary",
      subjects: ["Physics", "Mathematics"],
      studentCount: 1,
      teachingMode: "HOME",
      division: "Rajshahi",
      district: "Rajshahi",
      locality: "Boalia",
      daysPerWeek: 2,
      minutesPerSession: 60,
      salaryAmount: 6000,
      agencyFeeDisclosure: "MANUAL",
      status: "PUBLISHED",
      daysToDeadline: 14,
      publishedDaysAgo: 5,
      preferredStartDate: daysFromNow(18),
      tutorPreferences: { genderPreference: "ANY" },
    },
    {
      referenceCode: "CIR-DEMO011",
      tenantId: nobin.id,
      createdById: ownerUsers.get(`owner@nobin.${EMAIL_DOMAIN}`)!,
      guardianProfileId: guardianProfiles.get("fatema"),
      title: "আইসিটি ও কম্পিউটার - অনলাইন (রংপুর)",
      curriculum: "BANGLA_MEDIUM",
      classLevel: "Secondary",
      subjects: ["ICT", "Mathematics"],
      studentCount: 1,
      teachingMode: "ONLINE",
      division: "Rangpur",
      district: "Rangpur",
      locality: "Station Road",
      daysPerWeek: 2,
      minutesPerSession: 45,
      salaryAmount: 5500,
      agencyFeeDisclosure: "MANUAL",
      status: "PUBLISHED",
      daysToDeadline: 22,
      publishedDaysAgo: 2,
      tutorPreferences: { genderPreference: "ANY" },
    },
    {
      referenceCode: "CIR-DEMO012",
      tenantId: nobin.id,
      createdById: ownerUsers.get(`owner@nobin.${EMAIL_DOMAIN}`)!,
      title: "বিজ্ঞান - প্রাথমিক (বিজ্ঞানী পাঠশালা)",
      curriculum: "MADRASA",
      classLevel: "Primary",
      subjects: ["General Science", "Bangla"],
      studentCount: 1,
      teachingMode: "HOME",
      division: "Rangpur",
      district: "Rangpur",
      locality: "Carmichael College",
      daysPerWeek: 3,
      minutesPerSession: 45,
      salaryAmount: 5000,
      agencyFeeDisclosure: "MANUAL",
      status: "CANCELLED",
      daysToDeadline: -1,
      publishedDaysAgo: 12,
      tutorPreferences: { genderPreference: "ANY" },
    },
  ];

  const circularIds = new Map<string, string>();
  for (const seed of circularSeeds) {
    const deadline = daysFromNow(seed.daysToDeadline);
    const data = {
      tenantId: seed.tenantId,
      referenceCode: seed.referenceCode,
      title: seed.title,
      curriculum: seed.curriculum,
      classLevel: seed.classLevel,
      subjects: seed.subjects,
      studentCount: seed.studentCount,
      teachingMode: seed.teachingMode,
      division: seed.division,
      district: seed.district,
      locality: seed.locality ?? null,
      locationDetails: seed.locationDetails ?? null,
      daysPerWeek: seed.daysPerWeek,
      minutesPerSession: seed.minutesPerSession,
      salaryAmount: seed.salaryAmount,
      agencyFeeDisclosure: seed.agencyFeeDisclosure,
      agencyFeeAmount: seed.agencyFeeAmount ?? null,
      agencyFeeNote: seed.agencyFeeAmount ? "নিশ্চিতকরণের আগে উভয় পক্ষকে জানানো হয়" : null,
      preferredStartDate: seed.preferredStartDate ?? null,
      deadline,
      specialRequirements: null,
      guardianConsent: Boolean(seed.guardianProfileId),
      publicationStatus: seed.status === "PUBLISHED" ? "PUBLIC" : "PRIVATE",
      status: seed.status,
      guardianProfileId: seed.guardianProfileId ?? null,
      createdById: seed.createdById,
      tutorPreferences: seed.tutorPreferences,
      publishedAt: seed.publishedDaysAgo ? monthsAgo(0, Math.max(1, 28 - seed.publishedDaysAgo)) : null,
    };

    const circular = await prisma.tuitionCircular.upsert({
      where: { tenantId_referenceCode: { tenantId: seed.tenantId, referenceCode: seed.referenceCode } },
      create: data,
      update: data,
    });
    circularIds.set(seed.referenceCode, circular.id);
  }

  // -------------------------------------------------------------------------
  // Applications
  // -------------------------------------------------------------------------
  type ApplicationSeed = {
    circularCode: string;
    tutorKey: string;
    status: Prisma.TuitionApplicationCreateInput["status"];
    coverMessage: string;
    createdDaysAgo: number;
  };

  const applicationSeeds: ApplicationSeed[] = [
    {
      circularCode: "CIR-DEMO001",
      tutorKey: "nusrat",
      status: "PLACEMENT_CONFIRMED",
      coverMessage: "আমি উচ্চতর গণিত ও পদার্থবিজ্ঞানে ২ বছর ধরে পড়াই। উত্তরা এলাকায় নিয়মিত পড়াতে পারি।",
      createdDaysAgo: 5,
    },
    {
      circularCode: "CIR-DEMO001",
      tutorKey: "rubein",
      status: "SHORTLISTED",
      coverMessage: "I teach mathematics and physics for SSC students and live close to Gazipur Sreepur.",
      createdDaysAgo: 4,
    },
    {
      circularCode: "CIR-DEMO002",
      tutorKey: "farzana",
      status: "UNDER_REVIEW",
      coverMessage: "রাসায়ন ও জীববিজ্ঞানে আমার ১ বছরের বাসায় টিউশনের অভিজ্ঞতা আছে।",
      createdDaysAgo: 2,
    },
    {
      circularCode: "CIR-DEMO002",
      tutorKey: "nusrat",
      status: "SUBMITTED",
      coverMessage: "Chemistry can be taken from me, though physics is my stronger subject.",
      createdDaysAgo: 1,
    },
    {
      circularCode: "CIR-DEMO006",
      tutorKey: "tanvir",
      status: "PLACEMENT_CONFIRMED",
      coverMessage:
        "BUET mathematics student with three years of admission test teaching. I can take hybrid classes at Agrabad.",
      createdDaysAgo: 8,
    },
    {
      circularCode: "CIR-DEMO006",
      tutorKey: "tanizia",
      status: "GUARDIAN_REVIEW",
      coverMessage: "I can help with the biology part of the admission syllabus alongside mathematics.",
      createdDaysAgo: 6,
    },
    {
      circularCode: "CIR-DEMO007",
      tutorKey: "meghna",
      status: "SHORTLISTED",
      coverMessage: "BRAC University English student, three years of HSC English teaching in Sylhet.",
      createdDaysAgo: 3,
    },
    {
      circularCode: "CIR-DEMO008",
      tutorKey: "tanizia",
      status: "PLACEMENT_CONFIRMED",
      coverMessage: "Biochemistry student with a medical admission focus. I can start right away.",
      createdDaysAgo: 18,
    },
    {
      circularCode: "CIR-DEMO010",
      tutorKey: "ariful",
      status: "SELECTED",
      coverMessage: "চট্টগ্রাম বিশ্ববিদ্যালয়ের শিক্ষার্থী, রাজশাহীতে বাসায় পড়ানোর অভিজ্ঞতা আছে।",
      createdDaysAgo: 4,
    },
    {
      circularCode: "CIR-DEMO011",
      tutorKey: "sabbir",
      status: "SHORTLISTED",
      coverMessage: "KUET CSE student. I teach ICT and mathematics online to class 6-10 students.",
      createdDaysAgo: 1,
    },
    {
      circularCode: "CIR-DEMO003",
      tutorKey: "rubein",
      status: "SUBMITTED",
      coverMessage: "I can take secondary level English grammar classes online.",
      createdDaysAgo: 1,
    },
  ];

  const statusHistory: Record<string, string[]> = {
    SUBMITTED: ["SUBMITTED"],
    UNDER_REVIEW: ["SUBMITTED", "UNDER_REVIEW"],
    SHORTLISTED: ["SUBMITTED", "UNDER_REVIEW", "SHORTLISTED"],
    GUARDIAN_REVIEW: ["SUBMITTED", "UNDER_REVIEW", "SHORTLISTED", "GUARDIAN_REVIEW"],
    SELECTED: ["SUBMITTED", "UNDER_REVIEW", "SHORTLISTED", "SELECTED"],
    PLACEMENT_CONFIRMED: ["SUBMITTED", "UNDER_REVIEW", "SHORTLISTED", "SELECTED", "PLACEMENT_CONFIRMED"],
  };

  for (const seed of applicationSeeds) {
    const circularId = circularIds.get(seed.circularCode)!;
    const tutorProfileId = tutorProfiles.get(seed.tutorKey)!;
    const circular = circularSeeds.find((entry) => entry.referenceCode === seed.circularCode)!;
    const createdAt = new Date(Date.now() - seed.createdDaysAgo * 24 * 60 * 60 * 1000);

    const application = await prisma.tuitionApplication.upsert({
      where: { circularId_tutorProfileId: { circularId, tutorProfileId } },
      create: {
        tenantId: circular.tenantId,
        circularId,
        tutorProfileId,
        status: seed.status,
        coverMessage: seed.coverMessage,
        createdAt,
        updatedAt: createdAt,
      },
      update: { status: seed.status, coverMessage: seed.coverMessage },
    });

    const existingEvents = await prisma.applicationStatusEvent.count({ where: { applicationId: application.id } });
    if (existingEvents === 0) {
      const steps = statusHistory[seed.status] ?? ["SUBMITTED"];
      for (let index = 0; index < steps.length; index += 1) {
        await prisma.applicationStatusEvent.create({
          data: {
            tenantId: circular.tenantId,
            applicationId: application.id,
            fromStatus: index === 0 ? null : (steps[index - 1] as never),
            toStatus: steps[index] as never,
            actorUserId: index === 0 ? null : circular.createdById,
            note: index === 0 ? "Application submitted" : null,
            createdAt: new Date(createdAt.getTime() + index * 3_600_000),
          },
        });
      }
    }
  }

  // -------------------------------------------------------------------------
  // Placements and fees
  // -------------------------------------------------------------------------
  type PlacementSeed = {
    circularCode: string;
    tutorKey: string;
    guardianKey: string;
    agreedSalary: number;
    startDate: Date;
    status: Prisma.PlacementCreateInput["status"];
    feeStatus: Prisma.AgencyFeeCreateInput["status"];
    feeAmount: number;
    feeType: Prisma.AgencyFeeCreateInput["feeType"];
    paymentReference?: string;
    paymentMethod?: Prisma.AgencyFeeCreateInput["paymentMethod"];
  };

  const placementSeeds: PlacementSeed[] = [
    {
      circularCode: "CIR-DEMO001",
      tutorKey: "nusrat",
      guardianKey: "salman",
      agreedSalary: 9000,
      startDate: daysFromNow(10),
      status: "ACTIVE",
      feeStatus: "PAID",
      feeAmount: 2500,
      feeType: "FIXED",
      paymentReference: "DEMO-TRX-0001",
      paymentMethod: "BKASH",
    },
    {
      circularCode: "CIR-DEMO006",
      tutorKey: "tanvir",
      guardianKey: "shahriar",
      agreedSalary: 15000,
      startDate: daysFromNow(6),
      status: "CONFIRMED",
      feeStatus: "AGREED",
      feeAmount: 1200,
      feeType: "PERCENTAGE",
    },
    {
      circularCode: "CIR-DEMO008",
      tutorKey: "tanizia",
      guardianKey: "nazma",
      agreedSalary: 12000,
      startDate: daysFromNow(-20),
      status: "COMPLETED",
      feeStatus: "PAID",
      feeAmount: 960,
      feeType: "PERCENTAGE",
      paymentReference: "DEMO-TRX-0002",
      paymentMethod: "MANUAL_CASH",
    },
  ];

  for (const seed of placementSeeds) {
    const circularId = circularIds.get(seed.circularCode)!;
    const tutorProfileId = tutorProfiles.get(seed.tutorKey)!;
    const guardianProfileId = guardianProfiles.get(seed.guardianKey)!;
    const circular = circularSeeds.find((entry) => entry.referenceCode === seed.circularCode)!;

    const existing = await prisma.placement.findFirst({
      where: { tenantId: circular.tenantId, circularId, tutorProfileId },
    });

    const placement =
      existing ??
      (await prisma.placement.create({
        data: {
          tenantId: circular.tenantId,
          circularId,
          tutorProfileId,
          guardianProfileId,
          agreedSalary: seed.agreedSalary,
          startDate: seed.startDate,
          schedule: { daysPerWeek: circular.daysPerWeek, minutesPerSession: circular.minutesPerSession },
          status: seed.status,
          confirmationDetails: {
            feeDisclosure: { total: seed.feeAmount.toFixed(2), policyVersion: 1 },
            confirmedBy: "demo-seed",
          },
          followUpAt: seed.status === "ACTIVE" ? daysFromNow(7) : null,
        },
      }));

    const existingFee = await prisma.agencyFee.findFirst({ where: { placementId: placement.id } });
    if (existingFee) {
      // The demo dataset is reset to its documented state on every run, so a
      // repeated seed always produces the same records.
      await prisma.agencyFee.update({
        where: { id: existingFee.id },
        data: {
          status: seed.feeStatus,
          amount: seed.feeAmount,
          feeType: seed.feeType,
          paymentMethod: seed.paymentMethod ?? null,
          paymentReference: seed.paymentReference ?? null,
          policyVersion: circular.tenantId === universal.id ? 2 : 1,
        },
      });
    } else {
      await prisma.agencyFee.create({
        data: {
          tenantId: circular.tenantId,
          placementId: placement.id,
          feeType: seed.feeType,
          amount: seed.feeAmount,
          currency: "BDT",
          policyVersion: circular.tenantId === universal.id ? 2 : 1,
          status: seed.feeStatus,
          agreedAt: new Date(),
          paymentMethod: seed.paymentMethod ?? null,
          paymentReference: seed.paymentReference ?? null,
          paymentNote: seed.paymentReference
            ? "Manually recorded by the agency from the demonstration dataset."
            : null,
        },
      });
    }
  }

  // Recalculate the fee summary per tenant.
  for (const tenant of [shonno, universal, nobin]) {
    const fees = await prisma.agencyFee.findMany({ where: { tenantId: tenant.id } });
    let billed = 0;
    let collected = 0;
    for (const fee of fees) {
      if (fee.status === "WAIVED") continue;
      billed += fee.amount.toNumber();
      if (fee.status === "PAID") collected += fee.amount.toNumber();
    }
    await prisma.tenantFeeSummary.upsert({
      where: { tenantId: tenant.id },
      create: { tenantId: tenant.id, totalBilled: billed, totalCollected: collected, outstanding: billed - collected },
      update: { totalBilled: billed, totalCollected: collected, outstanding: billed - collected },
    });
  }

  // -------------------------------------------------------------------------
  // Guardian requests, notifications, moderation
  // -------------------------------------------------------------------------
  const requestSeeds = [
    {
      referenceCode: "REQ-DEMO001",
      tenantId: universal.id,
      guardianKey: "shahriar",
      title: "Medical admission test - Biology & Chemistry",
      curriculum: "ENGLISH_VERSION" as const,
      classLevel: "Admission Test",
      subjects: ["Biology", "Chemistry"],
      budgetMin: 10000,
      budgetMax: 14000,
      teachingMode: "ONLINE" as const,
      division: "Chattogram",
      district: "Chattogram",
      locality: "Agrabad",
      status: "MATCHING" as const,
    },
    {
      referenceCode: "REQ-DEMO002",
      tenantId: nobin.id,
      guardianKey: "abul",
      title: "Physics for class 9",
      curriculum: "BANGLA_MEDIUM" as const,
      classLevel: "Secondary",
      subjects: ["Physics"],
      budgetMin: 5000,
      budgetMax: 7000,
      teachingMode: "HOME" as const,
      division: "Rajshahi",
      district: "Rajshahi",
      locality: "Boalia",
      status: "OPEN" as const,
    },
  ];

  for (const seed of requestSeeds) {
    const guardianProfileId = guardianProfiles.get(seed.guardianKey)!;
    await prisma.tuitionRequest.upsert({
      where: { tenantId_referenceCode: { tenantId: seed.tenantId, referenceCode: seed.referenceCode } },
      create: {
        tenantId: seed.tenantId,
        guardianProfileId,
        referenceCode: seed.referenceCode,
        title: seed.title,
        curriculum: seed.curriculum,
        classLevel: seed.classLevel,
        subjects: seed.subjects,
        budgetMin: seed.budgetMin,
        budgetMax: seed.budgetMax,
        teachingMode: seed.teachingMode,
        division: seed.division,
        district: seed.district,
        locality: seed.locality,
        details: "Demo request created by the seed script.",
        status: seed.status,
      },
      update: { status: seed.status },
    });
  }

  // A few notifications for the agency owner and one tutor.
  const shonnoOwner = ownerUsers.get(`owner@shonno.${EMAIL_DOMAIN}`)!;
  const nusratUser = await prisma.user.findUnique({ where: { email: `tutor.nusrat@${EMAIL_DOMAIN}` } });
  if (nusratUser) {
    const existing = await prisma.notification.count({ where: { userId: nusratUser.id } });
    if (existing === 0) {
      await prisma.notification.createMany({
        data: [
          {
            userId: nusratUser.id,
            tenantId: shonno.id,
            type: "SHORTLISTED",
            title: 'You were shortlisted for "উচ্চতর গণিত ও পদার্থবিজ্ঞান"',
            message: 'আপনাকে সংক্ষিপ্ত তালিকায় রাখা হয়েছে',
            link: "/tutor/applications",
          },
          {
            userId: nusratUser.id,
            tenantId: shonno.id,
            type: "PLACEMENT_CONFIRMED",
            title: 'Tuition confirmed for "উচ্চতর গণিত ও পদার্থবিজ্ঞান"',
            message: "টিউশন নিশ্চিত হয়েছে",
            link: "/tutor/applications",
          },
        ],
      });
    }
  }

  const ownerNotifications = await prisma.notification.count({ where: { userId: shonnoOwner } });
  if (ownerNotifications === 0) {
    await prisma.notification.create({
      data: {
        userId: shonnoOwner,
        tenantId: shonno.id,
        type: "ANNOUNCEMENT",
        title: "Welcome to the demonstration dataset",
        message:
          "This account and the data around it are demonstration data for local evaluation only. Do not use them in production.",
      },
    });
  }

  const reportCount = await prisma.abuseReport.count();
  if (reportCount === 0) {
    await prisma.abuseReport.create({
      data: {
        tenantId: shonno.id,
        reporterUserId: ownerUsers.get(`owner@shonno.${EMAIL_DOMAIN}`),
        subject: "CIRCULAR",
        reportedEntityId: circularIds.get("CIR-DEMO012")!,
        reason: "DUPLICATE_CIRCULAR",
        description: "Demonstration report: this circular looks similar to an earlier one.",
        status: "OPEN",
      },
    });
  }

  const auditCount = await prisma.auditLog.count({ where: { action: "seed.executed" } });
  if (auditCount === 0) {
    await prisma.auditLog.createMany({
      data: [
        {
          tenantId: shonno.id,
          actorUserId: shonnoOwner,
          action: "seed.executed",
          entityType: "Tenant",
          entityId: shonno.id,
          metadata: { note: "Demonstration dataset loaded" },
        },
        {
          tenantId: universal.id,
          actorUserId: ownerUsers.get(`owner@universal.${EMAIL_DOMAIN}`),
          action: "seed.executed",
          entityType: "Tenant",
          entityId: universal.id,
          metadata: { note: "Demonstration dataset loaded" },
        },
      ],
    });
  }

  console.log("Seed complete.\n");
  console.log("Demo accounts (password for every account: DemoPass123!)\n");
  console.log("  Platform administrator : admin@tuitionbondhu.test");
  console.log("  Agency owner           : owner@shonno.tuitionbondhu.test        (স্বপ্ন টিউশন মিডিয়া)");
  console.log("  Agency owner           : owner@universal.tuitionbondhu.test     (Universal Tutor House)");
  console.log("  Agency owner           : owner@nobin.tuitionbondhu.test         (নবীন টিউশন সলিউশন)");
  console.log("  Agency staff           : staff@shonno.tuitionbondhu.test");
  console.log("  Tutor                  : tutor.nusrat@tuitionbondhu.test");
  console.log("  Tutor                  : tutor.tanvir@tuitionbondhu.test");
  console.log("  Tutor                  : tutor.farzana@tuitionbondhu.test");
  console.log("  Guardian               : guardian.salman@tuitionbondhu.test");
  console.log("  Guardian               : guardian.shahriar@tuitionbondhu.test\n");
  console.log("  These accounts are demonstration data. Do not deploy them as real accounts.\n");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });

/**
 * Removes the demonstration dataset.
 *
 * Only records that belong to the demonstration tenants are removed, so a
 * real agency on the same database is untouched.
 */
async function purge() {
  console.log("Removing the TuitionBondhu demonstration data...\n");
  const demoTenants = await prisma.tenant.findMany({
    where: { slug: { in: ["platform", "shonno-tuition", "universal-tutor", "nobin-tuition"] } },
    select: { id: true, slug: true },
  });
  const tenantIds = demoTenants.map((tenant) => tenant.id);

  await prisma.$transaction(async (tx) => {
    await tx.auditLog.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await tx.notification.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await tx.abuseReport.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await tx.agencyFee.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await tx.tenantFeeSummary.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await tx.placementNote.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await tx.placement.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await tx.applicationStatusEvent.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await tx.tuitionApplication.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await tx.tutorMatch.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await tx.savedCircular.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await tx.tuitionCircular.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await tx.tuitionRequest.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await tx.tutorReview.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await tx.agencyInvitation.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await tx.tenantMembership.deleteMany({ where: { tenantId: { in: tenantIds } } });
    await tx.tutorProfile.deleteMany({ where: { homeTenantId: { in: tenantIds } } });
    await tx.guardianProfile.deleteMany({ where: { homeTenantId: { in: tenantIds } } });
    await tx.session.deleteMany({ where: { user: { email: { endsWith: "@tuitionbondhu.test" } } } });
    await tx.user.deleteMany({ where: { email: { endsWith: "@tuitionbondhu.test" } } });
    await tx.tenant.deleteMany({ where: { id: { in: tenantIds } } });
  });

  console.log("The demonstration data has been removed.\n");
}
