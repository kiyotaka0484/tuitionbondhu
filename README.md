# TuitionBondhu

**White-label tuition media agency management software for Bangladesh.**

TuitionBondhu lets a tuition media agency run its own branded portal: publish
tuition circulars, review tutor applications, confirm placements, track media
fees, and see what is actually happening in the business. Each agency gets its
own name, colours, logo and portal address, and no agency can see another
agency's data.

- Repository: `tuitionbondhu/`
- Stack: React + TypeScript + Vite (web), Node + TypeScript + Express (API),
  PostgreSQL + Prisma (database)
- Interface: complete English and Bangla, mobile-first, 360 px and up
- Currency: BDT, rendered with `৳` · Time zone: `Asia/Dhaka` · Country: Bangladesh

---

## Table of contents

- [What it does](#what-it-does)
- [Screenshots](#screenshots)
- [Technology stack](#technology-stack)
- [Quick start](#quick-start)
- [Demo accounts](#demo-accounts)
- [Commands](#commands)
- [Project layout](#project-layout)
- [Architecture in one page](#architecture-in-one-page)
- [Security highlights](#security-highlights)
- [Deployment](#deployment)
- [Documentation](#documentation)
- [Licence and third-party components](#licence-and-third-party-components)

---

## What it does

### For the agency (the paying customer)

| Area | What works |
| --- | --- |
| Branding | Agency name, logo, primary and secondary colour, portal title and description, contact details, service areas, tuition categories, default language |
| Tuition circulars | Create, edit, publish, pause, cancel, review, expire. Search, filter, sort, paginate, CSV export, duplicate detection |
| Applications | Full pipeline with an enforced transition map, an immutable status history, internal notes, reviewer identity and timestamps |
| Matching | Transparent, weighted, deterministic scoring with a written reason for every point |
| Placements | Create from a shortlisted application, confirm, activate, complete, cancel, request a replacement, follow-up dates, internal notes |
| Media fees | Per-agency fee rules (fixed, percentage, one-time, manual), a versioned disclosure, a written agreement time, and a manual payment record with evidence |
| People | Tutor directory with verification, guardian directory, staff invitations and per-staff permissions |
| Dashboard | Live numbers computed from the database: circulars, applications, conversion rate, placements, outstanding fees, low-response circulars, follow-ups, activity, trends |
| Exports | CSV for circulars and applications |
| Audit | Every sensitive action is recorded with the actor and the time |

### For tutors

Register, complete a profile, browse published circulars, apply, track the
status of every application, save circulars, request verification, and export or
delete their data.

### For guardians and students

The guardian is the default account holder for a minor. A guardian can post a
tuition request, review recommended tutors, follow the placement, control who
may contact them, and manage consent. Guardian contact details are never
published.

### For the platform operator

Manage agencies, suspend or reactivate them, review abuse reports, suspend
accounts, inspect system health, and read the platform audit log. Every
privileged action is audited.

---

## Screenshots

The interface is described in detail in `docs/` and can be seen by running the
application locally (see [Quick start](#quick-start)).

| Screen | Route |
| --- | --- |
| Public agency portal | `/agency/{tenantSlug}` |
| Circular list with filters | `/agency/{tenantSlug}/circulars` |
| Circular detail and apply | `/agency/{tenantSlug}/circulars/{id}` |
| Tutor directory | `/agency/{tenantSlug}/tutors` |
| Sign in / register | `/login`, `/register` |
| Tutor dashboard | `/workspace/tutor` |
| Guardian dashboard | `/workspace/guardian` |
| Agency dashboard | `/workspace/agency` |
| Agency branding | `/workspace/agency/branding` |
| Platform administration | `/workspace/platform` |

> Add your own screenshots to `docs/screenshots/` and reference them here
> before you publish the product. The repository does not contain third-party
> product shots.

---

## Technology stack

| Layer | Choice |
| --- | --- |
| Web | React 19, TypeScript (strict), Vite 7, Tailwind CSS 4, React Router 7, TanStack Query 5, React Hook Form + Zod, Recharts, Lucide icons, i18next / react-i18next |
| API | Node 22, TypeScript (strict), Express 4, Zod, Argon2id (`@node-rs/argon2`), Prisma 6, Pino |
| Database | PostgreSQL 16 with Prisma migrations, decimal money columns, UTC timestamps |
| Tests | Vitest, Supertest, React Testing Library, Playwright |
| Deployment | Docker, Docker Compose, Nginx or any reverse proxy for TLS |

Everything is open source and free to run locally. No paid API, subscription,
credit card or API key is needed for the core product.

---

## Quick start

### Requirements

- Node.js 20.11 or newer (22 recommended)
- npm 10 or newer
- No Docker and no PostgreSQL installation are required for local development:
  the repository ships a PostgreSQL server that starts on demand.

### Install and run

```bash
cd tuitionbondhu

npm install
npm run db:generate    # generate the Prisma client before migrations or seed
npm run db:start        # starts the bundled PostgreSQL on port 55432
npm run db:status       # verify PostgreSQL is ready; db:start may detach on Node 24
npm run db:migrate      # applies prisma/migrations
npm run db:seed         # loads the demonstration dataset (optional)

npm run dev:api         # API on http://localhost:4000
npm run dev:web         # web on http://localhost:5173
```

Open <http://localhost:5173>. The public portal of the first demonstration
agency is at <http://localhost:5173/agency/shonno-tuition>.

`npm run setup` performs the install-time steps (install, Prisma client
generation, database, migrate, seed) in one command. If `db:start` returns
after starting PostgreSQL on Node 24, run `npm run db:status` and continue with
the migration step.

> **npm 11 and later** ask before they run a package's install scripts. If the
> database helper cannot start, approve the scripts once with
> `npm install-scripts approve embedded-postgres @embedded-postgres/windows-x64`
> (or the package for your platform) and run `npm install` again.

A full step-by-step guide for Windows and Linux is in
[`HowToSetup.md`](./HowToSetup.md).

---

## Demo accounts

The seed script loads three demonstration agencies, tutors, guardians,
circulars in every status, applications at several stages, placements, fee
records, notifications and a moderation example. Every account uses the
password **`DemoPass123!`**.

| Role | Email | Agency |
| --- | --- | --- |
| Platform administrator | `admin@tuitionbondhu.test` | TuitionBondhu Platform |
| Agency owner | `owner@shonno.tuitionbondhu.test` | স্বপ্ন টিউশন মিডিয়া (`shonno-tuition`) |
| Agency owner | `owner@universal.tuitionbondhu.test` | Universal Tutor House (`universal-tutor`) |
| Agency owner | `owner@nobin.tuitionbondhu.test` | নবীন টিউশন সলিউশন (`nobin-tuition`) |
| Agency staff | `staff@shonno.tuitionbondhu.test` | স্বপ্ন টিউশন মিডিয়া |
| Agency staff | `staff@universal.tuitionbondhu.test` | Universal Tutor House |
| Tutor | `tutor.nusrat@tuitionbondhu.test` | — |
| Tutor | `tutor.tanvir@tuitionbondhu.test` | — |
| Tutor | `tutor.farzana@tuitionbondhu.test` | — |
| Tutor | `tutor.sabbir@tuitionbondhu.test` | — |
| Tutor | `tutor.meghna@tuitionbondhu.test` | — |
| Tutor | `tutor.rubein@tuitionbondhu.test` | — |
| Tutor | `tutor.tanizia@tuitionbondhu.test` | — |
| Tutor | `tutor.ariful@tuitionbondhu.test` | — |
| Guardian | `guardian.salman@tuitionbondhu.test` | — |
| Guardian | `guardian.rahima@tuitionbondhu.test` | — |
| Guardian | `guardian.shahriar@tuitionbondhu.test` | — |
| Guardian | `guardian.nazma@tuitionbondhu.test` | — |
| Guardian | `guardian.abul@tuitionbondhu.test` | — |
| Guardian | `guardian.fatema@tuitionbondhu.test` | — |

> **These are demonstration accounts.** Every name, phone number, address and
> email address in the dataset is fictional and points at a non-routable
> `.test` domain. The seed refuses to run unless `ALLOW_DEMO_SEED=true`, and
> the production configuration refuses to start with that flag set. Never
> deploy a seeded account as a real account, and never reuse the demonstration
> password.

---

## Commands

Run from `tuitionbondhu/`.

| Command | What it does |
| --- | --- |
| `npm run setup` | Install, start the database, migrate, seed |
| `npm run dev:api` | API with hot reload on port 4000 |
| `npm run dev:web` | Web with hot reload on port 5173 |
| `npm run build` | Production build of the API and the web application |
| `npm start` | Run the built API (serves the built web application in production) |
| `npm run typecheck` | Strict TypeScript check of both workspaces |
| `npm run lint` | Same as typecheck (the compiler is the linter) |
| `npm test` | API and web unit/integration tests |
| `npm run test:api` | API tests only (113 tests against a real PostgreSQL) |
| `npm run test:web` | Web tests only (30 tests) |
| `npm run test:e2e` | Playwright end-to-end tests (23 tests, desktop and mobile) |
| `npm run test:e2e:install` | Download the Playwright browser |
| `npm run db:start` / `db:stop` / `db:status` | Manage the local PostgreSQL |
| `npm run db:migrate` | Apply the committed migrations |
| `npm run db:seed` | Load the demonstration dataset (repeatable) |
| `npm run db:reset` | Drop, re-create and migrate the database |
| `npm run audit:deps` | Dependency vulnerability report |
| `node scripts/smoke.mjs` | A scripted end-to-end check against a running API (35 checks) |
| `node scripts/audit-security.mjs` | Security, authorisation and tenant isolation probe (58 checks) |
| `node scripts/audit-production-browser.mjs` | Checks the **production** build in a browser under the content security policy (92 checks) |
| `node scripts/audit-frontend.mjs` | Responsive layout, validation, empty states and accessibility probe (38 checks) |
| `node scripts/audit-persistence.mjs` | Persistence, seed integrity and rate limiting probe (43 checks) |
| `node scripts/audit-workflows.mjs` | Export, invitation, moderation, audit and platform workflows probe (30 checks) |
| `node scripts/audit-static.mjs` | Configuration, migration, seed, documentation and dependency inspection (44 checks) |
| `node scripts/audit-container.mjs` | Docker and Compose asset validation (42 checks) |
| `node scripts/simulate-docker-build.mjs` | Runs the Dockerfile build stage from a clean context, without a container runtime |
| `node scripts/simulate-docker-runtime.mjs` | Runs the Dockerfile runtime stage: the same file list, the Compose environment, and the deployment checks (37 checks) |
| `node scripts/audit-browser-login.mjs` | Signs in with a real browser against a running production instance |
| `node scripts/load-test.mjs` | A bounded load test against a local instance |
| `node scripts/clean-audit-data.mjs` | Removes the records the audit and load runs created, so the demonstration dataset stays as documented |
| `node scripts/run-production-check.mjs` | Starts the built API in production mode on port 4100, so a production deployment can be checked locally |

The audit probes need the application to be running (`npm run dev:api` and
`npm run dev:web`) and, for the browser probes, the Playwright browser
(`npm run test:e2e:install`).

The API test suite and the end-to-end suite start the local PostgreSQL
themselves when it is not running, and they use a separate `tuitionbondhu_test`
database, so they never touch your development data.

---

## Verification

These are the results of the checks that were actually executed on this
build, not a target.

| Check | Command | Result |
| --- | --- | --- |
| Type check | `npm run typecheck` | No errors in either workspace |
| Production build | `npm run build` | The API and the web application both build |
| API tests | `npm run test:api` | **113 passed** (8 files, against a real PostgreSQL) |
| Web tests | `npm run test:web` | **28 passed** (3 files) |
| End-to-end tests | `npm run test:e2e` | **22 passed**, 1 skipped (a mobile-only case in the desktop project) |
| Scripted smoke test | `node scripts/smoke.mjs` | **35 checks passed** against a running API |
| Migration on an empty database | `npx prisma migrate deploy` | 29 tables, 101 indexes, 54 foreign keys, 46 unique indexes |
| Seed | `npm run db:seed` | Repeatable: the same counts on every run, and `--purge` removes it again |
| Dependency audit | `npm audit` | **0 vulnerabilities** in the whole tree |
| Secret scan | pattern scan over the tracked files | Nothing found |

163 automated tests in total, plus the scripted smoke test. The full record,
including the defects the tests found and the dependency versions that were
raised to clear the published advisories, is in [`TASKS.md`](./TASKS.md).

### A note on the npm `overrides`

The root `package.json` pins two transitive packages of the Prisma command
line interface forward, because the CLI pins them exactly and the fixed
versions are a major release apart:

```json
"overrides": {
  "deepmerge-ts": "^8.0.2",
  "effect": "^3.22.3"
}
```

They are the build-time CLI, not the `@prisma/client` runtime the application
uses. `prisma validate`, `prisma generate` and `prisma migrate deploy` were
all re-run after the override and work.

---

## Project layout

```text
tuitionbondhu/
├── apps/
│   ├── api/                 Express API (TypeScript)
│   │   ├── src/
│   │   │   ├── config/      validated environment
│   │   │   ├── lib/         prisma, crypto, money, pagination, csv, router
│   │   │   ├── middleware/  auth, tenant, csrf, rate limit, validation, errors
│   │   │   ├── modules/     auth, tenants, tutors, guardians, circulars,
│   │   │   │               applications, matching, placements, fees, directory,
│   │   │   │               notifications, moderation, analytics, platform,
│   │   │   │               public, references, locations
│   │   │   ├── services/    notifications, mailer
│   │   │   ├── validation/  shared Zod schemas
│   │   │   ├── app.ts       application wiring
│   │   │   └── server.ts    process entry point
│   │   └── tests/           unit and integration tests
│   └── web/                 React application (TypeScript)
│       ├── src/
│       │   ├── components/   ui primitives and layout
│       │   ├── features/     auth, public, tutor, guardian, agency, platform, account
│       │   ├── hooks/        useAuth, useLocale
│       │   ├── i18n/         en and bn dictionaries
│       │   └── lib/          api client, formatters, types
│       └── public/fonts/     self-hosted Noto Sans Bengali and Plus Jakarta Sans
├── prisma/
│   ├── schema.prisma        the data model
│   ├── migrations/          committed SQL migrations
│   └── seed.ts              deterministic demonstration dataset
├── scripts/
│   ├── local-postgres.mjs   the bundled PostgreSQL helper
│   └── smoke.mjs            a scripted end-to-end check against a running API
├── tests/e2e/               Playwright configuration and specifications
├── docs/                    additional documentation
├── Dockerfile
├── docker-compose.yml
├── .env.example
├── AGENTS.md                guidance for AI coding agents
├── CLAUDE.md                the same guidance for Claude
├── ARCHITECTURE.md
├── DATABASE.md
├── API.md
├── DEPLOYMENT.md
├── PRIVACY.md
├── SECURITY.md
├── HowToSetup.md
├── KNOWN_LIMITATIONS.md
├── VIBE96_SUBMISSION_CHECKLIST.md
├── IMPLEMENTATION_PLAN.md
└── TASKS.md
```

---

## Architecture in one page

A modular monolith. One API process and one web application, one PostgreSQL
database.

```
Browser ──► Vite / static assets ──► React (public portal + workspaces)
                    │
                    ▼
             Express API  ──► PostgreSQL
                    │            (Prisma)
                    └──► optional SMTP provider (email only)
```

- **Tenant resolution** happens on the server. The client sends a tenant
  *slug*; the server resolves it to a tenant id and every query is filtered by
  that id. A tenant id sent by a client is never trusted.
- **Authorisation** is an explicit permission list checked on the server. The
  interface hides what a person cannot use, but the server is the boundary.
- **The matching engine** is deterministic and offline: weighted rules with a
  written reason for every point. There is no opaque AI score and no paid
  dependency.
- **Money** is `Decimal(12,2)` end to end and is rendered with `৳`.

More detail is in [`ARCHITECTURE.md`](./ARCHITECTURE.md).

---

## Security highlights

- Argon2id password hashing (OWASP baseline parameters).
- Server-side sessions: only a hash of the session token is stored, the token
  lives in an `HttpOnly`, `SameSite=Lax` cookie, and the session is rotated on
  sign-in and revoked on sign-out.
- CSRF protection with a double-submit token that is read from a request
  header only, so a cross-site form post cannot pass the check.
- Tenant isolation on every read, write, export and report; the isolation is
  covered by automated tests with two independent agencies.
- The API never returns a password hash, a raw token, a guardian's phone
  number or a guardian's address on a public circular.
- Login, registration and password reset are rate limited per address and per
  email address.
- A fee is never marked as paid without a payment method and a payment
  reference; no payment gateway is connected, and the interface says so.
- Production start-up refuses to run with the example secrets, with an
  insecure cookie flag, with the log mail provider or with the demo seed
  enabled.

More detail is in [`SECURITY.md`](./SECURITY.md) and [`PRIVACY.md`](./PRIVACY.md).

---

## Deployment

The repository contains a `Dockerfile` and a `docker-compose.yml` with
PostgreSQL as a separate service, a named volume for the database and a named
volume for uploaded files.

```bash
cp .env.example .env
# set SESSION_SECRET, TOKEN_PEPPER, POSTGRES_PASSWORD and the mail settings
docker compose up -d --build
docker compose exec app npx prisma migrate deploy --schema prisma/schema.prisma
```

Full instructions, including backup, restore, upgrades, TLS and custom domains,
are in [`DEPLOYMENT.md`](./DEPLOYMENT.md).

---

## Documentation

| File | Contents |
| --- | --- |
| [`HowToSetup.md`](./HowToSetup.md) | Step-by-step install for Windows/PowerShell and Linux/macOS |
| [`ARCHITECTURE.md`](./ARCHITECTURE.md) | Modules, request lifecycle, tenant model, matching engine |
| [`DATABASE.md`](./DATABASE.md) | Every model, the relations, the indexes, the money and time rules |
| [`API.md`](./API.md) | Every endpoint, the envelopes, the error codes, the permissions |
| [`DEPLOYMENT.md`](./DEPLOYMENT.md) | Docker, TLS, custom domains, backup and restore, upgrades |
| [`SECURITY.md`](./SECURITY.md) | The security model, the configuration, how to report a problem |
| [`PRIVACY.md`](./PRIVACY.md) | What is collected, what is public, retention, data rights |
| [`AGENTS.md`](./AGENTS.md) | Conventions, security rules and test expectations for AI agents |
| [`CLAUDE.md`](./CLAUDE.md) | The same guidance for Claude |
| [`KNOWN_LIMITATIONS.md`](./KNOWN_LIMITATIONS.md) | What is deliberately not finished yet |
| [`VIBE96_SUBMISSION_CHECKLIST.md`](./VIBE96_SUBMISSION_CHECKLIST.md) | The commercial submission checklist |
| [`IMPLEMENTATION_PLAN.md`](./IMPLEMENTATION_PLAN.md) | The plan the build followed |
| [`TASKS.md`](./TASKS.md) | The task list and the verification results |

---

## Licence and third-party components

The source code of TuitionBondhu is released under the **MIT licence**
(see [`LICENSE`](./LICENSE)).

The bundled assets are compatible with commercial redistribution:

| Component | Licence |
| --- | --- |
| Noto Sans Bengali (webfont) | SIL Open Font License 1.1 |
| Plus Jakarta Sans (webfont) | SIL Open Font License 1.1 |
| Lucide icons | ISC |
| Tailwind CSS | MIT |
| React, React Router, TanStack Query | MIT |
| Express, Zod, Prisma | MIT / Apache-2.0 (Prisma) |
| Vite, Vitest, Playwright | MIT / Apache-2.0 |
| Argon2 reference implementation | Apache-2.0 |

The full licence texts of the bundled fonts are in
`apps/web/public/fonts/`. Run `npm run audit:deps` for the current dependency
report. No dependency in this repository is a commercial, proprietary or
copyleft-licensed package.
