import { chromium } from "@playwright/test";
import { PrismaClient } from "@prisma/client";

const API = process.argv[2] ?? "http://127.0.0.1:4000/api/v1";
const WEB = process.argv[3] ?? "http://127.0.0.1:5173";
const prisma = new PrismaClient();
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  :: ${detail}` : ""}`);
}

async function api(path, { method = "GET", body, cookie, csrf, tenant } = {}) {
  const headers = { accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (csrf) headers["x-csrf-token"] = csrf;
  if (tenant) headers["x-tenant-slug"] = tenant;
  if (cookie) headers.cookie = cookie;
  const res = await fetch(`${API}${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text.slice(0, 200) };
  }
  return { status: res.status, json, setCookie: res.headers.getSetCookie?.() ?? [] };
}

async function login(email, password = "DemoPass123!") {
  const res = await api("/auth/login", { method: "POST", body: { email, password } });
  const jar = {};
  for (const c of res.setCookie) {
    const [pair] = c.split(";");
    const i = pair.indexOf("=");
    jar[pair.slice(0, i).trim()] = pair.slice(i + 1).trim();
  }
  return { jar, csrf: res.json?.data?.csrfToken };
}

// ---------------------------------------------------------------------------
console.log("\n=== A. Persistence (no in-memory shortcuts) ===");
const owner = await login("owner@shonno.tuitionbondhu.test");
const cookie = `tb_session=${owner.jar.tb_session}`;

const title = `Persistence probe ${Date.now()}`;
const created = await api("/agency/circulars", {
  method: "POST",
  cookie,
  csrf: owner.csrf,
  tenant: "shonno-tuition",
  body: {
    title,
    curriculum: "BANGLA_MEDIUM",
    classLevel: "SSC",
    subjects: ["Mathematics"],
    teachingMode: "HOME",
    division: "Dhaka",
    district: "Dhaka",
    daysPerWeek: 2,
    minutesPerSession: 60,
    salaryAmount: 7000,
    guardianConsent: true,
  },
});
check("A1 a circular is written through the API", created.status === 201, `status=${created.status}`);
const circularId = created.json?.data?.circular?.id;

const inDatabase = await prisma.tuitionCircular.findUnique({ where: { id: circularId } });
check("A2 the circular is in the database, not in memory", inDatabase?.title === title);

const readBack = await api(`/agency/circulars/${circularId}`, {
  cookie,
  tenant: "shonno-tuition",
});
check("A3 the circular is read back from the database", readBack.json?.data?.circular?.title === title);

const publicRead = await api(`/public/circulars/${circularId}`);
check(
  "A4 a draft circular is not on the public portal",
  publicRead.status === 404,
  `status=${publicRead.status}`,
);

// A tutor application must be persisted too. The circular has to be
// published first, because a draft does not accept applications.
const published = await api(`/agency/circulars/${circularId}/publish`, {
  method: "POST",
  cookie,
  csrf: owner.csrf,
  tenant: "shonno-tuition",
  body: {},
});
check("A5a the circular is published", published.status === 200, `status=${published.status}`);

const tutor = await login("tutor.nusrat@tuitionbondhu.test");
const apply = await api(`/tutor/circulars/${circularId}/apply`, {
  method: "POST",
  cookie: `tb_session=${tutor.jar.tb_session}`,
  csrf: tutor.csrf,
  body: { coverMessage: "Persistence probe" },
});
check("A5 an application is written through the API", apply.status === 201, `status=${apply.status}`);
const applicationId = apply.json?.data?.application?.id;
const applicationRow = await prisma.tuitionApplication.findUnique({ where: { id: applicationId } });
check("A6 the application is in the database", applicationRow?.coverMessage === "Persistence probe");

// A status change must be persisted.
const shortlisted = await api(`/agency/applications/${applicationId}/status`, {
  method: "PATCH",
  cookie,
  csrf: owner.csrf,
  tenant: "shonno-tuition",
  body: { status: "SHORTLISTED", note: "probe" },
});
check("A7 the status change is accepted", shortlisted.status === 200);
const events = await prisma.applicationStatusEvent.count({ where: { applicationId } });
check("A8 the status history is written to the database", events >= 1, `events=${events}`);

// ---------------------------------------------------------------------------
console.log("\n=== B. Rate limiting ===");
// The authentication limiter is keyed by the address AND the submitted
// email address, so the same account is protected.
const sprayEmail = `ratelimit.probe.${Date.now()}@t.test`;
let limited = 0;
let attempts = 0;
for (let i = 0; i < 20; i += 1) {
  attempts += 1;
  const res = await api("/auth/login", {
    method: "POST",
    body: { email: sprayEmail, password: "WrongPass123!" },
  });
  if (res.status === 429) {
    limited += 1;
    break;
  }
}
check("B1 repeated failed sign-ins for one account are rate limited", limited > 0, `after ${attempts} attempts`);

const ordinary = await api("/health");
check("B2 the general limiter leaves ordinary traffic alone", ordinary.status === 200, `status=${ordinary.status}`);

// A spray across many accounts is still capped by the general limiter.
// The spray is deliberately run last, because it exhausts the general
// budget for this address and would otherwise throttle the later checks.
const sprayResult = { refused: 0, total: 0 };

async function runSpray() {
  const spray = await Promise.all(
    Array.from({ length: 320 }, () =>
      api("/auth/login", {
        method: "POST",
        body: { email: `spray.${Math.random().toString(36).slice(2)}@t.test`, password: "WrongPass123!" },
      }),
    ),
  );
  sprayResult.refused = spray.filter((r) => r.status === 429).length;
  sprayResult.total = spray.length;
}

// ---------------------------------------------------------------------------
console.log("\n=== C. The demo data is complete and consistent ===");
const [agencies, tutors, guardians, circulars, applications, placements, fees, notifications, reports] =
  await Promise.all([
    prisma.tenant.count({ where: { status: "ACTIVE", NOT: { slug: "platform" } } }),
    prisma.tutorProfile.count(),
    prisma.guardianProfile.count(),
    prisma.tuitionCircular.count(),
    prisma.tuitionApplication.count(),
    prisma.placement.count(),
    prisma.agencyFee.count(),
    prisma.notification.count(),
    prisma.abuseReport.count(),
  ]);
check("C1 at least two independent agencies are seeded", agencies >= 2, `agencies=${agencies}`);
check("C2 tutors are seeded", tutors >= 5, `tutors=${tutors}`);
check("C3 guardians are seeded", guardians >= 3, `guardians=${guardians}`);
check("C4 circulars in several states are seeded", circulars >= 10, `circulars=${circulars}`);
check("C5 applications are seeded", applications >= 8, `applications=${applications}`);
check("C6 placements are seeded", placements >= 2, `placements=${placements}`);
check("C7 media fees are seeded", fees >= 2, `fees=${fees}`);
check("C8 notifications are seeded", notifications >= 1, `notifications=${notifications}`);
check("C9 a moderation example is seeded", reports >= 1, `reports=${reports}`);

const divisions = await prisma.tuitionCircular.findMany({ select: { division: true } });
const distinctDivisions = new Set(divisions.map((c) => c.division));
check("C10 the demo data covers several divisions", distinctDivisions.size >= 3, [...distinctDivisions].join(", "));

const statuses = await prisma.tuitionCircular.groupBy({ by: ["status"] });
check(
  "C11 circulars exist in several workflow states",
  statuses.length >= 4,
  statuses.map((s) => s.status).join(", "),
);

const badMoney = await prisma.agencyFee.findMany({ where: { amount: { lt: 0 } } });
check("C12 no fee has a negative amount", badMoney.length === 0);

const orphanApplications = await prisma.tuitionApplication.count({
  where: { circular: { tenantId: { not: undefined } } },
});
void orphanApplications;

// Every seeded placement must belong to the same tenant as its circular.
const mixedPlacements = await prisma.$queryRaw`
  SELECT COUNT(*)::int AS n FROM "Placement" p
  JOIN "TuitionCircular" c ON c.id = p."circularId"
  WHERE c."tenantId" <> p."tenantId"`;
check("C13 no placement crosses a tenant boundary", mixedPlacements[0].n === 0, `count=${mixedPlacements[0].n}`);

const mixedFees = await prisma.$queryRaw`
  SELECT COUNT(*)::int AS n FROM "AgencyFee" f
  JOIN "Placement" p ON p.id = f."placementId"
  WHERE p."tenantId" <> f."tenantId"`;
check("C14 no fee crosses a tenant boundary", mixedFees[0].n === 0, `count=${mixedFees[0].n}`);

// ---------------------------------------------------------------------------
console.log("\n=== D. No control is fake (the interface really calls the API) ===");
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();

const calls = [];
page.on("request", (request) => {
  if (request.url().includes("/api/v1/")) {
    calls.push(`${request.method()} ${request.url().split("/api/v1")[1]}`);
  }
});

await page.goto(`${WEB}/login`, { waitUntil: "networkidle" });
await page.getByLabel("Email address").fill("owner@shonno.tuitionbondhu.test");
await page.getByLabel("Password", { exact: true }).fill("DemoPass123!");
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL(/\/workspace/, { timeout: 20000 });

const workspacePages = [
  "/workspace/agency",
  "/workspace/agency/circulars",
  "/workspace/agency/applications",
  "/workspace/agency/placements",
  "/workspace/agency/fees",
  "/workspace/agency/tutors",
  "/workspace/agency/guardians",
  "/workspace/agency/requests",
  "/workspace/agency/staff",
  "/workspace/agency/branding",
  "/workspace/agency/analytics",
  "/workspace/agency/moderation",
  "/workspace/agency/audit",
  "/workspace/notifications",
  "/workspace/settings",
];
for (const route of workspacePages) {
  calls.length = 0;
  await page.goto(`${WEB}${route}`, { waitUntil: "networkidle" });
  const body = await page.locator("body").innerText();
  check(
    `D ${route} loads its data from the API`,
    calls.length > 0 && body.length > 80,
    `apiCalls=${calls.length} chars=${body.length}`,
  );
}

// A write from the interface must reach the database.
const before = await prisma.tuitionCircular.count({ where: { title: { startsWith: "Interface write probe" } } });
await page.goto(`${WEB}/workspace/agency/circulars/new`, { waitUntil: "networkidle" });
await page.getByLabel("Title of the circular").fill(`Interface write probe ${Date.now()}`);
await page.getByLabel("Class or level").fill("SSC");
await page.getByLabel("Subjects").fill("Mathematics");
await page.getByLabel("Monthly salary (BDT)").fill("6000");
await page.getByRole("button", { name: "Save", exact: true }).click();
await page.waitForTimeout(2500);
const after = await prisma.tuitionCircular.count({ where: { title: { startsWith: "Interface write probe" } } });
check("D16 a circular created in the interface reaches the database", after > before, `before=${before} after=${after}`);

// The agency switcher must really switch the tenant.
await page.goto(`${WEB}/workspace/agency/circulars`, { waitUntil: "networkidle" });
const shonnoCount = await page.locator('[data-testid="circular-row"]').count();
await page.goto(`${WEB}/agency/universal-tutor/circulars`, { waitUntil: "networkidle" });
await page.waitForTimeout(800);
const universalCount = await page.locator('[data-testid="circular-row"]').count();
check("D17 the two agencies show different circular lists", shonnoCount !== universalCount, `shonno=${shonnoCount} universal=${universalCount}`);

await browser.close();
await prisma.$disconnect();

// The spray runs last because it exhausts the general rate limit budget.
await runSpray();
check(
  "E1 a spray across many accounts is capped by the general limiter",
  sprayResult.refused > 0,
  `${sprayResult.refused} of ${sprayResult.total} refused with 429`,
);

console.log(`\n=== PERSISTENCE AND INTEGRITY: ${results.filter((r) => r.ok).length}/${results.length} passed ===`);
const failed = results.filter((r) => !r.ok);
if (failed.length) {
  console.log("FAILURES:");
  for (const f of failed) console.log(`  - ${f.name} :: ${f.detail}`);
  process.exitCode = 1;
}
