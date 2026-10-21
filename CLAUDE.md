# CLAUDE.md

This file is the Claude Code entry point for this repository. It is a short
pointer to [`AGENTS.md`](./AGENTS.md), which holds the full guidance, so the
two never drift apart.

## Read this first

[`AGENTS.md`](./AGENTS.md) — the architecture, the conventions, the security
rules, the testing expectations and the traps that have already cost time in
this repository.

## The short version

- This is **TuitionBondhu**, a white-label tuition media agency platform for
  Bangladesh. It lives in `tuitionbondhu/`.
- The repository root also contains **BanglaDoc**, an unrelated project. Do
  not touch it.
- Work from `tuitionbondhu/`.

```bash
cd tuitionbondhu
npm install
npm run db:start      # bundled PostgreSQL, no Docker needed
npm run db:migrate
npm run db:seed       # optional demonstration data
npm run dev:api       # port 4000
npm run dev:web       # port 5173
```

## Before you finish

```bash
npm run typecheck
npm test              # 112 API tests + 28 web tests
npm run test:e2e      # 22 end-to-end tests
npm run build
```

Report the real result of each command. If a check could not run, say which
one and why — never claim a passing result you did not observe.

## The rules that matter most

1. The server decides the tenant, the role, the permission, the fee status and
   the placement status. The client only ever names a target.
2. Never return a password hash, a token, a guardian's phone number or a
   guardian's address on a public payload.
3. Never mark a fee as paid without a payment method and a reference. There
   is no gateway, and the interface says so.
4. Never claim that an email or an SMS was delivered unless the provider
   confirmed it.
5. Chain async middleware with `compose()`, and never leave a compiled `.js`
   file next to a `.ts` source.
6. Every new key goes into both `en.ts` and `bn.ts`.
