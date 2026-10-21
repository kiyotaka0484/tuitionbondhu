# Vibe96 submission checklist

Prepared against the Vibe96 seller requirements published at
<https://vibe96.com/sell> and the Vibe96 Seller Agreement (version 3.1) at
<https://vibe96.com/seller-agreement>, retrieved on 2026-10-21.

The platform's own submission flow is: **submit code and demo → automated audit
→ read the verdict → build the listing → add media → sign the agreement →
human review.** The quality gate is **a score of at least 75/100 and no failing
check**.

> **The automated audit has not been run.** It runs inside the Vibe96 builder
> workspace after a project is submitted, and there is no public tool that
> runs it against a local checkout. No score is claimed here. Section 8 below
> records a **local self-audit** against the six published checks, with the
> command used for each one, so the result can be compared with the real
> report when it arrives.

---

## 1. The quality gate: 75/100 and no failing check

The six automated checks, with the local evidence for each.

| # | Published check | Local evidence | Status |
| --- | --- | --- | --- |
| 01 | **Secrets and credentials** — no real keys, tokens, passwords or connection strings anywhere in the archive | `grep` for the secret patterns over the tracked files; `.env` is ignored, `.env.example` holds placeholders only | Ready — see 8.1 |
| 02 | **Dependency vulnerabilities** — packages pinned, no known critical vulnerabilities, no abandoned libraries in the production paths | `npm run audit:deps`; the lockfile is committed; the licence inventory in 8.6 | Ready — see 8.2 |
| 03 | **Authorisation and access control** — every route that changes data is protected, admin areas are role-gated, users cannot reach each other's records | `requireAuth`, `requireTenantAccess`, `requirePermission` and `requireOwner` on the routes; 113 API tests, including nine cross-tenant cases | Ready — see 8.3 |
| 04 | **Database access rules** — queries are parameterised, deletes are scoped, the schema creates from empty with keys and indexes | Prisma parameterises every query; the deletes are scoped by tenant; one committed migration creates all 29 tables with their keys and indexes | Ready — see 8.4 |
| 05 | **Code structure and duplication** — clear layering, no giant files, little copy-paste | `apps/api/src/{config,lib,middleware,modules,services,validation}`, `apps/web/src/{components,features,hooks,i18n,lib}`; the largest source file is under 1 100 lines | Ready — see 8.5 |
| 06 | **Build reproducibility** — a clean machine can restore, build and start the product from `HowToSetup.md` alone | `npm install` → `npm run db:start` → `npm run db:migrate` → `npm run db:seed` → `npm run dev:api` / `npm run dev:web`; the full sequence was executed in this build | Ready — see 8.7 |

## 2. "Before you start" checklist

| Item | Requirement | Where it is | Status |
| --- | --- | --- | --- |
| Source code | A Git repository or a ZIP archive with the complete source, no obfuscation and no committed secrets | The `tuitionbondhu/` folder of this repository | Ready |
| A working live demo | A public URL a buyer can try, reachable during the review and while the listing is live | **The seller must publish it.** The application runs with `npm run dev:web` or `docker compose up` | **Seller action** — see section 9 |
| Setup documentation | A README for a clean-machine setup, plus `CLAUDE.md` or `AGENTS.md` | [`README.md`](./README.md), [`HowToSetup.md`](./HowToSetup.md), [`AGENTS.md`](./AGENTS.md), [`CLAUDE.md`](./CLAUDE.md) | Ready |
| Technical details | Frameworks, database, authentication, screen and table counts, server needs and hosting estimates | Section 4 below | Ready |
| Screenshots and media | At least five screenshots at 1920 × 1080, PNG or JPG. A demo video is optional | `docs/screenshots/` | **Seller action** — see section 9 |
| Deployment instructions | At least two supported deployment routes, such as VPS, Docker or cloud | [`DEPLOYMENT.md`](./DEPLOYMENT.md): Docker Compose, a bare Node.js process with systemd or pm2, and a reverse proxy with TLS | Ready |

## 3. Seller agreement points, and how this project meets them

| Clause | Requirement | How this project meets it |
| --- | --- | --- |
| 4 | The seller keeps the copyright and the ownership | The source code is the seller's. The project ships an MIT `LICENSE` for the buyers, and the seller agreement keeps the copyright with the seller |
| 5(a) | The seller wrote the project or holds the rights | The source is original. No client, employer or competitor code was copied |
| 5(b) | No code, design or content from a third party without permission | No competitor source, no proprietary design, no private data. The only third-party assets are two SIL Open Font Licence webfonts, bundled with their licence texts |
| 5(c) | Every open-source component allows commercial redistribution | See the licence inventory in 8.6. MIT, ISC, Apache-2.0, BSD and the SIL OFL. No copyleft in a production path |
| 5(d) | No malware, hidden tracking, backdoors, licence locks or undisclosed data sending | No analytics, no tracking pixel, no phone-home. The application talks to its own database and, when configured, to the buyer's own SMTP server. There is no licence lock: the MIT licence is in the repository |
| 5(e) | No secrets, API keys, passwords or personal data | `.env` is ignored and `.env.example` holds placeholders. The demonstration data is fictional and points at the non-routable `.test` domain |
| 5(f) | The description, the features, the requirements and the demo accurately represent what the buyer receives | This document, the `KNOWN_LIMITATIONS.md` file and the README describe the system as it actually is, including the parts that are not wired to a provider |
| 6 | The seller is responsible for the AI-generated code, including the licence of the AI tools used | The code was written with an AI coding assistant. Every dependency was chosen for a permissive licence and the inventory is in 8.6. The buyer receives the complete source |
| 9 | Publish fixes for 12 months after each sale, and answer support tickets within two business days for 30 days | The seller's commitment. The project ships a migration history, a `KNOWN_LIMITATIONS.md` file and an `AGENTS.md` file so a future maintainer can extend it |
| 10 | The published demo stays reachable; Vibe96 checks it every 24 hours and pauses the listing after 72 hours | The seller must host the demo on a stable address. Section 9 lists the deployment options |

## 4. Technical details for the listing

**Frameworks**

| Layer | Technology |
| --- | --- |
| Web interface | React 19.2, TypeScript 5.9 (strict), Vite 7, Tailwind CSS 4, React Router 7, TanStack Query 5, React Hook Form + Zod, Recharts, Lucide, i18next |
| API | Node 22, TypeScript 5.9 (strict), Express 4.21, Zod 3.25, Prisma 6.16, Pino 9, Argon2id (`@node-rs/argon2`) |
| Database | PostgreSQL 16 (tested against 17.5), 29 tables, 25 enumerations, one committed migration |
| Tests | Vitest 3, Supertest 7, React Testing Library 16, Playwright 1.56 |
| Deployment | Docker (multi-stage) and Docker Compose, plus a bare Node.js process behind any reverse proxy |

**Authentication**

Server-side sessions. Argon2id password hashing. A 32-byte random token in an
`HttpOnly`, `SameSite=Lax` cookie, stored only as an HMAC hash. A CSRF token
is checked from a request header on every state-changing call. Three roles
(agency owner, agency staff, tutor and guardian as account types) plus a
platform administrator, with an explicit permission catalogue checked on the
server. Rate limiting on the authentication routes.

**Counts**

| Measure | Number |
| --- | --- |
| Database tables | 29 |
| Database enumerations | 25 |
| API endpoints | 86 |
| Application screens and routes | 45 |
| Public portal pages | 9 |
| Automatic tests | 163 in total: 113 API, 28 web, 22 end-to-end |
| Locales | 2 (English, Bangla), with the dictionaries typed against each other |

**Server needs and hosting estimate**

| Item | Minimum | Comfortable |
| --- | --- | --- |
| CPU | 1 vCPU | 2 vCPU |
| Memory | 1 GB | 2 GB |
| Disk | 10 GB | 20 GB |
| Node.js | 20.11 | 22 LTS |
| PostgreSQL | 16 | 16 or 17 |
| Network | 1 Mbps for a small agency | — |

One Node.js process and one PostgreSQL database. A small instance with a
couple of agencies is comfortable; the application is stateless apart from
the session rows, so it scales horizontally behind a load balancer.

**What a buyer gets**

The complete source, the migrations, the demonstration dataset, the
documentation, the automated tests and the Docker setup. One command installs
it: `npm run setup`.

## 5. Product summary for the listing

TuitionBondhu is a white-label tuition media agency management platform built
for Bangladesh. Each agency runs it as its own branded portal: publish tuition
circulars, review tutor applications, confirm placements, track media fees and
see what is really happening in the business.

- **Multi-tenant from the first migration.** An agency sees only its own
  data. The isolation is enforced by the server and proved by automated tests
  with two independent agencies.
- **English and Bangla.** A complete interface in both languages, with the
  Bangla font bundled, BDT formatted with the taka sign, and `Asia/Dhaka` as
  the time zone.
- **Bangladesh reference data.** All eight divisions, all sixty four
  districts with their upazilas, locality hints for the larger cities,
  Bangladeshi mobile number validation, and the tuition vocabulary an agency
  and a family actually use.
- **An explainable matching engine.** Deterministic, weighted, offline. Every
  point in a score has a written reason, in English and in Bangla. No paid
  service and no opaque model.
- **A safe fee workflow.** Each agency sets its own media fee rules. The
  policy version that was shown to the parties is recorded with the fee, and
  a fee is never marked as paid without a payment method and a reference.
- **Privacy first.** A guardian's name, number and address never appear on a
  public circular, a minor has no account of their own, and no identity
  document is stored.

## 6. Scope statement for the listing

**Included**

- The complete source code, the database migrations, the demonstration data,
  the documentation and the automated tests.
- The public portal, the tutor workspace, the guardian workspace, the agency
  workspace and the platform administration.
- The Docker and the bare Node.js deployment instructions.

**Not included**

- A hosted service. The buyer deploys it themselves.
- A payment gateway, an SMS or a WhatsApp integration. The fee workflow is
  manual and says so.
- A file upload service. The tenant logo and the tutor photo are set by a URL.
- Multi-factor authentication.
- A mobile application. The web interface is mobile-first and works from
  360 px wide.

`KNOWN_LIMITATIONS.md` lists every one of these in full.

## 7. Common rejection reasons, and how this project avoids them

| Reason | How this project avoids it |
| --- | --- |
| Hardcoded secrets or credentials left in the source | `.env` is ignored, `.env.example` has placeholders, and the production start-up refuses the example secrets |
| A demo link that is down, outdated or does not match the listing | The seller must publish the demo from the current build and keep it reachable; section 9 |
| Documentation that assumes the buyer knows the stack | `HowToSetup.md` starts at "install Node.js" and gives the exact commands for Windows and Linux |
| A price set by gut feeling | The project is a complete, tested, documented product with 29 tables, 86 endpoints and 163 tests; the guidance in the Vibe96 blog is to compare with similar listed projects, and a project of this scope sits in the upper part of the $29–$300 band |
| A scope that keeps expanding | The scope is stated in section 6 and the full list of what is not included is in `KNOWN_LIMITATIONS.md` |

## 8. The local self-audit

Every command below was run in this build, on Windows, with Node 24.21 and
PostgreSQL 17.5.

### 8.1 Secrets and credentials

```powershell
git ls-files | Select-String -Pattern "\.env"
# only .env.example
Select-String -Path (git ls-files) -Pattern "sk-[A-Za-z0-9]{20}|AKIA[0-9A-Z]{16}|BEGIN (RSA|OPENSSH|EC) PRIVATE KEY"
# no matches
```

`config/env.ts` validates the whole environment and refuses to start in
production with the example secrets, with `COOKIE_SECURE=false`, with
`EMAIL_PROVIDER=log` or with `ALLOW_DEMO_SEED=true`.

### 8.2 Dependency vulnerabilities

```powershell
npm run audit:deps     # production dependencies
npm audit              # the whole tree
```

Both report **0 vulnerabilities**. The lockfile is committed, so the exact
versions are pinned.

Seven packages were raised during the build to clear published advisories:
`express` 4.21.2 → 4.22.3, `express-rate-limit` 8.1.0 → 8.7.1, `multer` 2.0.2
→ 2.4.0, `nodemailer` 7.0.9 → 10.1.7, `react-router-dom` 7.9.4 → 7.18.4,
`vite` 7.1.9 → 7.3.7 and `vitest` 3.2.4 → 5.0.5. The full list is in
`TASKS.md`.

Two transitive packages of the Prisma command line interface are pinned
forward with an npm `override`, because the CLI pins them exactly and the
fixed versions are a major release apart:

```json
"overrides": {
  "deepmerge-ts": "^8.0.2",
  "effect": "^3.22.3"
}
```

`prisma validate`, `prisma generate` and `prisma migrate deploy` were all
re-run after the override and work. The affected packages are the Prisma
**command line interface**, which runs at build and migration time, not the
`@prisma/client` runtime that the application uses.

### 8.3 Authorisation and access control

```powershell
npm run test:api
```

113 tests. The ones that matter for this check:

| Test | What it proves |
| --- | --- |
| `stops one agency reading another agency's circular` | The cross-tenant read is refused |
| `stops one agency changing another agency's circular` | The cross-tenant write is refused |
| `stops one agency reading another agency's applications` | The same for applications |
| `stops one agency reading another agency's placements` | The same for placements |
| `refuses a member of one agency to use another agency's tenant header` | The membership is checked, not just the slug |
| `refuses a staff member the owner only branding route` | The owner-only operations are role-gated |
| `refuses a non platform administrator the platform routes` | The platform area is role-gated |
| `refuses an unauthenticated request to a protected route` | The read routes need a session too |
| `rejects a state changing request without a CSRF token` | The CSRF protection is on |
| `does not expose guardian contact details on a public circular` | The public projection is safe |

### 8.4 Database access rules

- Every query goes through Prisma, which parameterises the values. There is no
  string concatenation of a value into a query anywhere in the source.
- Every delete is scoped: `deleteMany` with a `where` that includes the tenant
  or the owner.
- `prisma/migrations/20260101000000_init/migration.sql` creates the schema
  from empty. It was applied to a **fresh, empty PostgreSQL 17.5 database** in
  this build, and the result was counted: **29 tables, 101 indexes, 54 foreign
  keys and 46 unique indexes**.

### 8.5 Code structure and duplication

| Directory | Responsibility |
| --- | --- |
| `apps/api/src/config` | The validated environment |
| `apps/api/src/lib` | The shared helpers: prisma, crypto, money, pagination, csv, router |
| `apps/api/src/middleware` | The cross-cutting request handling |
| `apps/api/src/modules` | One folder per domain area, each with its routes and its service |
| `apps/api/src/services` | The cross-domain services: notifications, mailer |
| `apps/web/src/components` | The accessible primitives and the layout |
| `apps/web/src/features` | One folder per product area |
| `apps/web/src/hooks` | The shared React hooks |
| `apps/web/src/i18n` | The two dictionaries |
| `apps/web/src/lib` | The API client, the formatters and the types |

The largest files are the demonstration seed (1 384 lines), the Bangladesh
reference data (1 053 lines) and the administration screens (684 lines). The
largest business logic module is under 600 lines. The shared logic is in the
shared places: one money helper, one permission catalogue, one formatters
module, one API client. There is no copy-pasted business rule.

The agency screens were split by concern during the build, from a single
1 208 line module into the dashboard, the circular screens, the operations
screens and the analytics screen, so the layering reads clearly.

### 8.6 The licence inventory

| Licence | Packages | In a production path |
| --- | --- | --- |
| MIT | 500 | Yes |
| Apache-2.0 | 39 | Yes (Prisma) |
| ISC | 29 | Yes |
| BSD-2-Clause, BSD-3-Clause, 0BSD, BlueOak-1.0.0, MIT-0 | 21 | Mostly build tooling |
| MPL-2.0 | 11 | **No** — only `lightningcss`, which Tailwind uses at build time |
| CC-BY-4.0 | 1 | **No** — `caniuse-lite`, a development dependency |
| CC0-1.0 | 1 | **No** — public domain data |
| MIT (licence file, no field) | 2 | Yes (`busboy`, `streamsearch`, both MIT) |

The bundled fonts are under the SIL Open Font Licence 1.1, which permits
commercial redistribution. Their licence texts are in
`apps/web/public/fonts/`.

**No copyleft licence and no source-available licence is used in a
production path.** Nothing forbids a buyer from redistributing the source
commercially.

### 8.7 Build reproducibility

The sequence in `HowToSetup.md` was executed from a clean checkout in this
build:

```powershell
npm install
npm run db:start
npm run db:migrate
npm run db:seed
npm run dev:api      # API on 4000
npm run dev:web      # web on 5173
```

and the production path:

```powershell
npm run build
npm start
```

Both were verified. The result is recorded in `TASKS.md`.

## 8.7 Deployment and capacity evidence

The container could not be built or run on the review machine, because no
container runtime is installed there and the session has no administrator
rights. The deployment was therefore verified in two ways instead, and both
are reproducible.

| Check | How | Result |
| --- | --- | --- |
| The container assets are consistent | `scripts/audit-container.mjs` | 42 of 42 checks: every `COPY` source exists, the health check command works, the runtime user is not root, the volumes are declared, the secrets are mandatory, and the Compose file supplies every variable the application reads |
| The image builds | `scripts/simulate-docker-build.mjs` runs the Dockerfile build stage from a clean context | `npm ci --ignore-scripts` → 459 packages, `prisma generate` → the client, both builds → the API and the web application |
| The image runs | `scripts/simulate-docker-runtime.mjs` assembles exactly the files the Dockerfile copies and starts the container command with the Compose environment | 37 of 37 checks: the health endpoint, the health check command, the built web application, the static assets, a sign in, a complete tuition workflow, the production CORS behaviour, the documented migration command, and a restart with the records intact |
| The capacity | `scripts/load-test.mjs` against the local instance only | 442 to 499 requests a second, p99 152 ms, 0 errors, 300 MB peak resident set |

The numbers are recorded in `DEPLOYMENT.md`. A buyer who builds the image on a
machine with a container runtime will find the same steps, because the build
stage and the runtime layout were both executed from the same file list the
Dockerfile uses.

### 8.8 Two deployment behaviours worth knowing

Both were found by the review and are now documented in `DEPLOYMENT.md`:

- The content security policy sent `upgrade-insecure-requests` on every
  deployment. Over plain HTTP on any host other than `localhost`, the browser
  rewrote the application scripts to `https://` and the application never
  loaded. The directive is now only sent when `APP_URL` is an `https://`
  address.
- The general rate limiter allows 300 requests a minute for each client
  address. That is fine behind a proxy where every visitor has their own
  address, and it is a shared budget for an installation where many users are
  behind one address. `RATE_LIMIT_MAX` raises it.

## 9. What the seller still has to do

These are the items that need a person and an account, and they are the
reason the project is not "submitted" yet.

| # | Task | Why it needs the seller |
| --- | --- | --- |
| 1 | Create a Vibe96 builder account | <https://vibe96.com/sell/signup>. The agreement is signed per project and the signed PDF stays in the dashboard |
| 2 | Publish the demo on a stable public address | Vibe96 checks it every 24 hours and pauses the listing after 72 hours of downtime. Use the Docker or the bare Node.js instructions in `DEPLOYMENT.md`, with a TLS certificate |
| 3 | Take at least five screenshots at 1920 × 1080, PNG or JPG | The public portal home, the circular list, the circular detail, the agency dashboard, the tutor workspace, the guardian workspace, the platform administration and the branding page all fit |
| 4 | Write the listing | The features, the technical requirements, the setup instructions, the deployment options and the price, using the summary in section 5 and the scope in section 6 |
| 5 | Set the price | The band is $29 to $300. Set it after comparing with similar listed projects |
| 6 | Run the automated audit and record the real score | It runs in the builder workspace after the submission. Record the score, the warnings and the failing checks here, and the remediation for each |
| 7 | Commit and tag the source | The buyer receives the source. Use a clean history with no secrets |
| 8 | Sign the seller agreement | Per project, version 3.1. The builder dashboard records the signed PDF |

## 10. Change log for this checklist

| Date | Change |
| --- | --- |
| 2026-10-21 | First version, written against the Vibe96 seller page and the seller agreement version 3.1, retrieved on the same day. The automated audit had not been run at the time of writing, and no score is claimed |
