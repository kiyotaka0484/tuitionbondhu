# Known limitations

What is deliberately not finished, and what a buyer should know before they
buy. Nothing in this list is a crash or a broken workflow: every part of the
product that is listed as working has been exercised by the automated tests.

---

## 1. Features that are designed but not wired to a provider

| Area | What exists | What is missing |
| --- | --- | --- |
| File uploads | The `UploadedAsset` model, the storage directory, the size limit setting | The upload route, the image resizing and the delivery of the file. A tenant logo and a tutor photo are therefore set by a URL today, not by an upload. |
| SMS | The `NotificationChannel` value and the delivery record | An SMS provider integration. The interface only sends in-app notifications and, when configured, email. |
| WhatsApp | — | Nothing. There is no WhatsApp integration and the product never claims a message was sent on one. |
| Push notifications | — | Nothing. |
| Payment gateways | The `PaymentMethod` value holds bKash, Nagad, Rocket, bank transfer and card as the *declared* method of a manually recorded payment | No gateway integration. Nothing in the product confirms a transaction with a provider, and the interface says so in the fee screen. |

## 2. Custom domains

The tenant row holds a `customDomain` and a `domainVerifiedAt`, and the
platform administrator can set the domain. The reverse proxy configuration and
the certificate are the deployment's work. `CUSTOM_DOMAINS_ENABLED` is off by
default, so a half finished setup never sends a visitor to the wrong agency.

The product does not issue a certificate and does not verify that a domain
really points at the installation. That verification is recorded manually.

## 3. Moderation and fraud

- Duplicate circular detection compares the commercial content of two
  circulars. It is a similarity rule, not proof of fraud.
- The suspicious activity model and the deterministic flags exist, but only
  the report queue and the account and agency suspension workflows are
  connected to the interface.
- There is no automatic content moderation of a tutor's introduction or of a
  message. A human reads the report queue.
- Verification is an agency's decision. The system never claims that a tutor
  is trustworthy; it records that an agency marked the profile as verified.

## 4. Second factor authentication

There is no multi-factor authentication. The product has a strong password
policy, rate limiting, session revocation, account suspension and a full
audit trail. A deployment that needs a second factor should put an
identity-aware proxy in front of the sign-in route.

## 5. Email

- With `EMAIL_PROVIDER=log` the verification and reset links are written to
  the log and returned in the development response. The production
  configuration refuses to start with that provider.
- There is no bounce handling, no unsubscribe link and no mailing list. The
  product sends transactional messages only.

## 6. Reporting and analytics

- The dashboard covers the last 30, 90 or 180 days and the circulars,
  applications, placements and fees. There is no cohort, retention or
  revenue-recognition reporting.
- The trend charts are simple monthly counts drawn with plain elements. The
  Recharts dependency is installed and available, but the shipped charts are
  the lightweight ones.
- There is no scheduled report and no email digest.

## 7. Search

- The circular search uses a case-insensitive pattern match on the title, the
  reference code, the locality, the district and the subjects. It is not a
  full text index, and Bangla is matched by the same pattern, not with a
  Bengali stemmer.
- The tutor directory filters by name, institution and subject. There is no
  geo-search, no distance calculation and no full profile search.

## 8. Matching

- The engine is deterministic and explainable, and every point has a reason.
- It is a rules engine, not a model. It does not learn from outcomes, it does
  not rank by past success and it does not personalise.
- A gender preference on a circular is recorded and disclosed, and it is not a
  scoring factor.

## 9. Workflow

- A circular is published by one person. There is no two-person approval and
  no scheduled publication.
- A placement moves through a fixed set of states. There is no partial
  placement, a shared tuition or a trial period.
- There is no contract or document generation. The confirmation details are
  free text.

## 10. Integrations

There are none beyond the optional SMTP provider. No Google or Microsoft sign
in, no payment gateway, no SMS, no WhatsApp, no webhook and no third party
calendar.

## 11. Internationalisation

- The interface is complete in English and Bangla.
- A Bangla subject or a place name entered by a user is never translated
  automatically.
- The English interface uses Latin digits and the Bangla interface uses Bangla
  digits, because the `en-BD` locale maps to the Bangla numbering system in
  CLDR.
- A third language would need a new dictionary. The dictionaries are typed
  against each other, so a missing key is a build error rather than a blank
  label.

## 12. Operational

- There is no built in scheduler. The housekeeping tasks (purging expired
  sessions, expiring overdue circulars) are functions that a cron job or a
  scheduled task has to call.
- There is no metrics endpoint. The health endpoint returns the database
  state and the record counts.
- The audit log is append-only in the application, but the database user can
  still change it. Protect it with a restricted role or ship it elsewhere.
- There is no multi-region support and no read replica configuration.

## 13. Testing

- The end-to-end suite needs the Playwright browser, which is downloaded with
  `npm run test:e2e:install`. It was executed on Chromium on Windows; it has
  not been executed on Firefox or WebKit, and it has not been executed on
  Linux or macOS in this build.
- The API tests and the end-to-end tests use a real PostgreSQL. The test
  database is `tuitionbondhu_test`; it is truncated between the tests and is
  never the development database.
- The tests were not executed against the Docker Compose stack, because no
  container runtime was available in the build environment. The build and the
  migrations were executed directly with Node.js and PostgreSQL, and the
  container was verified by running the Dockerfile's build stage and its
  runtime layout from the same file list (see `TASKS.md`). The image itself
  has never been built by Docker.
- The load was not tested with a large data set. The queries carry the right
  indexes, but there is no performance report. A bounded load test measured
  442 to 499 requests a second with a p99 of 152 ms on a single instance; see
  `DEPLOYMENT.md`.
- The general rate limiter allows 300 requests a minute for each client
  address. Behind a proxy every visitor has their own address, so this is
  harmless for a public site. It is a shared budget for an installation where
  many users share one address, for example a school behind a single public
  address. `RATE_LIMIT_MAX` raises it.
- Six audit probe scripts live in `scripts/` (`audit-security`,
  `audit-production-browser`, `audit-frontend`, `audit-persistence`,
  `audit-workflows`, `audit-static`). They run against a live server and a
  live browser and are the quickest way to re-check a change.

## 14. Small inconsistencies that are not bugs

- The data export and data deletion requests live under `/api/v1/tutor/...`.
  They work for any signed-in person, including a guardian, but the path says
  "tutor". Moving them to a shared `/api/v1/privacy/...` path would be
  clearer.
- A signed-in person who is not a tutor, a guardian or an agency member sees
  the workspace home with an explanation rather than an error.
- The `locationDetails` field of a circular is the private location
  instruction. It is stored and shown to the agency and never published, but
  the column name does not say "private".

## 14. Known gaps that were found by the tests

These were real defects, found by the automated suite, and are fixed. They are
listed in `TASKS.md` so that a future change does not reintroduce them.

## 15. What the product deliberately does not do

- It does not decide whether a tutor is good. It helps an agency decide, and
  it records the decision.
- It does not take a fee automatically.
- It does not publish a guardian's contact details or a minor's information.
- It does not store identity documents.
