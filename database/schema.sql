-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "public"."TenantStatus" AS ENUM ('PENDING', 'ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "public"."TenantRole" AS ENUM ('PLATFORM_ADMIN', 'AGENCY_OWNER', 'AGENCY_STAFF');

-- CreateEnum
CREATE TYPE "public"."MembershipStatus" AS ENUM ('INVITED', 'ACTIVE', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "public"."AccountStatus" AS ENUM ('PENDING_VERIFICATION', 'ACTIVE', 'SUSPENDED', 'DELETED');

-- CreateEnum
CREATE TYPE "public"."VerificationStatus" AS ENUM ('NOT_VERIFIED', 'PENDING', 'VERIFIED', 'REJECTED');

-- CreateEnum
CREATE TYPE "public"."CircularStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'PUBLISHED', 'PAUSED', 'FILLED', 'EXPIRED', 'CANCELLED', 'REJECTED');

-- CreateEnum
CREATE TYPE "public"."ApplicationStatus" AS ENUM ('SUBMITTED', 'UNDER_REVIEW', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'GUARDIAN_REVIEW', 'SELECTED', 'REJECTED', 'WITHDRAWN', 'PLACEMENT_CONFIRMED');

-- CreateEnum
CREATE TYPE "public"."MatchStatus" AS ENUM ('SUGGESTED', 'SHORTLISTED', 'CONTACTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "public"."PlacementStatus" AS ENUM ('PENDING_CONFIRMATION', 'CONFIRMED', 'ACTIVE', 'COMPLETED', 'CANCELLED', 'REPLACEMENT_REQUESTED');

-- CreateEnum
CREATE TYPE "public"."FeeType" AS ENUM ('FIXED', 'PERCENTAGE', 'ONE_TIME', 'MANUAL');

-- CreateEnum
CREATE TYPE "public"."PaymentMethod" AS ENUM ('MANUAL_CASH', 'BKASH', 'NAGAD', 'ROCKET', 'BANK_TRANSFER', 'CARD', 'OTHER');

-- CreateEnum
CREATE TYPE "public"."FeeStatus" AS ENUM ('PENDING', 'AGREED', 'PAID', 'WAIVED', 'DISPUTED');

-- CreateEnum
CREATE TYPE "public"."TuitionRequestStatus" AS ENUM ('OPEN', 'MATCHING', 'MATCHED', 'CLOSED', 'WITHDRAWN', 'CANCELLED');

-- CreateEnum
CREATE TYPE "public"."TeachingMode" AS ENUM ('HOME', 'ONLINE', 'HYBRID');

-- CreateEnum
CREATE TYPE "public"."Curriculum" AS ENUM ('BANGLA_MEDIUM', 'ENGLISH_VERSION', 'ENGLISH_MEDIUM', 'MADRASA', 'UNIVERSITY', 'OTHER');

-- CreateEnum
CREATE TYPE "public"."ConsentType" AS ENUM ('TERMS', 'PRIVACY', 'PROFILE_PUBLICATION', 'CONTACT_FROM_TUTOR', 'MARKETING');

-- CreateEnum
CREATE TYPE "public"."RequestStatus" AS ENUM ('PENDING', 'IN_PROGRESS', 'COMPLETED', 'REJECTED');

-- CreateEnum
CREATE TYPE "public"."ModerationStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'RESOLVED', 'DISMISSED');

-- CreateEnum
CREATE TYPE "public"."ModerationSubject" AS ENUM ('CIRCULAR', 'TUTOR', 'GUARDIAN', 'AGENCY', 'USER', 'SYSTEM');

-- CreateEnum
CREATE TYPE "public"."NotificationType" AS ENUM ('APPLICATION_RECEIVED', 'APPLICATION_STATUS_CHANGED', 'SHORTLISTED', 'INTERVIEW_SCHEDULED', 'PLACEMENT_CONFIRMED', 'PLACEMENT_UPDATED', 'CIRCULAR_PUBLISHED', 'CIRCULAR_EXPIRING', 'CIRCULAR_EXPIRED', 'FEE_STATUS_CHANGED', 'MODERATION_ACTION', 'ACCOUNT_SECURITY', 'ANNOUNCEMENT');

-- CreateEnum
CREATE TYPE "public"."NotificationChannel" AS ENUM ('IN_APP', 'EMAIL', 'SMS');

-- CreateEnum
CREATE TYPE "public"."DeliveryStatus" AS ENUM ('PENDING', 'SENT', 'FAILED', 'SKIPPED');

-- CreateEnum
CREATE TYPE "public"."ReviewStatus" AS ENUM ('PENDING', 'PUBLISHED', 'REJECTED');

-- CreateEnum
CREATE TYPE "public"."AssetKind" AS ENUM ('TENANT_LOGO', 'USER_AVATAR', 'TUTOR_PHOTO');

-- CreateEnum
CREATE TYPE "public"."SuspicionSeverity" AS ENUM ('LOW', 'MEDIUM', 'HIGH');

-- CreateTable
CREATE TABLE "public"."Tenant" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "logoUrl" TEXT,
    "primaryColor" TEXT NOT NULL DEFAULT '#0f766e',
    "secondaryColor" TEXT NOT NULL DEFAULT '#f59e0b',
    "portalTitle" TEXT NOT NULL,
    "portalDescription" TEXT,
    "contactEmail" TEXT NOT NULL,
    "contactPhone" TEXT NOT NULL,
    "defaultLocale" TEXT NOT NULL DEFAULT 'bn',
    "timeZone" TEXT NOT NULL DEFAULT 'Asia/Dhaka',
    "currency" TEXT NOT NULL DEFAULT 'BDT',
    "status" "public"."TenantStatus" NOT NULL DEFAULT 'PENDING',
    "feePolicyVersion" INTEGER NOT NULL DEFAULT 1,
    "feePolicy" JSONB NOT NULL DEFAULT '{}',
    "tuitionCategories" JSONB NOT NULL DEFAULT '[]',
    "serviceAreas" JSONB NOT NULL DEFAULT '[]',
    "settings" JSONB NOT NULL DEFAULT '{}',
    "customDomain" TEXT,
    "domainVerifiedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Tenant_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."User" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "passwordHash" TEXT NOT NULL,
    "fullName" TEXT NOT NULL,
    "phone" TEXT,
    "preferredLocale" TEXT NOT NULL DEFAULT 'bn',
    "accountStatus" "public"."AccountStatus" NOT NULL DEFAULT 'PENDING_VERIFICATION',
    "emailVerifiedAt" TIMESTAMP(3),
    "avatarUrl" TEXT,
    "lastLoginAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "User_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TenantMembership" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "public"."TenantRole" NOT NULL,
    "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "status" "public"."MembershipStatus" NOT NULL DEFAULT 'ACTIVE',
    "invitedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantMembership_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Session" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "sessionTokenHash" TEXT NOT NULL,
    "csrfTokenHash" TEXT,
    "userAgent" TEXT,
    "ipAddress" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "lastSeenAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Session_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PasswordResetToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PasswordResetToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."EmailVerificationToken" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tokenHash" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "usedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "EmailVerificationToken_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AgencyInvitation" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "public"."TenantRole" NOT NULL,
    "permissions" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "tokenHash" TEXT NOT NULL,
    "invitedById" TEXT NOT NULL,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AgencyInvitation_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TutorProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "homeTenantId" TEXT,
    "fullName" TEXT NOT NULL,
    "photoUrl" TEXT,
    "institution" TEXT,
    "department" TEXT,
    "degree" TEXT,
    "studyYear" TEXT,
    "graduationStatus" TEXT,
    "qualifications" JSONB NOT NULL DEFAULT '[]',
    "experienceYears" INTEGER NOT NULL DEFAULT 0,
    "preferredSubjects" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "preferredClasses" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "curricula" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "preferredAreas" JSONB NOT NULL DEFAULT '[]',
    "maxTravelKm" INTEGER,
    "teachingModes" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "availability" JSONB NOT NULL DEFAULT '{}',
    "expectedSalary" DECIMAL(12,2),
    "languages" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "introduction" TEXT,
    "references" JSONB NOT NULL DEFAULT '[]',
    "verificationStatus" "public"."VerificationStatus" NOT NULL DEFAULT 'NOT_VERIFIED',
    "verificationNote" TEXT,
    "profileCompletion" INTEGER NOT NULL DEFAULT 0,
    "accountStatus" "public"."AccountStatus" NOT NULL DEFAULT 'ACTIVE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TutorProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."GuardianProfile" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "homeTenantId" TEXT,
    "fullName" TEXT NOT NULL,
    "relationship" TEXT,
    "studentCount" INTEGER NOT NULL DEFAULT 1,
    "preferredAreas" JSONB NOT NULL DEFAULT '[]',
    "contactPreferences" JSONB NOT NULL DEFAULT '{}',
    "consentStatus" TEXT NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GuardianProfile_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TuitionCircular" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "referenceCode" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "curriculum" "public"."Curriculum" NOT NULL,
    "classLevel" TEXT NOT NULL,
    "subjects" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "studentCount" INTEGER NOT NULL DEFAULT 1,
    "tutorPreferences" JSONB NOT NULL DEFAULT '{}',
    "teachingMode" "public"."TeachingMode" NOT NULL,
    "division" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "locality" TEXT,
    "locationDetails" TEXT,
    "daysPerWeek" INTEGER NOT NULL DEFAULT 2,
    "minutesPerSession" INTEGER NOT NULL DEFAULT 60,
    "salaryAmount" DECIMAL(12,2) NOT NULL,
    "agencyFeeDisclosure" TEXT NOT NULL DEFAULT 'NOT_DISCLOSED',
    "agencyFeeAmount" DECIMAL(12,2),
    "agencyFeeNote" TEXT,
    "preferredStartDate" TIMESTAMP(3),
    "deadline" TIMESTAMP(3),
    "specialRequirements" TEXT,
    "guardianConsent" BOOLEAN NOT NULL DEFAULT false,
    "publicationStatus" TEXT NOT NULL DEFAULT 'PRIVATE',
    "status" "public"."CircularStatus" NOT NULL DEFAULT 'DRAFT',
    "guardianProfileId" TEXT,
    "createdById" TEXT NOT NULL,
    "publishedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TuitionCircular_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TuitionApplication" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "circularId" TEXT NOT NULL,
    "tutorProfileId" TEXT NOT NULL,
    "status" "public"."ApplicationStatus" NOT NULL DEFAULT 'SUBMITTED',
    "coverMessage" TEXT,
    "declineReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TuitionApplication_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ApplicationStatusEvent" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "applicationId" TEXT NOT NULL,
    "fromStatus" "public"."ApplicationStatus",
    "toStatus" "public"."ApplicationStatus" NOT NULL,
    "actorUserId" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ApplicationStatusEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TutorMatch" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "circularId" TEXT NOT NULL,
    "tutorProfileId" TEXT NOT NULL,
    "score" DECIMAL(6,3) NOT NULL,
    "matchReasons" JSONB NOT NULL DEFAULT '[]',
    "status" "public"."MatchStatus" NOT NULL DEFAULT 'SUGGESTED',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TutorMatch_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SavedCircular" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "circularId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SavedCircular_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TuitionRequest" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "guardianProfileId" TEXT NOT NULL,
    "referenceCode" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "curriculum" "public"."Curriculum" NOT NULL,
    "classLevel" TEXT NOT NULL,
    "subjects" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "budgetMin" DECIMAL(12,2),
    "budgetMax" DECIMAL(12,2),
    "teachingMode" "public"."TeachingMode" NOT NULL,
    "division" TEXT NOT NULL,
    "district" TEXT NOT NULL,
    "locality" TEXT,
    "details" TEXT,
    "schedule" JSONB NOT NULL DEFAULT '{}',
    "tutorPreferences" JSONB NOT NULL DEFAULT '{}',
    "status" "public"."TuitionRequestStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TuitionRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."Placement" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "circularId" TEXT,
    "tutorProfileId" TEXT NOT NULL,
    "guardianProfileId" TEXT NOT NULL,
    "agreedSalary" DECIMAL(12,2) NOT NULL,
    "startDate" TIMESTAMP(3) NOT NULL,
    "schedule" JSONB NOT NULL DEFAULT '{}',
    "status" "public"."PlacementStatus" NOT NULL DEFAULT 'PENDING_CONFIRMATION',
    "confirmationDetails" JSONB NOT NULL DEFAULT '{}',
    "followUpAt" TIMESTAMP(3),
    "cancelledReason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Placement_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."PlacementNote" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "placementId" TEXT NOT NULL,
    "authorUserId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "visibility" TEXT NOT NULL DEFAULT 'INTERNAL',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "PlacementNote_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AgencyFee" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "placementId" TEXT NOT NULL,
    "feeType" "public"."FeeType" NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'BDT',
    "policyVersion" INTEGER NOT NULL DEFAULT 1,
    "agreedAt" TIMESTAMP(3),
    "status" "public"."FeeStatus" NOT NULL DEFAULT 'PENDING',
    "paymentMethod" "public"."PaymentMethod",
    "paymentReference" TEXT,
    "paymentNote" TEXT,
    "recordedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AgencyFee_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TenantFeeSummary" (
    "tenantId" TEXT NOT NULL,
    "totalBilled" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "totalCollected" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "outstanding" DECIMAL(14,2) NOT NULL DEFAULT 0,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "TenantFeeSummary_pkey" PRIMARY KEY ("tenantId")
);

-- CreateTable
CREATE TABLE "public"."Notification" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tenantId" TEXT,
    "type" "public"."NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "link" TEXT,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Notification_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."NotificationDelivery" (
    "id" TEXT NOT NULL,
    "notificationId" TEXT NOT NULL,
    "channel" "public"."NotificationChannel" NOT NULL,
    "status" "public"."DeliveryStatus" NOT NULL DEFAULT 'PENDING',
    "detail" TEXT,
    "attemptedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "NotificationDelivery_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AuditLog" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "actorUserId" TEXT,
    "action" TEXT NOT NULL,
    "entityType" TEXT NOT NULL,
    "entityId" TEXT,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "ipAddress" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."AbuseReport" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "reporterUserId" TEXT,
    "subject" "public"."ModerationSubject" NOT NULL,
    "reportedEntityId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "description" TEXT,
    "status" "public"."ModerationStatus" NOT NULL DEFAULT 'OPEN',
    "moderatorUserId" TEXT,
    "resolutionNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "AbuseReport_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."SuspiciousActivity" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "userId" TEXT,
    "kind" TEXT NOT NULL,
    "detail" JSONB NOT NULL DEFAULT '{}',
    "severity" "public"."SuspicionSeverity" NOT NULL DEFAULT 'LOW',
    "status" "public"."ModerationStatus" NOT NULL DEFAULT 'OPEN',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "resolvedAt" TIMESTAMP(3),

    CONSTRAINT "SuspiciousActivity_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."ConsentRecord" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "tenantId" TEXT,
    "consentType" "public"."ConsentType" NOT NULL,
    "policyVersion" TEXT NOT NULL DEFAULT '1.0',
    "grantedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "withdrawnAt" TIMESTAMP(3),

    CONSTRAINT "ConsentRecord_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."DataExportRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "public"."RequestStatus" NOT NULL DEFAULT 'PENDING',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3),
    "filePath" TEXT,

    CONSTRAINT "DataExportRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."DataDeletionRequest" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "public"."RequestStatus" NOT NULL DEFAULT 'PENDING',
    "requestedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "note" TEXT,

    CONSTRAINT "DataDeletionRequest_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."UploadedAsset" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT,
    "ownerUserId" TEXT,
    "kind" "public"."AssetKind" NOT NULL,
    "filename" TEXT NOT NULL,
    "storedPath" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UploadedAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "public"."TutorReview" (
    "id" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "tutorProfileId" TEXT NOT NULL,
    "guardianProfileId" TEXT NOT NULL,
    "circularId" TEXT,
    "rating" INTEGER NOT NULL,
    "comment" TEXT,
    "status" "public"."ReviewStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "TutorReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_slug_key" ON "public"."Tenant"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "Tenant_customDomain_key" ON "public"."Tenant"("customDomain");

-- CreateIndex
CREATE INDEX "Tenant_status_idx" ON "public"."Tenant"("status");

-- CreateIndex
CREATE INDEX "Tenant_customDomain_idx" ON "public"."Tenant"("customDomain");

-- CreateIndex
CREATE UNIQUE INDEX "User_email_key" ON "public"."User"("email");

-- CreateIndex
CREATE INDEX "User_accountStatus_idx" ON "public"."User"("accountStatus");

-- CreateIndex
CREATE INDEX "User_fullName_idx" ON "public"."User"("fullName");

-- CreateIndex
CREATE INDEX "TenantMembership_userId_idx" ON "public"."TenantMembership"("userId");

-- CreateIndex
CREATE INDEX "TenantMembership_tenantId_role_idx" ON "public"."TenantMembership"("tenantId", "role");

-- CreateIndex
CREATE UNIQUE INDEX "TenantMembership_tenantId_userId_key" ON "public"."TenantMembership"("tenantId", "userId");

-- CreateIndex
CREATE UNIQUE INDEX "Session_sessionTokenHash_key" ON "public"."Session"("sessionTokenHash");

-- CreateIndex
CREATE INDEX "Session_userId_idx" ON "public"."Session"("userId");

-- CreateIndex
CREATE INDEX "Session_expiresAt_idx" ON "public"."Session"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "PasswordResetToken_tokenHash_key" ON "public"."PasswordResetToken"("tokenHash");

-- CreateIndex
CREATE INDEX "PasswordResetToken_userId_idx" ON "public"."PasswordResetToken"("userId");

-- CreateIndex
CREATE INDEX "PasswordResetToken_expiresAt_idx" ON "public"."PasswordResetToken"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "EmailVerificationToken_tokenHash_key" ON "public"."EmailVerificationToken"("tokenHash");

-- CreateIndex
CREATE INDEX "EmailVerificationToken_userId_idx" ON "public"."EmailVerificationToken"("userId");

-- CreateIndex
CREATE INDEX "EmailVerificationToken_expiresAt_idx" ON "public"."EmailVerificationToken"("expiresAt");

-- CreateIndex
CREATE UNIQUE INDEX "AgencyInvitation_tokenHash_key" ON "public"."AgencyInvitation"("tokenHash");

-- CreateIndex
CREATE INDEX "AgencyInvitation_tenantId_idx" ON "public"."AgencyInvitation"("tenantId");

-- CreateIndex
CREATE INDEX "AgencyInvitation_email_idx" ON "public"."AgencyInvitation"("email");

-- CreateIndex
CREATE UNIQUE INDEX "TutorProfile_userId_key" ON "public"."TutorProfile"("userId");

-- CreateIndex
CREATE INDEX "TutorProfile_verificationStatus_idx" ON "public"."TutorProfile"("verificationStatus");

-- CreateIndex
CREATE INDEX "TutorProfile_homeTenantId_idx" ON "public"."TutorProfile"("homeTenantId");

-- CreateIndex
CREATE UNIQUE INDEX "GuardianProfile_userId_key" ON "public"."GuardianProfile"("userId");

-- CreateIndex
CREATE INDEX "GuardianProfile_homeTenantId_idx" ON "public"."GuardianProfile"("homeTenantId");

-- CreateIndex
CREATE INDEX "TuitionCircular_tenantId_status_idx" ON "public"."TuitionCircular"("tenantId", "status");

-- CreateIndex
CREATE INDEX "TuitionCircular_tenantId_deadline_idx" ON "public"."TuitionCircular"("tenantId", "deadline");

-- CreateIndex
CREATE INDEX "TuitionCircular_division_district_idx" ON "public"."TuitionCircular"("division", "district");

-- CreateIndex
CREATE INDEX "TuitionCircular_curriculum_classLevel_idx" ON "public"."TuitionCircular"("curriculum", "classLevel");

-- CreateIndex
CREATE INDEX "TuitionCircular_salaryAmount_idx" ON "public"."TuitionCircular"("salaryAmount");

-- CreateIndex
CREATE UNIQUE INDEX "TuitionCircular_tenantId_referenceCode_key" ON "public"."TuitionCircular"("tenantId", "referenceCode");

-- CreateIndex
CREATE INDEX "TuitionApplication_tenantId_status_idx" ON "public"."TuitionApplication"("tenantId", "status");

-- CreateIndex
CREATE INDEX "TuitionApplication_tutorProfileId_idx" ON "public"."TuitionApplication"("tutorProfileId");

-- CreateIndex
CREATE UNIQUE INDEX "TuitionApplication_circularId_tutorProfileId_key" ON "public"."TuitionApplication"("circularId", "tutorProfileId");

-- CreateIndex
CREATE INDEX "ApplicationStatusEvent_applicationId_createdAt_idx" ON "public"."ApplicationStatusEvent"("applicationId", "createdAt");

-- CreateIndex
CREATE INDEX "ApplicationStatusEvent_tenantId_idx" ON "public"."ApplicationStatusEvent"("tenantId");

-- CreateIndex
CREATE INDEX "TutorMatch_tenantId_status_idx" ON "public"."TutorMatch"("tenantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "TutorMatch_circularId_tutorProfileId_key" ON "public"."TutorMatch"("circularId", "tutorProfileId");

-- CreateIndex
CREATE INDEX "SavedCircular_tenantId_idx" ON "public"."SavedCircular"("tenantId");

-- CreateIndex
CREATE UNIQUE INDEX "SavedCircular_userId_circularId_key" ON "public"."SavedCircular"("userId", "circularId");

-- CreateIndex
CREATE INDEX "TuitionRequest_tenantId_status_idx" ON "public"."TuitionRequest"("tenantId", "status");

-- CreateIndex
CREATE INDEX "TuitionRequest_division_district_idx" ON "public"."TuitionRequest"("division", "district");

-- CreateIndex
CREATE UNIQUE INDEX "TuitionRequest_tenantId_referenceCode_key" ON "public"."TuitionRequest"("tenantId", "referenceCode");

-- CreateIndex
CREATE INDEX "Placement_tenantId_status_idx" ON "public"."Placement"("tenantId", "status");

-- CreateIndex
CREATE INDEX "Placement_tutorProfileId_idx" ON "public"."Placement"("tutorProfileId");

-- CreateIndex
CREATE INDEX "Placement_guardianProfileId_idx" ON "public"."Placement"("guardianProfileId");

-- CreateIndex
CREATE INDEX "Placement_followUpAt_idx" ON "public"."Placement"("followUpAt");

-- CreateIndex
CREATE INDEX "PlacementNote_placementId_idx" ON "public"."PlacementNote"("placementId");

-- CreateIndex
CREATE INDEX "PlacementNote_tenantId_idx" ON "public"."PlacementNote"("tenantId");

-- CreateIndex
CREATE INDEX "AgencyFee_tenantId_status_idx" ON "public"."AgencyFee"("tenantId", "status");

-- CreateIndex
CREATE INDEX "AgencyFee_placementId_idx" ON "public"."AgencyFee"("placementId");

-- CreateIndex
CREATE INDEX "Notification_userId_readAt_idx" ON "public"."Notification"("userId", "readAt");

-- CreateIndex
CREATE INDEX "Notification_tenantId_idx" ON "public"."Notification"("tenantId");

-- CreateIndex
CREATE INDEX "NotificationDelivery_notificationId_idx" ON "public"."NotificationDelivery"("notificationId");

-- CreateIndex
CREATE INDEX "AuditLog_tenantId_createdAt_idx" ON "public"."AuditLog"("tenantId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_actorUserId_createdAt_idx" ON "public"."AuditLog"("actorUserId", "createdAt");

-- CreateIndex
CREATE INDEX "AuditLog_entityType_entityId_idx" ON "public"."AuditLog"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AbuseReport_status_createdAt_idx" ON "public"."AbuseReport"("status", "createdAt");

-- CreateIndex
CREATE INDEX "AbuseReport_tenantId_idx" ON "public"."AbuseReport"("tenantId");

-- CreateIndex
CREATE INDEX "SuspiciousActivity_status_createdAt_idx" ON "public"."SuspiciousActivity"("status", "createdAt");

-- CreateIndex
CREATE INDEX "SuspiciousActivity_userId_idx" ON "public"."SuspiciousActivity"("userId");

-- CreateIndex
CREATE INDEX "ConsentRecord_userId_idx" ON "public"."ConsentRecord"("userId");

-- CreateIndex
CREATE INDEX "ConsentRecord_tenantId_idx" ON "public"."ConsentRecord"("tenantId");

-- CreateIndex
CREATE INDEX "DataExportRequest_userId_requestedAt_idx" ON "public"."DataExportRequest"("userId", "requestedAt");

-- CreateIndex
CREATE INDEX "DataDeletionRequest_userId_requestedAt_idx" ON "public"."DataDeletionRequest"("userId", "requestedAt");

-- CreateIndex
CREATE INDEX "UploadedAsset_tenantId_idx" ON "public"."UploadedAsset"("tenantId");

-- CreateIndex
CREATE INDEX "UploadedAsset_ownerUserId_idx" ON "public"."UploadedAsset"("ownerUserId");

-- CreateIndex
CREATE INDEX "TutorReview_tenantId_status_idx" ON "public"."TutorReview"("tenantId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "TutorReview_tutorProfileId_guardianProfileId_circularId_key" ON "public"."TutorReview"("tutorProfileId", "guardianProfileId", "circularId");

-- AddForeignKey
ALTER TABLE "public"."TenantMembership" ADD CONSTRAINT "TenantMembership_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TenantMembership" ADD CONSTRAINT "TenantMembership_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Session" ADD CONSTRAINT "Session_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PasswordResetToken" ADD CONSTRAINT "PasswordResetToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."EmailVerificationToken" ADD CONSTRAINT "EmailVerificationToken_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AgencyInvitation" ADD CONSTRAINT "AgencyInvitation_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AgencyInvitation" ADD CONSTRAINT "AgencyInvitation_invitedById_fkey" FOREIGN KEY ("invitedById") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TutorProfile" ADD CONSTRAINT "TutorProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."GuardianProfile" ADD CONSTRAINT "GuardianProfile_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TuitionCircular" ADD CONSTRAINT "TuitionCircular_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TuitionCircular" ADD CONSTRAINT "TuitionCircular_guardianProfileId_fkey" FOREIGN KEY ("guardianProfileId") REFERENCES "public"."GuardianProfile"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TuitionCircular" ADD CONSTRAINT "TuitionCircular_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TuitionApplication" ADD CONSTRAINT "TuitionApplication_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TuitionApplication" ADD CONSTRAINT "TuitionApplication_circularId_fkey" FOREIGN KEY ("circularId") REFERENCES "public"."TuitionCircular"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TuitionApplication" ADD CONSTRAINT "TuitionApplication_tutorProfileId_fkey" FOREIGN KEY ("tutorProfileId") REFERENCES "public"."TutorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ApplicationStatusEvent" ADD CONSTRAINT "ApplicationStatusEvent_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ApplicationStatusEvent" ADD CONSTRAINT "ApplicationStatusEvent_applicationId_fkey" FOREIGN KEY ("applicationId") REFERENCES "public"."TuitionApplication"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TutorMatch" ADD CONSTRAINT "TutorMatch_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TutorMatch" ADD CONSTRAINT "TutorMatch_circularId_fkey" FOREIGN KEY ("circularId") REFERENCES "public"."TuitionCircular"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TutorMatch" ADD CONSTRAINT "TutorMatch_tutorProfileId_fkey" FOREIGN KEY ("tutorProfileId") REFERENCES "public"."TutorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SavedCircular" ADD CONSTRAINT "SavedCircular_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SavedCircular" ADD CONSTRAINT "SavedCircular_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SavedCircular" ADD CONSTRAINT "SavedCircular_circularId_fkey" FOREIGN KEY ("circularId") REFERENCES "public"."TuitionCircular"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TuitionRequest" ADD CONSTRAINT "TuitionRequest_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TuitionRequest" ADD CONSTRAINT "TuitionRequest_guardianProfileId_fkey" FOREIGN KEY ("guardianProfileId") REFERENCES "public"."GuardianProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Placement" ADD CONSTRAINT "Placement_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Placement" ADD CONSTRAINT "Placement_circularId_fkey" FOREIGN KEY ("circularId") REFERENCES "public"."TuitionCircular"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Placement" ADD CONSTRAINT "Placement_tutorProfileId_fkey" FOREIGN KEY ("tutorProfileId") REFERENCES "public"."TutorProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Placement" ADD CONSTRAINT "Placement_guardianProfileId_fkey" FOREIGN KEY ("guardianProfileId") REFERENCES "public"."GuardianProfile"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PlacementNote" ADD CONSTRAINT "PlacementNote_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PlacementNote" ADD CONSTRAINT "PlacementNote_placementId_fkey" FOREIGN KEY ("placementId") REFERENCES "public"."Placement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."PlacementNote" ADD CONSTRAINT "PlacementNote_authorUserId_fkey" FOREIGN KEY ("authorUserId") REFERENCES "public"."User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AgencyFee" ADD CONSTRAINT "AgencyFee_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AgencyFee" ADD CONSTRAINT "AgencyFee_placementId_fkey" FOREIGN KEY ("placementId") REFERENCES "public"."Placement"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AgencyFee" ADD CONSTRAINT "AgencyFee_recordedById_fkey" FOREIGN KEY ("recordedById") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TenantFeeSummary" ADD CONSTRAINT "TenantFeeSummary_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Notification" ADD CONSTRAINT "Notification_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."Notification" ADD CONSTRAINT "Notification_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."NotificationDelivery" ADD CONSTRAINT "NotificationDelivery_notificationId_fkey" FOREIGN KEY ("notificationId") REFERENCES "public"."Notification"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AuditLog" ADD CONSTRAINT "AuditLog_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AuditLog" ADD CONSTRAINT "AuditLog_actorUserId_fkey" FOREIGN KEY ("actorUserId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AbuseReport" ADD CONSTRAINT "AbuseReport_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AbuseReport" ADD CONSTRAINT "AbuseReport_reporterUserId_fkey" FOREIGN KEY ("reporterUserId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."AbuseReport" ADD CONSTRAINT "AbuseReport_moderatorUserId_fkey" FOREIGN KEY ("moderatorUserId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SuspiciousActivity" ADD CONSTRAINT "SuspiciousActivity_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."SuspiciousActivity" ADD CONSTRAINT "SuspiciousActivity_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ConsentRecord" ADD CONSTRAINT "ConsentRecord_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."ConsentRecord" ADD CONSTRAINT "ConsentRecord_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DataExportRequest" ADD CONSTRAINT "DataExportRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."DataDeletionRequest" ADD CONSTRAINT "DataDeletionRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "public"."User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."UploadedAsset" ADD CONSTRAINT "UploadedAsset_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TutorReview" ADD CONSTRAINT "TutorReview_tenantId_fkey" FOREIGN KEY ("tenantId") REFERENCES "public"."Tenant"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TutorReview" ADD CONSTRAINT "TutorReview_tutorProfileId_fkey" FOREIGN KEY ("tutorProfileId") REFERENCES "public"."TutorProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "public"."TutorReview" ADD CONSTRAINT "TutorReview_guardianProfileId_fkey" FOREIGN KEY ("guardianProfileId") REFERENCES "public"."GuardianProfile"("id") ON DELETE CASCADE ON UPDATE CASCADE;

