# Implementation Plan

This is the plan the TuitionBondhu build followed, and the record of how each
phase was verified. The status of every item is in [`TASKS.md`](./TASKS.md).

## Goal

A white-label tuition media agency management platform for Bangladesh that an
agency can run as its own product: branded portal, tuition circulars, tutor
applications, matching, placements, media fees, staff, reporting and platform
administration. Multi-tenant from the first migration, bilingual from the first
screen, and portable: a buyer needs Node.js and a PostgreSQL connection, not a
paid service.

## Decisions taken before the first line of code

| Decision | Choice | Why |
| --- | --- | --- |
| Shape | Modular monolith, two processes | The domain is transactional and shared; splitting it early would add deployment cost without adding clarity. |
| Data | PostgreSQL 16 through Prisma 6 | Real relational constraints, decimals for money, JSONB where the shape is genuinely open. |
| Money | `Decimal(12,2)`, never a float | A placement fee that is off by 0.01 BDT is a support ticket. |
| Time | UTC in the database, `Asia/Dhaka` on screen | The agency works in one time zone even when the buyer does not. |
| Auth | Server-side sessions, Argon2id, CSRF double-submit | No token in `localStorage`, revocable sessions, and protection against cross-site writes. |
| Tenancy | A tenant **slug** in the request, a tenant **id** in every query | The client never names a tenant id, so it cannot ask for someone else's rows. |
| Matching | Weighted deterministic rules | Explainable, offline, free, and testable. No opaque score. |
| Payments | Manual recording with evidence | No gateway is connected, so nothing may claim a payment happened. |
| Interface | React + Tailwind, hand-rolled accessible primitives | A small, readable component set instead of a large dependency. |
| Languages | English and Bangla, dictionaries typed against each other | A missing translation is a compile error, not a blank label. |
| Local database | A PostgreSQL server that ships with the repository | A buyer can run the whole product without installing a database. |

## Phase 1 — Foundation

1. Repository skeleton, npm workspaces, TypeScript in strict mode.
2. Prisma schema with the full domain model, indexes, tenant-aware unique
   constraints and the first committed migration.
3. The local PostgreSQL helper (`scripts/local-postgres.mjs`).
4. Validated environment (`config/env.ts`) that refuses to start in production
   with the example secrets.
5. Session auth, argon2id hashing, CSRF, rate limiting, the permission
   catalogue and the tenant resolution middleware.

**Verified by:** the migration applies to a real PostgreSQL; 113 API tests.

## Phase 2 — Core tuition workflows

1. Tutor profile with a weighted completion score and a verification state that
   is never granted by filling in a form.
2. Guardian profile, tuition requests and consent.
3. Circular lifecycle with a transition map, duplicate detection and a public
   projection that hides guardian data.
4. Applications with a database-level guard against duplicates, an enforced
   transition map and a status history that records the actor.
5. The matching engine with documented weights and a written reason per point.
6. Placements and the agency fee module, including the versioned fee policy
   and the payment evidence rule.

**Verified by:** the API integration suite and the scripted smoke test.

## Phase 3 — Agency SaaS

1. Branding and portal settings, staff invitations, per-staff permissions.
2. The agency dashboard, computed from the database.
3. The public portal: home, circular list with filters, circular detail, tutor
   directory, agency information, contact.
4. In-app notifications with a pluggable delivery interface.
5. CSV exports.

**Verified by:** the end-to-end suite.

## Phase 4 — Safety and polish

1. Moderation: reports, a queue, resolution notes, a platform view.
2. Privacy: consent records, data export requests, data deletion requests.
3. The audit log for every sensitive action, with redaction.
4. Responsive layout from 360 px, the Bangla font, the language switcher.
5. Complete translations with compile-time parity between the dictionaries.
6. Accessible form fields, focus handling, dialog semantics.

**Verified by:** the web unit tests, the end-to-end suite and a manual pass.

## Phase 5 — Verification

1. Type checking and production builds of both workspaces.
2. The complete test run: API, web and end-to-end.
3. Dependency review.
4. Documentation that matches the code, including the known limitations.
5. The commercial submission checklist.

**Verified by:** the recorded results in [`TASKS.md`](./TASKS.md).

## Risks carried forward

| Risk | Handling |
| --- | --- |
| The tenant slug in the request could be forged | The server resolves the slug to a tenant id; every query is filtered by that id. A forged slug that does not exist simply resolves to nothing. |
| A client could try to change a status, a fee or a verification directly | Every such field is decided by the server from the caller's authority. The client only ever names the *target* status, and the transition map decides whether it is allowed. |
| Payment claims | A fee can only be paid with a method and a reference, the record states the method, and the interface states that no gateway is connected. |
| Bangla text and mobile layout | Bangla digits in the Bangla interface, Latin digits in the English interface, a bundled Bangla webfont, and a 360 px layout with a horizontal overflow test. |
