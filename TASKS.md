# Tasks

The build checklist for TuitionBondhu, with the verification result for every
item. "Verified" means the check was actually executed and produced the stated
result.

Last updated: 2026-10-21

## Phase 1 — Foundation

| # | Task | Status | Verification |
| --- | --- | --- | --- |
| 1.1 | Repository skeleton, npm workspaces, strict TypeScript | Done | `npm run typecheck` — no errors |
| 1.2 | Prisma schema for the whole domain | Done | `npx prisma validate` — valid |
| 1.3 | Committed SQL migration | Done | `npx prisma migrate deploy` applied to a real PostgreSQL 17.5 |
| 1.4 | Local PostgreSQL helper (no Docker needed) | Done | `npm run db:start` / `db:status` — server ready on port 55432 |
| 1.5 | Validated environment with a production guard | Done | The API refuses to start in production with the example secrets |
| 1.6 | Server-side sessions, Argon2id, rotation and revocation | Done | API tests: session, revoked session and expired session cases |
| 1.7 | CSRF double-submit protection | Done | API tests: missing and wrong CSRF token are rejected with 403 |
| 1.8 | Rate limiting on the authentication routes | Done | `loginLimiter` and `passwordResetLimiter` on every auth endpoint |
| 1.9 | Explicit permission catalogue and role defaults | Done | Unit tests for the owner, staff and platform administrator sets |
| 1.10 | Server-side tenant resolution | Done | API tests: a member of one agency cannot use another agency's slug |

## Phase 2 — Core tuition workflows

| # | Task | Status | Verification |
| --- | --- | --- | --- |
| 2.1 | Tutor profile, completion score, verification request | Done | API and end-to-end tests |
| 2.2 | Guardian profile, tuition requests, consent | Done | API tests and the end-to-end guardian scenario |
| 2.3 | Circular lifecycle with the transition map | Done | Unit tests for the transitions; API tests for publish, cancel and expiry |
| 2.4 | Duplicate detection | Done | Unit test and an API test that reports the duplicate |
| 2.5 | Public projection without guardian data | Done | API test: the payload contains no guardian name, email or profile id |
| 2.6 | Applications with a duplicate guard and a status history | Done | API tests: duplicate application 409, illegal transition 409, history recorded |
| 2.7 | Deterministic matching with written reasons | Done | Unit tests: determinism, weights, bounds and the reasons |
| 2.8 | Placements and the fee module | Done | API tests: creation, duplicate guard, transitions, fee calculation, payment evidence |

## Phase 3 — Agency SaaS

| # | Task | Status | Verification |
| --- | --- | --- | --- |
| 3.1 | Branding, portal settings, fee policy versioning | Done | API and web tests; the branding page has a live preview |
| 3.2 | Staff invitations and per-staff permissions | Done | API tests; the interface hides owner-only sections from staff |
| 3.3 | Agency dashboard computed from the database | Done | API test asserts the numbers; the dashboard has no hardcoded values |
| 3.4 | Public portal pages | Done | End-to-end tests for the portal, the list, the detail page and the directory |
| 3.5 | In-app notifications with a pluggable delivery interface | Done | API test: a new application notifies the agency |
| 3.6 | CSV export for circulars and applications | Done | API test asserts the CSV body |

## Phase 4 — Safety and polish

| # | Task | Status | Verification |
| --- | --- | --- | --- |
| 4.1 | Reports, moderation queue and resolution | Done | API test: report, queue, resolve |
| 4.2 | Platform moderation, account suspension, tenant suspension | Done | API tests; suspending an agency signs out its staff |
| 4.3 | Consent records, data export and deletion requests | Done | API test for both request types |
| 4.4 | Audit log with redaction | Done | API test: the platform suspension is audited with the actor |
| 4.5 | Responsive layout from 360 px | Done | End-to-end test asserts no horizontal overflow on the public portal and in the agency workspace |
| 4.6 | English and Bangla with a visible switcher | Done | End-to-end test: the switch works and the preference survives a reload; the dictionaries are checked for key parity |
| 4.7 | Accessible form fields, labels, dialogs and focus | Done | Web tests; the required marker is out of the label text so the accessible name is the field name |
| 4.8 | Bundled Bangla webfont | Done | The font files ship in `apps/web/public/fonts/` with their OFL texts |

## Phase 5 — Verification and documentation

| # | Task | Status | Verification |
| --- | --- | --- | --- |
| 5.1 | Type checking | Done | `npm run typecheck` — no errors in either workspace |
| 5.2 | Production build | Done | `npm run build` — API and web both build |
| 5.3 | API unit and integration tests | Done | 113 passed |
| 5.4 | Web unit tests | Done | 28 passed |
| 5.5 | End-to-end tests | Done | 22 passed, 1 skipped (a mobile-only case in the desktop project) |
| 5.6 | Dependency review | Done | `npm run audit:deps` — see the result recorded below |
| 5.7 | Documentation | Done | The files listed in the README |
| 5.8 | Commercial submission checklist | Done | `VIBE96_SUBMISSION_CHECKLIST.md` |

## Independent audit (2026-10-21)

A second pass reviewed the finished product as an outside reviewer. It ran the
build, the type check, every test suite, four purpose written probe scripts
against the running application, and a browser check of the **production**
build under the content security policy.

| Probe | Script | Result |
| --- | --- | --- |
| Security and authorisation | `scripts/audit-security.mjs` | 58 of 58 checks passed |
| Production build in a browser | `scripts/audit-production-browser.mjs` | 92 of 92 checks passed |
| Interface quality and responsive layout | `scripts/audit-frontend.mjs` | 38 of 38 checks passed |
| Persistence, seed integrity and rate limiting | `scripts/audit-persistence.mjs` | 43 of 43 checks passed |
| Product workflows, export, invitation, moderation | `scripts/audit-workflows.mjs` | 30 of 30 checks passed |
| Configuration, migrations, seed, documentation, dependencies | `scripts/audit-static.mjs` | 44 of 44 checks passed |

### Defects the audit found, and the fixes

| Severity | Defect | Effect | Fix |
| --- | --- | --- | --- |
| **Critical** | The CORS callback threw for an origin that was not in the list | The **production build did not start in a browser at all**. A browser sends an `Origin` header even for a same-origin module script, so the static assets answered 500 and the application never rendered | A same-origin request is always allowed, and a cross-origin request from an unknown origin is answered without the CORS headers instead of with a server error |
| **High** | The database pool was left at the Prisma default (`cores * 2 + 1`) | On a 16 core machine one process would open 33 connections, which alone can exceed the 25 a small PostgreSQL allows. The failure mode is `FATAL: sorry, too many clients already` | The pool is capped explicitly with `DATABASE_CONNECTION_LIMIT` (10 by default), the local database starts with `max_connections=100` and the Compose file with 200, and the budget is documented |
| Medium | A long title inside a `truncate` span without `min-w-0` | The agency dashboard was 12 px wider than a 360 px screen and scrolled sideways | `min-w-0` on the truncating spans and on the card component |
| Medium | A body the parser could not read was reported as a 500 | A malformed or oversized request looked like a server fault instead of a client error | The body parser errors are mapped to 400 and 413 |
| Low | The sign in, register and password reset pages had no `h1` | A page without a first level heading is an accessibility and search engine problem | The card heading accepts a level, and the authentication pages use `h1` |
| Low | The agency circular filter was not in the address | A filtered list could not be shared, bookmarked or reached with the back button | The status and the search term now live in the query string |
| Low | The anonymous session probe answered 401 and was logged as a warning | Every anonymous page view produced a console error and a warning line in the server log | The web application skips the lookup when the session cookie is absent |
| Low | Some links were 22 px tall | Below the 24 px minimum target size of WCAG 2.2 | The affected links and the footer links now have vertical padding |
| Low | The demonstration contact numbers used the 017, 018 and 019 prefixes | They are in the range of real mobile numbers and could in principle belong to somebody | The demonstration data now uses the unassigned 010 prefix and a non subscriber number for the platform tenant |
| Low | The SMTP variables were only in a comment in `.env.example`, and the connection limit was not documented | A buyer could not see the whole configuration in one place | The variables are listed, and the connection budget has its own section in `DEPLOYMENT.md` |

## Pre-launch verification (2026-10-21, second pass)

A DevOps and launch review checked the three areas the first pass could not
cover: the container deployment, the behaviour under load, and the commercial
submission.

### What was verified

| Area | How | Result |
| --- | --- | --- |
| The container assets | `scripts/audit-container.mjs` checks every `COPY` source, the health check command, the non-root user, the volumes, the mandatory secrets and the environment coverage | **42/42** |
| The image build | `scripts/simulate-docker-build.mjs` runs the Dockerfile build stage from a clean context: `npm ci --ignore-scripts`, `npx prisma generate`, both builds | **Success** |
| The image runtime | `scripts/simulate-docker-runtime.mjs` assembles exactly the files the Dockerfile copies, starts the container command with the Compose environment, and verifies the health endpoint, the health check command, the built web application, the assets, a sign in, a complete tuition workflow, the production CORS behaviour, the documented migration command, and a restart with the data intact | **37/37** |
| The browser sign in over plain HTTP | `scripts/audit-browser-login.mjs` against `localhost` and against the LAN address | **4/4 on localhost**, the LAN case behaves as documented |
| Capacity | `scripts/load-test.mjs`, 2 000 to 12 000 requests at concurrency 20 to 100, against the local instance only | **442–499 req/s, p99 152 ms, 0 errors, 300 MB peak** |
| The rate limiter | The same script against the configured limits | The limiter refused 1 720 of 2 019 requests, as configured |
| The commercial requirements | `vibe96.com/sell` and the seller agreement, retrieved on the day | Seven steps, the 75/100 gate, six automated checks, six preparation items |

### Defects this pass found, and the fixes

| Severity | Defect | Effect | Fix |
| --- | --- | --- | --- |
| **High** | The content security policy carried `upgrade-insecure-requests` on every deployment | Over plain HTTP on any host other than `localhost`, the browser rewrote the application scripts to `https://`, the application **never loaded** and the operator saw a blank page with nothing in the log | The directive is only sent when `APP_URL` is an `https://` address, and it is explicitly nulled otherwise because Helmet merges its defaults |
| Medium | The Compose file did not expose the pool size or the rate limit settings | An operator could not tune them without editing the Compose file | `DATABASE_CONNECTION_LIMIT`, the three rate limit settings and `COOKIE_DOMAIN` are now passed through |
| Medium | The behaviour of a `Secure` cookie over plain HTTP was not documented | A LAN install would appear to sign in and then sign itself out | The section "HTTPS, and what happens without it" explains both settings, and the application logs the cookie policy at start-up |
| Low | The general rate limit of 300 a minute per address was not explained | An installation where many users share one address would share one budget | Documented with the measured numbers and the setting to raise |

### The automated audit was not run

The Vibe96 audit runs inside the builder workspace after a project is
submitted, and there is no public tool that runs it against a local checkout.
**No score is claimed.** The checklist maps the project against the six
published checks with local evidence, and the eight seller actions that remain
are listed in `VIBE96_SUBMISSION_CHECKLIST.md`.

## Recorded verification results

| Check | Command | Result |
| --- | --- | --- |
| Type check (API) | `npm run typecheck -w @tuitionbondhu/api` | No errors |
| Type check (web) | `npm run typecheck -w @tuitionbondhu/web` | No errors |
| API build | `npm run build -w @tuitionbondhu/api` | `apps/api/dist/server.js` produced |
| Web build | `npm run build -w @tuitionbondhu/web` | `apps/web/dist` produced, 635 kB JS (174 kB gzip) |
| Database migration on an empty database | `npx prisma migrate deploy` against a fresh database | Applied: 29 tables, 101 indexes, 54 foreign keys, 46 unique indexes |
| Seed (twice, same result) | `npm run db:seed` | 20 users, 4 tenants, 12 circulars, 11 applications, 3 placements, 3 fees, 8 tutors, 6 guardians |
| Seed purge and re-seed | `npm run db:seed -- --purge` then `npm run db:seed` | The demonstration data is removed and restored |
| API tests | `npm run test:api` | 8 files, 113 tests passed |
| Web tests | `npm run test:web` | 3 files, 28 tests passed |
| End-to-end tests | `npm run test:e2e` | 22 passed, 1 skipped (a mobile-only case in the desktop project) |
| Scripted smoke test | `node scripts/smoke.mjs` | 35 checks passed |
| Dependency audit | `npm run audit:deps` | 0 vulnerabilities in the production dependencies |
| Full dependency audit | `npm audit` | 0 vulnerabilities in the whole tree |
| Secret scan | pattern scan over the tracked files | No key, token or private key pattern found |

**Total: 163 automated tests (113 API, 28 web, 22 end-to-end) plus a 35 check
scripted smoke test.**

### Dependency versions that were raised to clear the advisories

| Package | Was | Now | Why |
| --- | --- | --- | --- |
| `express` | 4.21.2 | 4.22.3 | `body-parser`, `qs` and `path-to-regexp` advisories |
| `express-rate-limit` | 8.1.0 | 8.7.1 | An IPv4-mapped IPv6 address could bypass the per-client limit |
| `multer` | 2.0.2 | 2.4.0 | Three denial-of-service advisories |
| `nodemailer` | 7.0.9 | 10.1.7 | Fifteen advisories, including command injection and header injection |
| `react-router-dom` | 7.9.4 | 7.18.4 | Five advisories, including an open redirect and stored cross-site scripting |
| `vite` | 7.1.9 | 7.3.7 | A `server.fs.deny` bypass and a path traversal in the dev server |
| `vitest` | 3.2.4 | 5.0.5 | A prototype pollution gadget in the worker pool (critical) |

Two transitive packages of the Prisma command line interface are pinned forward
with an npm `override`, because the CLI pins them exactly and the fixed
versions are a major release apart:

```json
"overrides": {
  "deepmerge-ts": "^8.0.2",
  "effect": "^3.22.3"
}
```

`prisma validate`, `prisma generate` and `prisma migrate deploy` were all
re-run after the override and work.

### The largest source files

| File | Lines | Why it is that size |
| --- | --- | --- |
| `prisma/seed.ts` | 1 384 | The demonstration dataset, mostly records |
| `apps/api/src/modules/locations/data.ts` | 1 053 | The reference data for the 64 districts |
| `apps/web/src/features/agency/AgencyAdminPages.tsx` | 684 | Six administration screens |
| `apps/web/src/features/agency/AgencyOperationsPages.tsx` | 555 | The applications, placements and fees screens |

The application logic is split by concern: the API is `config`, `lib`,
`middleware`, `modules`, `services` and `validation`, and the web application
is `components`, `features`, `hooks`, `i18n` and `lib`. The largest business
logic module is under 600 lines.


## Bugs found and fixed during verification

These were found by the tests, not by inspection.

| Bug | Effect | Fix |
| --- | --- | --- |
| Express 4 does not await async middleware | The CSRF check could run before the session was resolved and silently do nothing | The authentication chain is composed with `compose()` so it runs strictly in order |
| The CSRF token was accepted from the cookie | A cross-site form post would have passed the check | The token is read from the request header only |
| The tenant slug was taken from any path containing `/agency/` | `/workspace/agency/staff` was read as the tenant `staff` and every agency request failed | The public portal path is anchored to the start of the path |
| Registration did not create a session | A newly registered person was bounced to the sign-in page | Registration now creates a session and sets the cookies |
| The public circular list did not include the agency slug | The "View details" link pointed at `/agency//circulars/{id}` | The tenant relation is included in the public list |
| Compiled `.js` files sat next to the sources | The bundler preferred the stale compiled file over the TypeScript source | The files are removed, the type check no longer emits, and `.gitignore` keeps them out |
| The platform administrator flag needed a tenant | A platform administrator without a tenant header was refused | The platform membership is resolved independently of the tenant |
| The money was formatted in two ways | `8000` and `8000.00` appeared for the same amount | Every money value is formatted with `toMoneyString` |
| The duplicate fingerprint compared `"8000"` with `"8000.00"` | Duplicate circulars were never detected | The fingerprint normalises the salary |
| A JSON path filter on a missing key | The public agency list returned nothing, so the landing page showed no agency | The internal flag is read in the application code, and a regression test covers it |

## Known gaps

See [`KNOWN_LIMITATIONS.md`](./KNOWN_LIMITATIONS.md) for the complete list.
