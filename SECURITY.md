# Security

This document describes the security model of TuitionBondhu, the settings that
matter, and the known limitations. It is written for the person who deploys the
product and for a reviewer who wants to check the claims.

## Reporting a vulnerability

Report a suspected vulnerability privately to the seller of the software, or to
the address in the deployment's `SECURITY_CONTACT` setting. Include the steps
to reproduce, the affected version and the impact. Please do not open a public
issue for a security problem before it has been addressed.

You should get an acknowledgement within three working days.

## The security model in one page

| Area | What the system does |
| --- | --- |
| Passwords | Argon2id with the OWASP baseline parameters (19 MiB of memory, two iterations, one lane). The hash is the only thing stored. |
| Sessions | A random 32-byte token in an `HttpOnly`, `SameSite=Lax` cookie. Only an HMAC hash of the token is stored, so a database leak does not hand over live sessions. The session is rotated on sign-in and can be revoked. |
| CSRF | A double-submit token. The server compares the value in the `X-CSRF-Token` header with the hash stored on the session. The token is never read from the cookie, so a cross-site form post cannot pass. |
| Authorisation | An explicit permission catalogue. Every route checks a permission on the server. The interface hides what a person cannot use; the server is the boundary. |
| Tenancy | The client sends a tenant *slug*. The server resolves it to a tenant id, and every query is filtered by that id. A client supplied tenant id is never read. |
| Rate limiting | The authentication routes are limited per **address and email address pair**, so one account cannot be sprayed and one account cannot be brute forced. Every other route has a per-address budget of 300 requests a minute as a backstop. |
| CORS | A same-origin request is always allowed, and the origins in `CORS_ORIGINS` are allowed. A request from any other origin is answered **without** the CORS headers, so the browser blocks the response. It is never answered with a server error, because a browser sends an `Origin` header even for a same-origin module script and an error there would stop the application from loading. |
| Validation | Every request body, query and path parameter is parsed with Zod. The parsed value replaces the raw one. |
| Output | Errors are shaped. Stack traces, SQL and internal messages never reach the client outside development. A body the parser cannot read is reported as a 400 or a 413, not as a server error. |
| Logs | Structured Pino logs with cookies, tokens, passwords, phone numbers, email addresses and addresses redacted. |
| Money | `Decimal(12,2)` in the database. A fee can only be marked as paid with a payment method and a payment reference. |
| Headers | Helmet sets a strict content security policy, `X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy` and `Strict-Transport-Security`. |
| Database | The connection pool is capped explicitly (`DATABASE_CONNECTION_LIMIT`, 10 by default) so that one process cannot exhaust a small PostgreSQL on its own. See the connection budget in `DEPLOYMENT.md`. |
| CORS | Only the origins in `CORS_ORIGINS` are allowed, and credentials are permitted. |

## Tenant isolation

Isolation is enforced in three places, and each of them is covered by an
automated test with two independent agencies:

1. **Resolution.** A request carries a tenant slug. The server looks up the
   tenant row. A slug that does not exist resolves to nothing, and every
   tenant scoped route then refuses the request.
2. **Membership.** A tenant scoped route requires an active membership in the
   resolved tenant. A member of one agency cannot use another agency's slug.
3. **Querying.** Every tenant owned query filters on `tenantId`. A record that
   belongs to another tenant is therefore never found, and the response is a
   404 rather than a 403, so a caller cannot use the response to discover that
   a record exists.

The end-to-end suite also proves that one agency cannot see another agency's
tutors, and that a public circular contains no guardian name, email address or
profile id.

## What a user can see

| Data | Who can see it |
| --- | --- |
| A published circular | Everyone |
| A draft, paused or closed circular | The owning agency only |
| A guardian's name, phone number or address | The guardian and the agency that works with them. Never on a public page. |
| A tutor's identity documents, private references or certificates | Nobody. They are not stored. |
| A tutor's verification state | The tutor, the agency and the platform operator |
| A media fee and its payment reference | The owning agency, and the platform operator in a privileged operation |
| An internal placement note | The agency. The note carries its own visibility flag. |
| A session token | The person it belongs to, in their own cookie |

## Verification

A tutor profile carries a verification state with four values: not verified,
verification pending, verified and rejected. **Filling in a profile never
grants a verified badge.** Verification is an explicit decision by the agency,
recorded in the audit log, and the tutor sees the outcome.

## Payments

There is no payment gateway. The application records a payment manually, and
requires:

- a payment method (cash, bKash, Nagad, Rocket, bank transfer, card, other),
- a payment reference of at least three characters,
- an optional note.

The reference is what the agency collected; the application never confirms a
transaction with a provider, and the interface says plainly that no gateway is
connected. Do not describe a recorded fee as "processed by bKash".

## Email

No mail provider is required. With `EMAIL_PROVIDER=log` the verification and
reset links are written to the server log and, in development, returned in the
API response. The production configuration refuses to start with the log
provider, so a deployment cannot accidentally print reset links into a log
file.

With `EMAIL_PROVIDER=smtp` the message is sent through the configured SMTP
server, and the notification record only claims delivery when the provider
confirmed it.

## Configuration that matters

| Variable | Why it matters |
| --- | --- |
| `SESSION_SECRET` | At least 32 random characters. A weak value weakens the session and token hashes. |
| `TOKEN_PEPPER` | At least 16 random characters, different from the session secret. It is mixed into every session and one-time token hash. |
| `COOKIE_SECURE` | Must be `true` in production. The application refuses to start otherwise. |
| `TRUST_PROXY` | Set to `true` only when a reverse proxy in front of the application sets `X-Forwarded-For`. Otherwise a client can spoof its address and slip past the rate limiter. |
| `CORS_ORIGINS` | The only browser origins that may call the API with credentials. |
| `DATABASE_URL` | Use a database user with only the privileges the application needs. The application needs DDL only while migrations run. |
| `ALLOW_DEMO_SEED` | Must be `false` in production. The application refuses to start with it enabled. |
| `EMAIL_PROVIDER` | Must not be `log` in production. |

The application validates the whole environment at start-up and exits with a
clear message when something is missing or unsafe.

## Hardening checklist for a deployment

1. Change `POSTGRES_PASSWORD` and both secrets.
2. Put the application behind a TLS-terminating reverse proxy.
3. Set `COOKIE_SECURE=true` and `TRUST_PROXY=true`.
4. Configure an SMTP provider, or accept that verification and reset links are
   unavailable.
5. Restrict the database port to the application host.
6. Back the database and the storage volume up, and test the restore.
7. Keep `ALLOW_DEMO_SEED=false`.
8. Review the audit log regularly.

## Data protection

See [`PRIVACY.md`](./PRIVACY.md) for what is collected, what is published, how
long it is kept and how a person can get their data back or ask for it to be
deleted.

## Known security limitations

These are deliberate and documented, not oversights.

- **No second factor.** The product has a strong password policy, rate
  limiting and account suspension, but no multi-factor authentication. A
  deployment that needs it should put an identity-aware proxy in front of the
  sign-in route.
- **No image or file uploads are wired up yet.** The `UploadedAsset` model and
  the storage directory exist, but the upload route is not implemented, so
  there is currently no file upload surface to attack.
- **No SMS or WhatsApp integration.** The notification service is pluggable
  and the channels other than in-app are not wired to a provider.
- **The audit log is append-only in the application, but the database user can
  still alter it.** Protect the database with an append-only role or an
  external log shipper if you need stronger guarantees.
- **Verification is a human decision, not a proof of identity.** The system
  never claims that a tutor is trustworthy; it records that an agency decided
  to mark a profile as verified.
- **Duplicate circular detection is a similarity rule, not fraud detection.**
  It compares the commercial content of two circulars. It does not prove that
  either is fraudulent.

## What is deliberately not done

- No automatic rejection of tutors on a demographic attribute. A gender
  preference is recorded on a circular, it is never used to exclude a tutor
  automatically, and the matching engine does not score on it.
- No opaque scoring. Every point in a match score has a written reason.
- No tracking of a minor's personal details beyond what a guardian entered.
