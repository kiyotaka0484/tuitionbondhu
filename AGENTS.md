# AGENTS.md

Guidance for AI coding agents working in this repository. Read this before you
change anything.

## What this repository is

`tuitionbondhu/` is a self-contained product: a white-label tuition media
agency management platform for Bangladesh. It has a React web application, an
Express API, a PostgreSQL database and a Playwright end-to-end suite.

The repository root also contains an unrelated project (`BanglaDoc`, a
Bangla OCR tool). **Do not touch it.** Everything in this file refers to
`tuitionbondhu/`.

## Layout

```text
apps/api/src/config      validated environment (fails fast on a bad configuration)
apps/api/src/lib         prisma, crypto, money, pagination, csv, router helpers
apps/api/src/middleware  auth, tenant, csrf, rate limit, validation, error handling
apps/api/src/modules     one folder per domain area
apps/api/src/services    notifications, mailer
apps/api/src/validation  shared Zod schemas
apps/web/src/components  accessible UI primitives and layout
apps/web/src/features    one folder per product area
apps/web/src/i18n        en.ts and bn.ts, typed against each other
prisma                   schema, migrations, seed
tests/e2e                Playwright configuration and specifications
```

## Commands

| Purpose | Command |
| --- | --- |
| Start the local database | `npm run db:start` |
| Apply the migrations | `npm run db:migrate` |
| Load the demonstration data | `npm run db:seed` |
| Type check | `npm run typecheck` |
| Unit and integration tests | `npm test` |
| End-to-end tests | `npm run test:e2e` |
| Production build | `npm run build` |
| Dependency audit | `npm run audit:deps` |

Run everything from `tuitionbondhu/`.

## Conventions

- **TypeScript is strict everywhere.** No `any`, no non-null assertion without a
  written reason, no `@ts-ignore`.
- **Money is never a float.** Use `Decimal` and the helpers in
  `apps/api/src/lib/money.ts`. The API returns money as a string with two
  decimal places.
- **Time is UTC in the database** and rendered in `Asia/Dhaka` on screen.
- **Every API response uses the same envelope**: `{ "data": ... }` on success,
  `{ "error": { "code", "message", "details" } }` on failure. The list routes
  add `"meta"` with the pagination.
- **Every input is validated with Zod** at the route boundary, and the parsed
  value replaces the raw one. Never read `req.body` directly in a handler.
- **Every database query is filtered by tenant.** If you add a tenant-owned
  model, add `tenantId` and a `where` clause in the same change.
- **The interface is bilingual.** Add the key to `apps/web/src/i18n/en.ts` and
  `apps/web/src/i18n/bn.ts`. The Bangla dictionary is typed against the
  English one, so a missing key fails the build.
- **Comments explain the reason, not the mechanics.** Do not narrate the code.

## Security rules

These are not suggestions.

1. **Never trust a client supplied identifier.** A tenant id, a role, a
   verification state, a fee status and a placement status are all decided by
   the server from the caller's authority.
2. **Never return a secret.** No password hash, no raw session token, no raw
   reset token, no guardian phone number or address on a public payload.
3. **Never mark a payment as done without evidence.** A fee needs a payment
   method and a payment reference. There is no payment gateway.
4. **Never claim an email, an SMS or a verification was delivered** unless the
   provider confirmed it. `sendMail` returns whether the message was actually
   delivered; use that value.
5. **Public circulars expose approved fields only.** Use `publicCircularView`.
6. **Log redaction is not optional.** The logger redacts cookies, tokens and
   passwords. Do not log a phone number, an address or an email address.
7. **Every state change needs a permission check on the server.** Hiding a
   button in the interface is a convenience, never the boundary.

## Testing expectations

- A new API route needs a test that proves it works **and** a test that proves
  it is refused for the wrong role or the wrong tenant.
- A new tenant-owned query needs a cross-tenant test.
- A new money calculation needs a test with a value that would break a float,
  such as `0.1 + 0.2` or `19.99`.
- A new state transition needs a test for the allowed path and for the
  refused path.
- A new user-facing screen needs a rendering test; a new workflow needs an
  end-to-end test.

Run `npm test` and `npm run test:e2e` before you call the work finished, and
report the real result. If a check cannot run in this environment, say so
instead of claiming it passed.

## The traps in this repository

These have already cost time. Do not repeat them.

- **Express 4 does not await async middleware.** Chain the authentication
  middleware with `compose()` from `apps/api/src/lib/router.ts`, never with
  separate `app.use()` calls. Otherwise the CSRF check can run before the
  session exists and silently do nothing.
- **Never put a compiled `.js` file next to a `.ts` source.** Vite resolves
  `.js` first, so a stale compiled file silently replaces the source. The
  type check must not emit (`noEmit: true`), and `.gitignore` keeps them out.
- **The API test files must not run in parallel.** They share one PostgreSQL
  database and truncate the tables between the files. `apps/api/vitest.config.ts`
  sets `fileParallelism: false` and `maxWorkers: 1` for that reason. Do not
  remove those settings, and do not use `describe.concurrent` on a suite that
  touches the database.
- **The tenant slug is only taken from the public portal path.**
  `/workspace/agency/staff` is a workspace route, not a tenant called
  `staff`.
- **The CSRF token is read from the request header only.** Reading it from
  the cookie would let a cross-site form post pass the check.
- **Prisma decimals need `toMoneyString`**, not `toString()`, or the same
  amount appears as `8000` in one place and `8000.00` in another.
- **The Prisma client is generated.** After changing `prisma/schema.prisma`
  run `npx prisma generate`, and create a migration with
  `npx prisma migrate dev --name <name>`.

## Style

- Two spaces, no semicolon-free style, double quotes, trailing commas.
- Prefer a named export over a default export for anything shared.
- Keep a module focused. When a file passes 400 lines, split it.
- Components are named after what they render (`AgencyCircularsPage`).
- A route handler does one thing: validate, call a service, shape the
  response. Business rules belong in `modules/*/service.ts`.
