# API

The TuitionBondhu API is a versioned REST API under `/api/v1`.

- **Base URL (development):** `http://localhost:4000/api/v1`
- **Base URL (production):** the same origin that serves the web application
- **Content type:** `application/json`
- **Authentication:** a session cookie, `tb_session`, plus the `X-CSRF-Token`
  header on every state changing request

## Conventions

### Envelopes

Success:

```json
{ "data": { "...": "..." } }
```

A list with pagination adds the page information:

```json
{
  "data": [],
  "meta": { "page": 1, "pageSize": 20, "total": 57, "totalPages": 3, "hasNext": true, "hasPrev": false }
}
```

Failure:

```json
{
  "error": {
    "code": "VALIDATION_ERROR",
    "message": "The request did not pass validation.",
    "details": { "issues": [{ "path": "email", "message": "Enter a valid email address." }] }
  }
}
```

### Error codes

| Code | Status | Meaning |
| --- | --- | --- |
| `BAD_REQUEST` | 400 | The request was understood but is not allowed in this state |
| `UNAUTHENTICATED` | 401 | No session, or the session is expired or revoked |
| `FORBIDDEN` | 403 | Signed in, but not allowed to do this |
| `NOT_FOUND` | 404 | The record does not exist, or it belongs to another tenant |
| `CONFLICT` | 409 | The record already exists, or the state change is not allowed |
| `VALIDATION_ERROR` | 422 | The input did not pass the Zod schema |
| `RATE_LIMITED` | 429 | Too many requests |
| `INTERNAL_ERROR` | 500 | Something went wrong on our side |

### Authentication and CSRF

Sign in with `POST /auth/login`. The response sets two cookies:

| Cookie | HttpOnly | Purpose |
| --- | --- | --- |
| `tb_session` | Yes | The session token |
| `tb_csrf` | No | The CSRF token, so the browser can read it and send it back |

Send the CSRF token in the `X-CSRF-Token` header on every `POST`, `PATCH`,
`PUT` and `DELETE`. The server compares it with the hash stored on the
session. A request with a missing or wrong token is refused with `403`.

A request that authenticates with `Authorization: Bearer <token>` is exempt
from the CSRF check, because a browser cannot send that header on its own.

### The tenant

Tenant scoped routes read the tenant from the `X-Tenant-Slug` header, for
example `shonno-tuition`. The server resolves the slug to a tenant id; a
tenant id sent by a client is never read. The public routes take the slug in
the path instead.

## Authentication

| Method | Path | Permission |
| --- | --- | --- |
| `POST` | `/auth/register` | public |
| `POST` | `/auth/login` | public |
| `POST` | `/auth/logout` | signed in |
| `POST` | `/auth/logout-all` | signed in |
| `POST` | `/auth/forgot-password` | public |
| `POST` | `/auth/reset-password` | public, single use token |
| `POST` | `/auth/verify-email` | public, single use token |
| `POST` | `/auth/resend-verification` | public |
| `GET` | `/auth/me` | signed in |
| `PATCH` | `/auth/me` | signed in |

`POST /auth/register`

```json
{
  "accountType": "TUTOR",
  "email": "tutor@example.com",
  "password": "StrongPass123",
  "fullName": "নুসরাত জাহান",
  "phone": "01712345678",
  "preferredLocale": "bn",
  "tutor": { "institution": "University of Dhaka", "department": "Physics" }
}
```

`accountType` is `TUTOR`, `GUARDIAN` or `AGENCY_OWNER`. An agency owner also
sends an `agency` object with a `name` and a `slug`; the slug becomes the
portal address. The response sets the session cookies, so the new account is
signed in straight away.

Phone numbers are validated against the Bangladesh mobile format
(`01712345678`, `+8801712345678`) and stored in the local form.

## Public portal

No account is needed. These routes only ever return published, approved
fields.

| Method | Path | Notes |
| --- | --- | --- |
| `GET` | `/public/agencies` | The active agencies, for the landing page |
| `GET` | `/public/tenants/:slug` | The branding and the contact details of one agency |
| `GET` | `/public/tenants/:slug/circulars` | The published circulars, with filters |
| `GET` | `/public/circulars/:id` | One published circular |
| `GET` | `/public/tenants/:slug/tutors` | The tutor directory, when the agency enables it |
| `GET` | `/public/tutors/:id` | One public tutor profile and the published reviews |

Filters for the circular list: `q`, `curriculum`, `classLevel`, `division`,
`district`, `teachingMode`, `subject`, `minSalary`, `maxSalary`, `sort`
(`recent`, `salary_asc`, `salary_desc`, `deadline`), `page`, `pageSize`.

A public circular never contains a guardian's name, phone number, address or
profile id, and never contains the private location instructions.

## Tutors

| Method | Path | Permission |
| --- | --- | --- |
| `GET` | `/tutor/profile` | signed in |
| `PATCH` | `/tutor/profile` | signed in |
| `POST` | `/tutor/verification-request` | signed in |
| `GET` | `/tutor/applications` | signed in |
| `POST` | `/tutor/circulars/:id/apply` | signed in |
| `POST` | `/tutor/circulars/:id/withdraw` | signed in |
| `GET` | `/tutor/saved` | signed in |
| `POST` | `/tutor/circulars/:id/save` | signed in |
| `DELETE` | `/tutor/circulars/:id/save` | signed in |
| `POST` | `/tutor/export-request` | signed in |
| `POST` | `/tutor/deletion-request` | signed in |

A tutor may hold one application per circular. A second application is
refused with `409`. A withdrawn or rejected application can be submitted
again, which reopens the same record and keeps the history.

## Guardians

| Method | Path | Permission |
| --- | --- | --- |
| `GET` | `/guardian/profile` | signed in |
| `PATCH` | `/guardian/profile` | signed in |
| `GET` | `/guardian/requests` | signed in |
| `POST` | `/guardian/requests` | signed in |
| `PATCH` | `/guardian/requests/:id` | signed in, own request |
| `GET` | `/guardian/requests/:id/recommendations` | signed in, own request |
| `POST` | `/guardian/tutors/:id/review` | signed in |

The recommendations use the same weighted engine as the agency. Every point has
a written reason.

## Agency

| Method | Path | Permission |
| --- | --- | --- |
| `GET` | `/agency/circulars` | `circular.read` |
| `POST` | `/agency/circulars` | `circular.create` |
| `GET` | `/agency/circulars/:id` | `circular.read` |
| `PATCH` | `/agency/circulars/:id` | `circular.edit` |
| `DELETE` | `/agency/circulars/:id` | `circular.delete` |
| `POST` | `/agency/circulars/:id/publish` | `circular.publish` |
| `POST` | `/agency/circulars/:id/status` | `circular.publish` |
| `GET` | `/agency/circulars/export.csv` | `circular.export` |
| `GET` | `/agency/applications` | `application.read` |
| `GET` | `/agency/applications/:id` | `application.read` |
| `PATCH` | `/agency/applications/:id/status` | `application.status` |
| `GET` | `/agency/applications/export.csv` | `circular.export` |
| `GET` | `/agency/matches/:circularId` | `match.run` |
| `GET` | `/agency/placements` | `placement.read` |
| `POST` | `/agency/placements` | `placement.create` |
| `GET` | `/agency/placements/:id` | `placement.read` |
| `PATCH` | `/agency/placements/:id/status` | `placement.update` |
| `POST` | `/agency/placements/:id/notes` | `placement.read` |
| `GET` | `/agency/placements/fees/all` | `fee.read` |
| `PATCH` | `/agency/placements/fees/:feeId` | `fee.update` |
| `GET` | `/agency/tutors` | `tutor.read` |
| `PATCH` | `/agency/tutors/:id/verification` | `tutor.verify` |
| `PATCH` | `/agency/tutors/:id/suspend` | `tutor.suspend` |
| `GET` | `/agency/guardians` | `guardian.read` |
| `GET` | `/agency/requests` | `request.read` |
| `GET` | `/agency/settings` | `reports.view` |
| `PATCH` | `/agency/settings` | owner only |
| `GET` | `/agency/staff` | owner only |
| `POST` | `/agency/staff` | owner only |
| `PATCH` | `/agency/staff/:id` | owner only |
| `DELETE` | `/agency/staff/:id` | owner only |
| `GET` | `/agency/moderation` | `audit.view` |
| `PATCH` | `/agency/moderation/:id` | `audit.view` |
| `GET` | `/agency/audit` | `audit.view` |
| `GET` | `/agency/analytics` | `reports.view` |
| `POST` | `/accept-invite` | public, single use token |

`POST /agency/circulars` returns the created circular and, when a similar
circular already exists, a `potentialDuplicates` list for the agency to check
before publishing.

`POST /agency/placements` creates the placement, calculates the media fee from
the agency's own policy, records the policy version and the agreement, moves
the application to `PLACEMENT_CONFIRMED` and marks the circular as filled — all
in one transaction.

`PATCH /agency/placements/fees/:feeId` refuses to set the status to `PAID`
without a payment method and a payment reference of at least three characters,
and refuses the whole request with `403` when the caller does not hold
`fee.record_payment`, which only the owner has by default.

## Platform administration

| Method | Path | Permission |
| --- | --- | --- |
| `GET` | `/platform/tenants` | `platform.tenants.read` |
| `POST` | `/platform/tenants` | `platform.tenants.write` |
| `PATCH` | `/platform/tenants/:id` | `platform.tenants.write` |
| `PATCH` | `/platform/tenants/:id/status` | `platform.tenants.write` |
| `GET` | `/platform/users` | `platform.users.suspend` |
| `PATCH` | `/platform/users/:id/status` | `platform.users.suspend` |
| `GET` | `/platform/reports` | `platform.moderation.read` |
| `PATCH` | `/platform/reports/:id` | `platform.moderation.resolve` |
| `GET` | `/platform/audit` | `platform.audit.read` |
| `GET` | `/platform/health` | `platform.health.read` |

Suspending an agency deletes the sessions of its staff. Every platform action
is written to the audit log with the actor.

## Notifications, reports and reference data

| Method | Path | Permission |
| --- | --- | --- |
| `GET` | `/notifications` | signed in |
| `PATCH` | `/notifications/:id/read` | signed in, own notification |
| `POST` | `/notifications/read-all` | signed in |
| `POST` | `/reports` | signed in |
| `GET` | `/reference/locations` | public |
| `GET` | `/reference/vocabulary` | public |

`GET /reference/locations` returns all eight divisions, all sixty four
districts with their upazilas, and locality hints for the larger cities.

`POST /reports` accepts `subject` (`CIRCULAR`, `TUTOR`, `GUARDIAN`, `AGENCY`,
`USER`), `reportedEntityId`, `reason`, `description` and an optional
`tenantId`.

## Health

`GET /api/v1/health` needs no account and no database read permission.

```json
{ "data": { "status": "healthy", "database": "ok", "service": "tuitionbondhu-api", "version": "1.0.0" } }
```

## A worked example

```bash
# 1. Sign in as the agency owner and keep the cookies.
curl -c cookies.txt -X POST http://localhost:4000/api/v1/auth/login \
  -H 'content-type: application/json' \
  -d '{"email":"owner@shonno.tuitionbondhu.test","password":"DemoPass123!"}'

# 2. Read the CSRF token from the cookie jar.
CSRF=$(grep tb_csrf cookies.txt | awk '{print $7}')

# 3. Create a circular.
curl -b cookies.txt -X POST http://localhost:4000/api/v1/agency/circulars \
  -H 'content-type: application/json' \
  -H "x-csrf-token: $CSRF" \
  -H 'x-tenant-slug: shonno-tuition' \
  -d '{
    "title": "উচ্চতর গণিত (এসএসসি)",
    "curriculum": "BANGLA_MEDIUM",
    "classLevel": "SSC",
    "subjects": ["Mathematics"],
    "teachingMode": "HOME",
    "division": "Dhaka",
    "district": "Dhaka",
    "daysPerWeek": 2,
    "minutesPerSession": 60,
    "salaryAmount": 9000,
    "guardianConsent": true
  }'
```

## Status transition maps

These are enforced on the server. A change that is not in the map is refused
with `409`.

**Circular**

```text
DRAFT           → PENDING_REVIEW, PUBLISHED, CANCELLED
PENDING_REVIEW  → PUBLISHED, REJECTED, DRAFT, CANCELLED
PUBLISHED       → PAUSED, FILLED, EXPIRED, CANCELLED
PAUSED          → PUBLISHED, EXPIRED, CANCELLED
FILLED          → EXPIRED, CANCELLED
REJECTED        → DRAFT, CANCELLED
EXPIRED         → (final)
CANCELLED       → (final)
```

**Application**

```text
SUBMITTED          → UNDER_REVIEW, SHORTLISTED, REJECTED, WITHDRAWN
UNDER_REVIEW       → SHORTLISTED, REJECTED, WITHDRAWN
SHORTLISTED        → INTERVIEW_SCHEDULED, GUARDIAN_REVIEW, SELECTED, REJECTED, WITHDRAWN
INTERVIEW_SCHEDULED→ GUARDIAN_REVIEW, SELECTED, REJECTED, WITHDRAWN
GUARDIAN_REVIEW    → SELECTED, REJECTED, WITHDRAWN
SELECTED           → PLACEMENT_CONFIRMED, REJECTED
WITHDRAWN          → SUBMITTED
REJECTED           → (final)
PLACEMENT_CONFIRMED→ (final)
```

`PLACEMENT_CONFIRMED` cannot be set directly: a placement must be recorded,
and the application follows.

**Placement**

```text
PENDING_CONFIRMATION → CONFIRMED, CANCELLED
CONFIRMED            → ACTIVE, CANCELLED, REPLACEMENT_REQUESTED
ACTIVE               → COMPLETED, CANCELLED, REPLACEMENT_REQUESTED
REPLACEMENT_REQUESTED→ CONFIRMED, CANCELLED
COMPLETED            → (final)
CANCELLED            → (final)
```
