/**
 * Removes the accounts and records that the audit and load test runs
 * created, so the demonstration dataset is back to its documented state.
 *
 * The deletes are ordered so the foreign keys are respected: the records
 * that point at a profile go first, then the profiles, then the accounts.
 */
import { Client } from "pg";

const c = new Client({ connectionString: "postgresql://tuitionbondhu@127.0.0.1:55432/tuitionbondhu" });
await c.connect();

const PATTERNS = [
  "e2e.%",
  "probe.%",
  "ratelimit.%",
  "spray.%",
  "invited.%",
  "load.%",
  "audit.%",
  "smoke.%",
  "escalate.%",
  "interface%",
  "no.such.person%",
  "unknown.%",
  "debug@%",
];

async function removeAccounts(like) {
  const { rows } = await c.query(`select id from "User" where ${like}`);
  const ids = rows.map((r) => r.id);
  if (ids.length === 0) return 0;
  const list = ids.map((_, i) => `$${i + 1}`).join(",");

  await c.query(
    `delete from "ApplicationStatusEvent" where "applicationId" in (select id from "TuitionApplication" where "tutorProfileId" in (select id from "TutorProfile" where "userId" in (${list})))`,
    ids,
  );
  await c.query(
    `delete from "TuitionApplication" where "tutorProfileId" in (select id from "TutorProfile" where "userId" in (${list}))`,
    ids,
  );
  await c.query(
    `delete from "TutorMatch" where "tutorProfileId" in (select id from "TutorProfile" where "userId" in (${list}))`,
    ids,
  );
  await c.query(
    `delete from "TutorReview" where "tutorProfileId" in (select id from "TutorProfile" where "userId" in (${list}))`,
    ids,
  );
  await c.query(
    `delete from "PlacementNote" where "placementId" in (select id from "Placement" where "tutorProfileId" in (select id from "TutorProfile" where "userId" in (${list})))`,
    ids,
  );
  await c.query(
    `delete from "AgencyFee" where "placementId" in (select id from "Placement" where "tutorProfileId" in (select id from "TutorProfile" where "userId" in (${list})))`,
    ids,
  );
  await c.query(
    `delete from "Placement" where "tutorProfileId" in (select id from "TutorProfile" where "userId" in (${list}))`,
    ids,
  );
  await c.query(
    `delete from "SavedCircular" where "userId" in (${list})`,
    ids,
  );
  // A circular keeps a reference to the account that created it, so those
  // rows have to go before the account.
  await c.query(
    `delete from "TuitionCircular" where "createdById" in (${list})`,
    ids,
  );
  await c.query(
    `delete from "TutorProfile" where "userId" in (${list})`,
    ids,
  );
  await c.query(
    `delete from "GuardianProfile" where "userId" in (${list})`,
    ids,
  );
  await c.query(
    `delete from "Session" where "userId" in (${list})`,
    ids,
  );
  await c.query(
    `delete from "Notification" where "userId" in (${list})`,
    ids,
  );
  await c.query(
    `delete from "DataExportRequest" where "userId" in (${list})`,
    ids,
  );
  await c.query(
    `delete from "DataDeletionRequest" where "userId" in (${list})`,
    ids,
  );
  await c.query(
    `delete from "TenantMembership" where "userId" in (${list})`,
    ids,
  );
  await c.query(`delete from "User" where id in (${list})`, ids);
  return ids.length;
}

let removed = 0;
for (const pattern of PATTERNS) {
  removed += await removeAccounts(`email LIKE '${pattern}'`);
}

// The records the audit runs left behind inside the demonstration agencies.
const probeTitles = [
  "Load probe%",
  "Runtime workflow%",
  "Persistence probe%",
  "Interface write probe%",
  "E2E%",
  "Smoke test circular%",
  "=cmd%",
  "<script>%",
];
for (const title of probeTitles) {
  await c.query(
    `delete from "ApplicationStatusEvent" where "applicationId" in (select id from "TuitionApplication" where "circularId" in (select id from "TuitionCircular" where title like $1))`,
    [title],
  );
  await c.query(
    `delete from "TuitionApplication" where "circularId" in (select id from "TuitionCircular" where title like $1)`,
    [title],
  );
  await c.query(
    `delete from "TutorMatch" where "circularId" in (select id from "TuitionCircular" where title like $1)`,
    [title],
  );
  await c.query(
    `delete from "PlacementNote" where "placementId" in (select id from "Placement" where "circularId" in (select id from "TuitionCircular" where title like $1))`,
    [title],
  );
  await c.query(
    `delete from "AgencyFee" where "placementId" in (select id from "Placement" where "circularId" in (select id from "TuitionCircular" where title like $1))`,
    [title],
  );
  await c.query(
    `delete from "Placement" where "circularId" in (select id from "TuitionCircular" where title like $1)`,
    [title],
  );
  await c.query(`delete from "TuitionCircular" where title like $1`, [title]);
}

// A placement without a circular is always left behind by a probe run.
await c.query(
  `delete from "PlacementNote" where "placementId" in (select id from "Placement" where "circularId" is null)`,
);
await c.query(`delete from "AgencyFee" where "placementId" in (select id from "Placement" where "circularId" is null)`);
await c.query(`delete from "Placement" where "circularId" is null`);

// The agency that the duplicate detection probe created.
await c.query(`delete from "TuitionCircular" where "tenantId" in (select id from "Tenant" where slug = 'debug-dup')`);
await c.query(`delete from "User" where "id" in (select "userId" from "TenantMembership" where "tenantId" in (select id from "Tenant" where slug = 'debug-dup'))`);
await c.query(`delete from "Tenant" where slug = 'debug-dup'`);

const totals = await c.query(`select
  (select count(*) from "TuitionCircular")::int c,
  (select count(*) from "User")::int u,
  (select count(*) from "Tenant")::int t,
  (select count(*) from "TuitionApplication")::int a,
  (select count(*) from "Placement")::int p,
  (select count(*) from "AgencyFee")::int f`);
console.log(`accounts removed: ${removed}`);
console.log(
  `dataset now: ${totals.rows[0].c} circulars, ${totals.rows[0].u} users, ${totals.rows[0].t} tenants, ${totals.rows[0].a} applications, ${totals.rows[0].p} placements, ${totals.rows[0].f} fees`,
);
await c.end();
