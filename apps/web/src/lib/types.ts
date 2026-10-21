export type Locale = "en" | "bn";

export type Role = "PLATFORM_ADMIN" | "AGENCY_OWNER" | "AGENCY_STAFF";

export type User = {
  id: string;
  email: string;
  fullName: string;
  phone: string | null;
  preferredLocale: Locale;
  accountStatus: string;
  emailVerifiedAt: string | null;
  createdAt: string;
};

export type Membership = {
  id: string;
  role: Role;
  status: string;
  permissions: string[];
  tenant: {
    id: string;
    slug: string;
    name: string;
    logoUrl: string | null;
    primaryColor: string;
    status: string;
  };
};

export type TutorProfile = {
  id: string;
  userId: string;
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
  accountStatus: string;
  expectedSalary?: string | null;
  availability?: Record<string, string[]>;
  preferredAreas?: Array<{ division: string; district: string; locality?: string }>;
  qualifications?: Array<{ title: string; institution?: string; year?: string }>;
};

export type GuardianProfile = {
  id: string;
  userId: string;
  fullName: string;
  relationship: string | null;
  studentCount: number;
  preferredAreas: Array<{ division: string; district: string; locality?: string }>;
  contactPreferences: { allowTutorContact?: boolean; preferredChannel?: string; bestTime?: string };
  consentStatus: string;
};

export type Circular = {
  id: string;
  tenantId?: string;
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
  locationDetails?: string | null;
  daysPerWeek: number;
  minutesPerSession: number;
  salaryAmount: string;
  agencyFeeDisclosure: string;
  agencyFeeAmount: string | null;
  agencyFeeNote: string | null;
  preferredStartDate: string | null;
  deadline: string | null;
  specialRequirements: string | null;
  status: string;
  publishedAt: string | null;
  createdAt: string;
  agency?: { name: string; slug: string; logoUrl: string | null; primaryColor: string; portalTitle: string };
  _count?: { applications: number; placements: number; matches?: number };
};

export type Application = {
  id: string;
  tenantId: string;
  circularId: string;
  tutorProfileId: string;
  status: string;
  coverMessage: string | null;
  createdAt: string;
  updatedAt: string;
  circular: Circular & { guardianProfileId?: string | null; guardianProfile?: { id: string; fullName: string } | null };
  tutorProfile: {
    id: string;
    fullName: string;
    photoUrl: string | null;
    verificationStatus: string;
    institution: string | null;
    teachingModes: string[];
  };
  events?: Array<{ id: string; fromStatus: string | null; toStatus: string; note: string | null; createdAt: string }>;
};

export type Placement = {
  id: string;
  tenantId: string;
  circularId: string | null;
  tutorProfileId: string;
  guardianProfileId: string;
  agreedSalary: string;
  startDate: string;
  schedule: Record<string, unknown>;
  status: string;
  confirmationDetails: Record<string, unknown>;
  followUpAt: string | null;
  createdAt: string;
  circular?: { id: string; title: string; referenceCode: string } | null;
  tutorProfile: { id: string; fullName: string; userId: string };
  guardianProfile: { id: string; fullName: string; userId: string };
  fees?: Fee[];
  notes?: PlacementNote[];
};

export type PlacementNote = {
  id: string;
  body: string;
  visibility: string;
  createdAt: string;
  author?: { fullName: string };
};

export type Fee = {
  id: string;
  placementId: string;
  feeType: string;
  amount: string;
  currency: string;
  policyVersion: number;
  agreedAt: string | null;
  status: string;
  paymentMethod: string | null;
  paymentReference: string | null;
  paymentNote: string | null;
  createdAt: string;
  placement?: {
    id: string;
    agreedSalary: string;
    tutorProfile: { fullName: string };
    guardianProfile: { fullName: string };
    circular: { title: string; referenceCode: string } | null;
  };
};

export type TuitionRequest = {
  id: string;
  tenantId: string;
  referenceCode: string;
  title: string;
  curriculum: string;
  classLevel: string;
  subjects: string[];
  budgetMin: string | null;
  budgetMax: string | null;
  teachingMode: string;
  division: string;
  district: string;
  locality: string | null;
  details: string | null;
  status: string;
  createdAt: string;
};

export type TenantBranding = {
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
  defaultLocale: Locale;
  timeZone: string;
  currency: string;
  status: string;
  feePolicy: { version?: number; rules?: unknown[]; disclaimer?: string };
  feePolicyVersion: number;
  tuitionCategories: Array<{ en: string; bn: string }>;
  serviceAreas: Array<{ division: string; district: string }>;
  settings: Record<string, unknown>;
  customDomain?: string | null;
  domainVerifiedAt?: string | null;
};

export type AppNotification = {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  readAt: string | null;
  createdAt: string;
};

export type AbuseReport = {
  id: string;
  subject: string;
  reportedEntityId: string;
  reason: string;
  description: string | null;
  status: string;
  resolutionNote: string | null;
  createdAt: string;
  reporter?: { fullName: string; email?: string } | null;
  moderator?: { fullName: string } | null;
  tenant?: { id: string; name: string; slug: string } | null;
};

export type AuditLog = {
  id: string;
  action: string;
  entityType: string;
  entityId: string | null;
  metadata: Record<string, unknown>;
  createdAt: string;
  actor?: { fullName: string } | null;
  tenant?: { id: string; name: string } | null;
};

export type PublicTutor = {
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
};

export type PageMeta = {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
};

export type LocationData = {
  divisions: Array<{
    en: string;
    bn: string;
    districts: Array<{ en: string; bn: string; upazilas: string[]; localities: string[] }>;
  }>;
  localities: Record<string, string[]>;
  serviceAreas: unknown;
};

export type Vocabulary = {
  curricula: Array<{ value: string; en: string; bn: string }>;
  teachingModes: Array<{ value: string; en: string; bn: string }>;
  commonSubjects: Array<{ en: string; bn: string }>;
  commonClassLevels: Array<{ en: string; bn: string }>;
};
