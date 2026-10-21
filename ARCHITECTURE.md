# Architecture

## The shape of the product

A modular monolith. One API process, one web application, one PostgreSQL
database.

```text
┌──────────────────────────────────────────────────────────────────┐
│  Browser                                                          │
│  Public portal (no account)  ·  Tutor  ·  Guardian  ·  Agency     │
│  Platform administration                                         │
└───────────────────────────┬──────────────────────────────────────┘
                            │  fetch, cookies, X-CSRF-Token
                            │  X-Tenant-Slug (a slug, never an id)
                            ▼
┌──────────────────────────────────────────────────────────────────┐
│  Express API (apps/api)                                          │
│                                                                   │
│  helmet · CORS · cookies · rate limit · structured logging        │
│                                                                   │
│  compose( attachAuth → csrfProtection → resolveTenant →           │
│           loadTenantMembership )                                 │
│                            │                                      │
│  ┌─────────────────────────┴──────────────────────────┐           │
│  │ modules/                                          │           │
│  │ auth · tenants · tutors · guardians · circulars    │           │
│  │ applications · matching · placements · fees        │           │
│  │ directory · notifications · moderation             │           │
│  │ analytics · platform · public · references         │           │
│  └─────────────────────────┬──────────────────────────┘           │
│                            │                                      │
│  services/ notifications · mailer                                 │
└───────────────────────────┬──────────────────────────────────────┘
                            ▼
                    PostgreSQL 16 (Prisma)
```

## Why a modular monolith

The domain is strongly transactional: a placement writes a placement row, a
fee row, an application status change and a circular status change at the same
time, and those must not drift apart. A single database with foreign keys is
the simplest way to keep them consistent. Splitting the system into services
would add a network hop, a message broker and a distributed transaction
problem to every one of those writes, without making the product better for
the buyer.

The modules are still separated by folder, by service function and by
permission, so a part of the system can be extracted later if it has to be.

## The request lifecycle

1. **Helmet and CORS** apply the security headers and reject a browser origin
   that is not in `CORS_ORIGINS`.
2. **The body parser** accepts at most 1 MB of JSON.
3. **The logger** records the request with the sensitive values redacted.
4. **The general rate limiter** applies a per-address budget.
5. **attachAuth** reads the session cookie, hashes the token, loads the
   session row and the user, and rejects a revoked, expired or suspended
   session.
6. **csrfProtection** compares the `X-CSRF-Token` header with the hash stored
   on the session. A request that authenticates with a bearer token instead of
   a cookie is exempt.
7. **resolveTenant** turns the tenant slug into a tenant row.
8. **loadTenantMembership** loads the caller's membership in that tenant,
   computes the effective permissions and marks a platform administrator.
9. **The route** validates the input with Zod, calls the service and shapes
   the response.
10. **The error handler** turns anything unexpected into a safe 500.

Steps 5 to 8 are composed with `compose()` rather than chained with
`app.use()`, because Express 4 does not await an asynchronous middleware. The
composition guarantees that the session exists before the CSRF check runs.

## Tenancy

A tenant is an agency. It owns circulars, applications, placements, fees,
staff, requests, notifications and audit records.

The client never names a tenant id. It sends a **slug** (`shonno-tuition`) in
the `X-Tenant-Slug` header, or the public portal path carries it
(`/agency/shonno-tuition/circulars`). The server resolves the slug to a tenant
id and every query is filtered by that id.

Three independent checks keep an agency inside its own boundary:

| Check | Where | What it prevents |
| --- | --- | --- |
| Resolution | `middleware/tenant.ts` | A request for a tenant that does not exist resolves to nothing, so the tenant scoped routes refuse it. |
| Membership | `requireTenantAccess` | A signed-in person who is not a member of the resolved tenant is refused with a 403. |
| Querying | Every service | A row that belongs to another tenant is not found, and the response is a 404. |

The 404 (rather than a 403) matters: a 403 would confirm that the record
exists, which is itself a small leak.

A platform administrator is resolved independently of the tenant, so the
platform routes work without a tenant header, and every privileged action is
written to the audit log.

## Permissions

`modules/auth/permissions.ts` holds an explicit catalogue. A role has a default
set, and a membership may add more.

| Role | Default permissions |
| --- | --- |
| Agency owner | Every agency permission, including the owner-only ones: `staff.manage`, `branding.manage`, `settings.manage` and `fee.record_payment` |
| Agency staff | A small set: read and create the circulars, review the applications, read the directories, the reports and the notifications |
| Platform administrator | The platform permissions only, and no agency permission at all |

An owner may grant a staff member extra permissions on the membership row, for
example `placement.create` or `circular.export`. The demonstration data shows
this: the seeded staff member of `shonno-tuition` holds
`circular.export`, `placement.create`, `placement.update` and `fee.update`,
while the role default stays small. The owner-only permissions are stripped
from any grant to a staff membership, so a grant can never escalate somebody.

Recording a payment always stays with the owner: `fee.record_payment` is an
owner-only permission, so a staff member may prepare a fee but cannot mark it
as paid.

The interface uses the same list to hide a section, and every route checks it
again on the server.

## The circular lifecycle

```text
DRAFT ──► PENDING_REVIEW ──► PUBLISHED ──► PAUSED ──► PUBLISHED
  │             │                 │  │  └────► FILLED
  │             └──► REJECTED     │  └───────► EXPIRED
  └───────────────────────────────┴──────────► CANCELLED
```

The map lives in `modules/circulars/service.ts` and is enforced on the server.
A closed circular cannot be revived.

Publication additionally requires the guardian's consent when the agency has
turned that requirement on, and a deadline that has not passed.

## The application pipeline

```text
SUBMITTED ──► UNDER_REVIEW ──► SHORTLISTED ──► INTERVIEW_SCHEDULED
                    │                │                  │
                    │                └──► GUARDIAN_REVIEW ──► SELECTED
                    │                                          │
                    └──────────────► REJECTED ◄───────────────┘
                                     WITHDRAWN ──► (SUBMITTED)
                                                   SELECTED ──► PLACEMENT_CONFIRMED
```

The map lives in `modules/applications/routes.ts`. Every transition writes an
`ApplicationStatusEvent` with the actor, the previous status, the new status,
a note and the time. A client cannot set `PLACEMENT_CONFIRMED` directly: a
placement must be recorded, and the application follows.

A database constraint (`@@unique([circularId, tutorProfileId])`) prevents a
duplicate application for the same circular.

## The matching engine

`modules/matching/service.ts` scores a tutor against a circular with fixed
weights:

| Factor | Weight |
| --- | --- |
| Subject overlap | 30 |
| Class level | 12 |
| Curriculum | 8 |
| Location | 15 |
| Teaching mode | 10 |
| Availability | 10 |
| Salary fit | 10 |
| Experience | 5 |

The result is deterministic: the same tutor and the same circular always
produce the same score. Every factor contributes a reason with the points it
earned, in English and in Bangla, and the reason is stored with the match.

There is no model, no API call and no paid dependency. The engine runs on
ordinary SQL and arithmetic.

A tutor who has not listed a preferred area is not penalised as hard as a
tutor who listed a different one: an unknown is not the same as a mismatch.

A gender preference on a circular is recorded and disclosed, but it is not a
scoring factor and it never excludes a tutor automatically.

## Money

- `Decimal(12,2)` in the database, never a float.
- Every calculation goes through `lib/money.ts`, which uses `Prisma.Decimal`.
- The API returns money as a string with two decimal places, so the value
  survives the JSON round trip exactly.
- The interface formats it with `Intl.NumberFormat` and the taka sign.

Each agency defines its own fee rules (fixed, percentage, one-time or agreed
manually). The policy carries a version, and the version that was shown to the
parties is stored on the fee row together with the agreement time.

## Notifications

`services/notifications.ts` creates an in-app notification and records the
delivery attempt for each channel. A channel that has no provider configured is
recorded as `SKIPPED`, not as sent. The service is pluggable: a new channel
implements one function and is registered.

The titles and messages are written in the recipient's language.

## The front end

- React 19 with the React Router 7 data router.
- TanStack Query for the server state, with a single query client.
- React Hook Form and Zod for the forms; the server validates again.
- i18next and react-i18next, with a dictionary per language that is typed
  against the other, so a missing translation is a build error.
- A hand-rolled set of accessible primitives in `components/ui`. No component
  framework dependency, and every control is keyboard operable.
- The brand colour is a CSS custom property, so a tenant can restyle the
  public portal at runtime without a rebuild.

## White labelling

A tenant owns its name, logo, colours, portal title, description, contact
details, service areas, tuition categories, default language, fee rules and
workflow settings. The public portal reads them at request time. There is one
codebase; there is no per-tenant fork and no per-tenant build.

Custom domains are supported as a mapping on the tenant row. The
`CUSTOM_DOMAINS_ENABLED` switch keeps the feature off until the deployment has
a domain and a certificate in place, so the product never claims a capability
it cannot deliver.
