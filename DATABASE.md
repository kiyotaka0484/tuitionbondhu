# Database

The data model of TuitionBondhu. The schema is the source of truth:
[`prisma/schema.prisma`](./prisma/schema.prisma). The migrations in
[`prisma/migrations`](./prisma/migrations) are the history of that schema and
are applied with `npx prisma migrate deploy`.

## The rules the schema follows

1. **Every tenant owned row carries `tenantId`** and is indexed on it. A query
   that forgets the tenant filter is a bug, and the tests look for it.
2. **Money is `Decimal(12,2)`.** A float is never used for an amount. The
   aggregate columns use `Decimal(14,2)` so a large agency cannot overflow.
3. **Timestamps are stored in UTC** and rendered in `Asia/Dhaka`.
4. **Unique constraints are tenant aware** where the scope matters, for example
   `@@unique([tenantId, referenceCode])` on a circular.
5. **Rows that must be kept for an operational or audit reason are never
   cascade deleted.** A user, a tutor profile or a guardian profile is
   restricted or set to null, not removed, so the history stays readable.
6. **JSON is only used where the shape is genuinely open**: fee rules, the
   agency settings, the tutor's availability, the match reasons. Anything with
   a fixed shape is a real column or a relation.

## The model map

```text
Tenant ─┬─ TenantMembership ─── User ─┬─ TutorProfile
        │                            ├─ GuardianProfile
        │                            ├─ Session
        │                            ├─ Notification ── NotificationDelivery
        │                            ├─ ConsentRecord
        │                            ├─ DataExportRequest
        │                            └─ DataDeletionRequest
        ├─ TuitionCircular ─┬─ TuitionApplication ── ApplicationStatusEvent
        │                     ├─ TutorMatch
        │                     ├─ SavedCircular
        │                     └─ Placement ─┬─ AgencyFee
        │                                    └─ PlacementNote
        ├─ TuitionRequest
        ├─ TutorReview
        ├─ AgencyInvitation
        ├─ UploadedAsset
        ├─ TenantFeeSummary
        ├─ AuditLog
        ├─ AbuseReport
        ├─ SuspiciousActivity
        └─ Notification
```

## Tenant

The agency. One row per customer.

| Column | Type | Notes |
| --- | --- | --- |
| `id` | `cuid` | Primary key |
| `slug` | `String` | **Unique.** The public portal address, `/agency/{slug}` |
| `name` | `String` | The legal or trading name |
| `logoUrl` | `String?` | Path or URL of the uploaded logo |
| `primaryColor` | `String` | Hex, for example `#0f766e`. Applied as a CSS custom property |
| `secondaryColor` | `String` | Hex, for example `#f59e0b` |
| `portalTitle` | `String` | The title of the public portal |
| `portalDescription` | `String?` | The portal introduction |
| `contactEmail`, `contactPhone` | `String` | Public contact details |
| `defaultLocale` | `String` | `en` or `bn` |
| `timeZone` | `String` | Default `Asia/Dhaka` |
| `currency` | `String` | Default `BDT` |
| `status` | `TenantStatus` | `PENDING`, `ACTIVE`, `SUSPENDED` |
| `feePolicyVersion` | `Int` | Incremented whenever the policy changes |
| `feePolicy` | `Json` | The rules and the disclosure text |
| `tuitionCategories` | `Json` | The configurable tuition types, in English and Bangla |
| `serviceAreas` | `Json` | The divisions and districts the agency serves |
| `settings` | `Json` | The workflow switches |
| `customDomain` | `String?` | **Unique.** Optional |
| `domainVerifiedAt` | `DateTime?` | Set when the domain has been confirmed |

A suspended tenant keeps all of its records; the sessions of its staff are
deleted and the public portal stops answering.

## User and membership

| Model | Purpose |
| --- | --- |
| `User` | The identity: email, password hash, name, phone, preferred language, account status, verification time |
| `TenantMembership` | The link between a user and an agency: role, extra permissions, status. **Unique on `(tenantId, userId)`** |
| `Session` | One row per signed-in browser: the token hash, the CSRF token hash, the expiry, the revocation time |
| `PasswordResetToken` | A single use, hashed, one hour reset token |
| `EmailVerificationToken` | A single use, hashed, 24 hour verification token |
| `AgencyInvitation` | An invitation for a new staff member: the role, the permissions, the hashed token, the expiry |

A user may belong to several agencies. A platform administrator has a
`PLATFORM_ADMIN` membership and no agency permission.

## Profiles

| Model | Purpose |
| --- | --- |
| `TutorProfile` | The tutor's public and professional details: institution, department, degree, subjects, classes, curricula, areas, modes, availability, expected salary, languages, introduction, qualifications, verification state, completion score |
| `GuardianProfile` | The guardian's details: relationship to the student, number of students, preferred areas, contact preferences, consent state |

Both carry `homeTenantId`, the agency the person belongs to, and both are
unique on `userId`.

The tutor's `verificationStatus` is one of `NOT_VERIFIED`, `PENDING`,
`VERIFIED`, `REJECTED`. Filling in a profile never changes it.

`profileCompletion` is a weighted checklist between 0 and 100. It is a hint for
the tutor, and it grants nothing.

## Tuition circular

| Column | Type | Notes |
| --- | --- | --- |
| `referenceCode` | `String` | **Unique with `tenantId`.** For example `CIR-7K3M9Q` |
| `title` | `String` | The public title |
| `curriculum` | `Curriculum` | `BANGLA_MEDIUM`, `ENGLISH_VERSION`, `ENGLISH_MEDIUM`, `MADRASA`, `UNIVERSITY`, `OTHER` |
| `classLevel` | `String` | Free text, so an agency can use its own wording |
| `subjects` | `String[]` | A PostgreSQL array |
| `studentCount` | `Int` | |
| `teachingMode` | `TeachingMode` | `HOME`, `ONLINE`, `HYBRID` |
| `division`, `district`, `locality` | `String` | Checked against the reference data |
| `locationDetails` | `String?` | The private instructions; never published |
| `daysPerWeek`, `minutesPerSession` | `Int` | The schedule |
| `salaryAmount` | `Decimal(12,2)` | The monthly salary in BDT |
| `agencyFeeDisclosure` | `String` | `NOT_DISCLOSED`, `FIXED`, `PERCENTAGE`, `NEGOTIATED` |
| `agencyFeeAmount` | `Decimal(12,2)?` | |
| `agencyFeeNote` | `String?` | The text shown to the parties |
| `preferredStartDate`, `deadline` | `DateTime?` | |
| `specialRequirements` | `String?` | |
| `guardianConsent` | `Boolean` | The guardian agreed to the publication |
| `publicationStatus` | `String` | `PRIVATE` or `PUBLIC` |
| `status` | `CircularStatus` | The workflow state |
| `guardianProfileId` | `String?` | Set to null, never cascade deleted, when the guardian is removed |
| `createdById` | `String` | Restricted: the history keeps its author |
| `tutorPreferences` | `Json` | The gender preference, the minimum qualification and experience |
| `publishedAt` | `DateTime?` | |

## Applications, matches and saved circulars

| Model | Purpose |
| --- | --- |
| `TuitionApplication` | A tutor applying for a circular. **Unique on `(circularId, tutorProfileId)`** — the database level guard against a duplicate application |
| `ApplicationStatusEvent` | The status history: the previous status, the new status, the actor, the note, the time |
| `TutorMatch` | The score of one tutor for one circular, with the written reasons. **Unique on `(circularId, tutorProfileId)`** |
| `SavedCircular` | A bookmark. **Unique on `(userId, circularId)`** |

## Guardian requests

`TuitionRequest` is what a guardian asks for: the curriculum, the class, the
subjects, the budget, the teaching mode, the area, the schedule and the
tutor preferences. It has a `referenceCode` that is unique with the tenant, and
a status of `OPEN`, `MATCHING`, `MATCHED`, `CLOSED`, `WITHDRAWN` or
`CANCELLED`.

## Placements and fees

| Model | Purpose |
| --- | --- |
| `Placement` | A confirmed arrangement: the tutor, the guardian, the circular, the agreed salary, the start date, the schedule, the status, the confirmation details and the follow-up date |
| `PlacementNote` | An internal note with its own visibility flag |
| `AgencyFee` | The media fee of a placement: the type, the amount, the currency, the policy version, the agreement time, the status, the payment method, the payment reference and the note |
| `TenantFeeSummary` | The agency's aggregate: billed, collected, outstanding. It is maintained in the same transaction as the fee write |

The fee status moves `PENDING` → `AGREED` → `PAID`, with `WAIVED` and
`DISPUTED` as the other outcomes. `PAID` requires a payment method and a
payment reference.

## Safety and privacy

| Model | Purpose |
| --- | --- |
| `AuditLog` | Every sensitive action: the tenant, the actor, the action, the entity, the metadata, the address and the time. The metadata is redacted before it is written |
| `AbuseReport` | A report about a circular, a tutor, a guardian, an agency, a user or the system, with the reason, the status, the moderator and the resolution note |
| `SuspiciousActivity` | A deterministic flag raised by the system, such as repeated failed sign-ins |
| `ConsentRecord` | A grant and a withdrawal for terms, privacy, profile publication, tutor contact and marketing, with the policy version |
| `DataExportRequest` | A person's request for a copy of their data, with the expiry of the download |
| `DataDeletionRequest` | A person's request to be deleted, with the review and the completion time |
| `UploadedAsset` | The record of an uploaded file: the kind, the file name, the stored path, the media type and the size |
| `TutorReview` | A guardian's review of a tutor: the rating, the comment and the publication status |

## Enumerations

| Enumeration | Values |
| --- | --- |
| `TenantStatus` | `PENDING`, `ACTIVE`, `SUSPENDED` |
| `TenantRole` | `PLATFORM_ADMIN`, `AGENCY_OWNER`, `AGENCY_STAFF` |
| `MembershipStatus` | `INVITED`, `ACTIVE`, `SUSPENDED` |
| `AccountStatus` | `PENDING_VERIFICATION`, `ACTIVE`, `SUSPENDED`, `DELETED` |
| `VerificationStatus` | `NOT_VERIFIED`, `PENDING`, `VERIFIED`, `REJECTED` |
| `CircularStatus` | `DRAFT`, `PENDING_REVIEW`, `PUBLISHED`, `PAUSED`, `FILLED`, `EXPIRED`, `CANCELLED`, `REJECTED` |
| `ApplicationStatus` | `SUBMITTED`, `UNDER_REVIEW`, `SHORTLISTED`, `INTERVIEW_SCHEDULED`, `GUARDIAN_REVIEW`, `SELECTED`, `REJECTED`, `WITHDRAWN`, `PLACEMENT_CONFIRMED` |
| `MatchStatus` | `SUGGESTED`, `SHORTLISTED`, `CONTACTED`, `REJECTED` |
| `PlacementStatus` | `PENDING_CONFIRMATION`, `CONFIRMED`, `ACTIVE`, `COMPLETED`, `CANCELLED`, `REPLACEMENT_REQUESTED` |
| `FeeType` | `FIXED`, `PERCENTAGE`, `ONE_TIME`, `MANUAL` |
| `FeeStatus` | `PENDING`, `AGREED`, `PAID`, `WAIVED`, `DISPUTED` |
| `PaymentMethod` | `MANUAL_CASH`, `BKASH`, `NAGAD`, `ROCKET`, `BANK_TRANSFER`, `CARD`, `OTHER` |
| `Curriculum` | `BANGLA_MEDIUM`, `ENGLISH_VERSION`, `ENGLISH_MEDIUM`, `MADRASA`, `UNIVERSITY`, `OTHER` |
| `TeachingMode` | `HOME`, `ONLINE`, `HYBRID` |
| `ConsentType` | `TERMS`, `PRIVACY`, `PROFILE_PUBLICATION`, `CONTACT_FROM_TUTOR`, `MARKETING` |
| `RequestStatus` | `PENDING`, `IN_PROGRESS`, `COMPLETED`, `REJECTED` |
| `ModerationStatus` | `OPEN`, `IN_REVIEW`, `RESOLVED`, `DISMISSED` |
| `NotificationType` | Fourteen kinds, from `APPLICATION_RECEIVED` to `ANNOUNCEMENT` |
| `NotificationChannel` | `IN_APP`, `EMAIL`, `SMS` |
| `DeliveryStatus` | `PENDING`, `SENT`, `FAILED`, `SKIPPED` |
| `AssetKind` | `TENANT_LOGO`, `USER_AVATAR`, `TUTOR_PHOTO` |

## Indexes

Every tenant owned table is indexed on `tenantId`. On top of that:

- `TuitionCircular`: `(tenantId, status)`, `(tenantId, deadline)`, `(division, district)`, `(curriculum, classLevel)`, `salaryAmount`
- `TuitionApplication`: `(tenantId, status)`, `tutorProfileId`
- `ApplicationStatusEvent`: `(applicationId, createdAt)`, `(tenantId)`
- `Placement`: `(tenantId, status)`, `tutorProfileId`, `guardianProfileId`, `followUpAt`
- `AgencyFee`: `(tenantId, status)`, `placementId`
- `TenantMembership`: `(userId)`, `(tenantId, role)`
- `Session`: `(userId)`, `expiresAt`
- `AuditLog`: `(tenantId, createdAt)`, `(actorUserId, createdAt)`, `(entityType, entityId)`
- `Notification`: `(userId, readAt)`, `(tenantId)`

## Working with the database

```bash
npm run db:start        # start the bundled PostgreSQL
npm run db:status       # is it running?
npm run db:migrate      # apply the committed migrations
npm run db:seed         # load the demonstration dataset
npm run db:reset        # drop, re-create and migrate (destroys the data)
npx prisma studio       # a visual browser, if you want one
```

To change the schema:

```bash
npx prisma migrate dev --name describe_your_change
npx prisma generate
```

Never edit a migration that has been applied. Add a new one.

The test suite uses a separate `tuitionbondhu_test` database and truncates the
tables between tests, so it never touches your development data.
