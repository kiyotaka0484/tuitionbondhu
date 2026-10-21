# Privacy

This document describes what TuitionBondhu collects, what is published, who
can see it, how long it is kept and how a person can get their data back.

It describes what the **software** does. The agency that runs the software on
your behalf is the controller of the data, and it must have its own privacy
notice for the people who use its portal.

---

## What is collected

### For everyone

| Data | Why | Where it lives |
| --- | --- | --- |
| Email address | To sign in and to send the verification and reset messages | `User.email` |
| Password | Only as an Argon2id hash. The plain text is never stored | `User.passwordHash` |
| Full name | To greet the person and to show it on a profile | `User.fullName` |
| Mobile number | Optional, so an agency can reach a tutor or a guardian about a placement | `User.phone` |
| Preferred language | English or Bangla, so the interface matches the person | `User.preferredLocale` |
| Account state | Whether the account is verified, active, suspended or deleted | `User.accountStatus` |
| Session records | The token hash, the expiry and the last time it was used | `Session` |
| One time tokens | The hashed reset and verification tokens and their expiry | `PasswordResetToken`, `EmailVerificationToken` |
| Consent records | Which notices were agreed to, and when | `ConsentRecord` |

### For tutors

| Data | Why |
| --- | --- |
| Institution, department, degree, year of study | So a guardian can judge the tutor's background |
| Experience, subjects, classes, curricula | To match the tutor to a circular |
| Preferred areas, maximum travel distance, availability | To match a location and a schedule |
| Expected salary | To check the fit against the offered salary |
| Languages, introduction, qualifications | For the profile a guardian reads |
| Profile photograph | Optional, and only shown if the tutor adds one |
| Verification state | An explicit decision by the agency, never a side effect of filling in a form |

**Not collected:** national identity numbers, student identity cards, scanned
certificates, a copy of a guardian's identity document, and the private
references a tutor may mention. There is no field for them and no upload
route.

### For guardians

| Data | Why |
| --- | --- |
| Relationship to the student and the number of students | To understand the request |
| Preferred areas | To suggest tutors nearby |
| Contact preferences | Whether a tutor may contact them, and when |
| Consent state | Whether they agreed to be contacted about a request |
| The tuition request itself | Curriculum, class, subjects, budget, area, schedule and details |

### For an agency

| Data | Why |
| --- | --- |
| The agency's name, logo, colours, description and contact details | To brand the public portal |
| The fee rules and their version | To calculate and disclose the media fee |
| The workflow switches | To decide whether a circular needs a review before publication |
| The staff and their permissions | To control who can do what |
| The audit log | To record what happened |

---

## What is published

A **published circular** is visible to anyone, with or without an account. It
contains:

- the title, the reference code, the curriculum, the class, the subjects,
- the number of students, the teaching mode,
- the division, the district and the locality,
- the schedule, the salary, the media fee disclosure,
- the preferred start date, the deadline and the special requirements.

A published circular **never** contains:

- a guardian's name, phone number, email address or profile id,
- the exact home address or the private location instructions,
- a student's name, school or class,
- an internal note.

The public tutor profile contains the tutor's name, their institution and
department, their subjects, classes, teaching modes, languages, introduction
and their verification state. It never contains a private reference, a
certificate image or an identity document.

---

## Who can see what

| Data | The person | Their agency | Another agency | The platform operator | The public |
| --- | --- | --- | --- | --- | --- |
| Own account details | Yes | Yes | No | Only in a privileged, audited operation | No |
| Own applications | Yes | Yes | No | Only in a privileged, audited operation | No |
| A published circular | Yes | Yes | No | Only in a privileged, audited operation | Yes |
| A draft circular | No | Yes | No | Only in a privileged, audited operation | No |
| A guardian's contact details | Yes | Yes, for a live request | No | Only in a privileged, audited operation | No |
| A tutor's contact details | Yes | Yes, for a live placement | No | Only in a privileged, audited operation | No |
| A media fee and its reference | Yes | Yes | No | Only in a privileged, audited operation | No |
| The audit log | No | Yes, own agency | No | Yes | No |

The platform operator's access is a deliberate, audited operation. It is not a
silent back door, and the audit log records the actor, the time and the reason.

---

## Retention

| Record | Kept for | Why |
| --- | --- | --- |
| Accounts | Until the person asks for the deletion and the review finishes | The account is the product |
| Tuition circulars | Until the agency deletes them | The agency owns its records |
| Applications and the status history | As long as the circular | The history explains a decision |
| Placements and media fees | As long as the agency keeps them | An obligation to account for a fee |
| The audit log | As long as the agency keeps it | Evidence of what happened |
| Sessions | Until they expire or are revoked | A live session |
| Password reset tokens | One hour | They are single use |
| Email verification tokens | 24 hours | They are single use |
| Expired sessions and revoked sessions | Purged by the housekeeping task | They have no use |
| Notifications | Until the person reads and clears them | The inbox |
| Data export requests | Until the download expires | The person asked for it |
| Abuse reports | Until they are resolved and the retention period ends | A safety record |

Expired and revoked sessions are removed by the `purgeExpiredSessions` helper.
Run it from a scheduled task:

```ts
import { purgeExpiredSessions } from "./modules/auth/session.js";
await purgeExpiredSessions();
```

---

## The rights of the person

The software provides the mechanisms; the agency performs the work.

### A copy of the data

```bash
POST /api/v1/tutor/export-request
```

The request is recorded as `DataExportRequest` with an expiry. The person can
ask the agency for the export, and the agency can generate it from the rows
that belong to them.

### Deletion

```bash
POST /api/v1/tutor/deletion-request
```

The request is recorded as `DataDeletionRequest` with the states `PENDING`,
then `IN_PROGRESS` and finally `COMPLETED` or `REJECTED`, with a review time
and a note.

A deletion never silently removes an operational record. A placement that was
confirmed, and the media fee that was charged, are kept, because the agency
has to be able to account for them. The personal fields are anonymised where
the law allows, and the record keeps the fact that it existed.

### Withdrawing consent

A consent record is written when a person agrees and carries a
`withdrawnAt` when they withdraw. A withdrawn contact consent stops the
system from passing the contact details on.

### Reporting and blocking

A person can report a circular, a tutor, a guardian, an agency or a user:

```bash
POST /api/v1/reports
```

The report enters the moderation queue, and the decision is recorded in the
audit log. An agency can also suspend a tutor, and a platform administrator
can suspend an account or an agency.

---

## Data minimisation

The product asks for a phone number because an agency has to call a tutor or a
guardian about a placement. It is optional in the account form, and it is
never published.

A student who is a minor has no account of their own: the guardian is the
account holder. The product does not ask a guardian to publish a student's
name, school or identity document, and it does not store identity documents at
all.

---

## Cookies

| Cookie | Purpose | Lifetime | HttpOnly |
| --- | --- | --- | --- |
| `tb_session` | Keeps the person signed in | `SESSION_TTL_HOURS` (7 days by default) | Yes |
| `tb_csrf` | Protects against cross-site requests | The same | No, so the browser can read it and send it back in a header |

There is no advertising cookie, no tracking cookie and no third party
analytics in the product.

---

## Breach handling

If a breach is suspected:

1. Revoke the sessions of the affected accounts (`Session.revokedAt`).
2. Rotate `SESSION_SECRET` and `TOKEN_PEPPER`, which invalidates every
   session and every outstanding one-time token.
3. Review the audit log for the affected tenant and for the platform.
4. Record what happened and notify the affected people as the law requires.

The audit log is the record used for this. It holds the actor, the time, the
action and the entity, and it does not contain a password, a token or a
contact detail.

---

## What the software does not do

- It does not sell or share personal data.
- It does not send advertising messages.
- It does not run a third party analytics script.
- It does not store a copy of a national identity document.
- It does not publish a guardian's contact details, a minor's details or a
  home address.
