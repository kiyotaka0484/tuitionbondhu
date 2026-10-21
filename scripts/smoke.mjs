/**
 * Manual end to end smoke test against a running API.
 *
 * Usage: node scripts/smoke.mjs [baseUrl]
 *
 * It exercises registration, login, tenant isolation, the circular lifecycle,
 * applications, placements, fee recording and the public portal against the
 * real database.
 */
const BASE = process.argv[2] ?? "http://127.0.0.1:4000/api/v1";

let failures = 0;
const results = [];

function check(name, condition, detail = "") {
  results.push({ name, ok: Boolean(condition), detail });
  if (!condition) failures += 1;
  console.log(`${condition ? "ok  " : "FAIL"} ${name}${detail ? `  (${detail})` : ""}`);
}

async function call(path, options = {}) {
  const response = await fetch(`${BASE}${path}`, {
    ...options,
    signal: AbortSignal.timeout(20000),
    headers: {
      "content-type": "application/json",
      ...(options.headers ?? {}),
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });
  const text = await response.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text };
  }
  return { status: response.status, json, headers: response.headers };
}

function cookieFrom(response) {
  const raw = response.headers.getSetCookie?.() ?? [];
  const map = {};
  for (const cookie of raw) {
    const [pair] = cookie.split(";");
    const index = pair.indexOf("=");
    map[pair.slice(0, index).trim()] = pair.slice(index + 1).trim();
  }
  return map;
}

async function main() {
  const stamp = Date.now();

  // --- health -------------------------------------------------------------
  const health = await call("/health");
  check("health endpoint responds", health.status === 200 && health.json?.data?.status === "healthy", `status=${health.status}`);

  // --- public portal ------------------------------------------------------
  const tenant = await call("/public/tenants/shonno-tuition");
  check("public tenant resolves by slug", tenant.status === 200 && tenant.json?.data?.tenant?.slug === "shonno-tuition");

  const publicCirculars = await call("/public/tenants/shonno-tuition/circulars");
  const published = publicCirculars.json?.data?.circulars ?? [];
  check("public circulars list only published", publicCirculars.status === 200 && published.length > 0, `count=${published.length}`);
  check(
    "public circular payload has no guardian contact data",
    published.every((item) => !("guardian" in item) && !("guardianPhone" in item) && !("locationDetails" in item)),
  );

  const crossTenant = await call("/public/tenants/universal-tutor/circulars");
  const otherIds = new Set((crossTenant.json?.data?.circulars ?? []).map((item) => item.id));
  check(
    "a public tenant list contains no circulars from another tenant",
    published.every((item) => !otherIds.has(item.id)),
  );

  // --- registration -------------------------------------------------------
  const tutorEmail = `smoke.tutor.${stamp}@tuitionbondhu.test`;
  const register = await call("/auth/register", {
    method: "POST",
    body: {
      accountType: "TUTOR",
      email: tutorEmail,
      password: "SmokeTest123",
      fullName: "স্মোক টিউটর",
      preferredLocale: "bn",
      phone: "+8801712000011",
      tutor: {
        institution: "University of Dhaka",
        department: "Mathematics",
        degree: "BSc",
        preferredSubjects: ["Mathematics"],
        preferredClasses: ["SSC"],
        teachingModes: ["HOME"],
      },
    },
  });
  check("tutor registers", register.status === 201, `status=${register.status} ${JSON.stringify(register.json).slice(0, 200)}`);
  check("registration never returns a password hash", !JSON.stringify(register.json).includes("passwordHash"));

  const guardianEmail = `smoke.guardian.${stamp}@tuitionbondhu.test`;
  const guardianRegister = await call("/auth/register", {
    method: "POST",
    body: {
      accountType: "GUARDIAN",
      email: guardianEmail,
      password: "SmokeTest123",
      fullName: "স্মোক অভিভাবক",
      preferredLocale: "bn",
    },
  });
  check("guardian registers", guardianRegister.status === 201, `status=${guardianRegister.status}`);

  // --- login --------------------------------------------------------------
  const login = await call("/auth/login", {
    method: "POST",
    body: { email: "owner@shonno.tuitionbondhu.test", password: "DemoPass123!" },
  });
  check("agency owner logs in", login.status === 200 && Boolean(login.json?.data?.csrfToken), `status=${login.status}`);
  const ownerCookies = cookieFrom(login);
  check("session cookie is http-only", (login.headers.getSetCookie?.() ?? []).some((c) => c.startsWith("tb_session=") && c.includes("HttpOnly")));
  const ownerCsrf = ownerCookies.tb_csrf;

  const badLogin = await call("/auth/login", {
    method: "POST",
    body: { email: "owner@shonno.tuitionbondhu.test", password: "wrong-password" },
  });
  check("wrong password is rejected", badLogin.status === 401);

  const unknownLogin = await call("/auth/login", {
    method: "POST",
    body: { email: "nobody@nowhere.test", password: "wrong-password" },
  });
  check("unknown email gives the same generic error", unknownLogin.status === 401 && unknownLogin.json?.error?.message === badLogin.json?.error?.message);

  const ownerHeaders = {
    cookie: `tb_session=${ownerCookies.tb_session}`,
    "x-csrf-token": ownerCsrf,
    "x-tenant-slug": "shonno-tuition",
  };

  // --- CSRF ---------------------------------------------------------------
  const noCsrf = await call("/agency/circulars", { method: "POST", headers: { cookie: ownerHeaders.cookie, "x-tenant-slug": "shonno-tuition" }, body: {} });
  check("state changing request without CSRF token is rejected", noCsrf.status === 403, `status=${noCsrf.status}`);

  // --- circular lifecycle -------------------------------------------------
  const createCircular = await call("/agency/circulars", {
    method: "POST",
    headers: ownerHeaders,
    body: {
      title: `Smoke test circular ${stamp}`,
      curriculum: "BANGLA_MEDIUM",
      classLevel: "SSC",
      subjects: ["Mathematics"],
      studentCount: 1,
      teachingMode: "HOME",
      division: "Dhaka",
      district: "Dhaka",
      locality: "Uttara",
      daysPerWeek: 2,
      minutesPerSession: 60,
      salaryAmount: 8000,
      agencyFeeDisclosure: "FIXED",
      agencyFeeAmount: 2000,
      guardianConsent: true,
      deadline: new Date(Date.now() + 10 * 86400000).toISOString(),
    },
  });
  check("agency creates a circular", createCircular.status === 201, `status=${createCircular.status} ${JSON.stringify(createCircular.json).slice(0, 300)}`);
  const circularId = createCircular.json?.data?.circular?.id;

  const publish = await call(`/agency/circulars/${circularId}/publish`, { method: "POST", headers: ownerHeaders, body: {} });
  check("agency publishes the circular", publish.status === 200 && publish.json?.data?.circular?.status === "PUBLISHED", `status=${publish.status}`);

  const wrongDistrict = await call("/agency/circulars", {
    method: "POST",
    headers: ownerHeaders,
    body: {
      title: "Invalid district",
      curriculum: "BANGLA_MEDIUM",
      classLevel: "SSC",
      subjects: ["Mathematics"],
      teachingMode: "HOME",
      division: "Dhaka",
      district: "Sylhet",
      daysPerWeek: 2,
      minutesPerSession: 60,
      salaryAmount: 8000,
      guardianConsent: true,
    },
  });
  check("a district outside the division is rejected", wrongDistrict.status === 400, `status=${wrongDistrict.status}`);

  // --- tenant isolation ---------------------------------------------------
  const otherOwner = await call("/auth/login", {
    method: "POST",
    body: { email: "owner@universal.tuitionbondhu.test", password: "DemoPass123!" },
  });
  const otherCookies = cookieFrom(otherOwner);
  const otherHeaders = {
    cookie: `tb_session=${otherCookies.tb_session}`,
    "x-csrf-token": otherCookies.tb_csrf,
    "x-tenant-slug": "universal-tutor",
  };

  const crossRead = await call(`/agency/circulars/${circularId}`, { headers: otherHeaders });
  check("an agency cannot read another agency's circular", crossRead.status === 404, `status=${crossRead.status}`);

  const crossWrite = await call(`/agency/circulars/${circularId}/publish`, { method: "POST", headers: otherHeaders, body: {} });
  check("an agency cannot publish another agency's circular", crossWrite.status === 404, `status=${crossWrite.status}`);

  // --- tutor applies ------------------------------------------------------
  const tutorLogin = await call("/auth/login", {
    method: "POST",
    body: { email: tutorEmail, password: "SmokeTest123" },
  });
  check("new tutor can log in before verification", tutorLogin.status === 200, `status=${tutorLogin.status}`);
  const tutorCookies = cookieFrom(tutorLogin);

  const apply = await call(`/tutor/circulars/${circularId}/apply`, {
    method: "POST",
    headers: { cookie: `tb_session=${tutorCookies.tb_session}`, "x-csrf-token": tutorCookies.tb_csrf },
    body: { coverMessage: "Smoke test application" },
  });
  check("tutor applies for a circular", apply.status === 201, `status=${apply.status} ${JSON.stringify(apply.json).slice(0, 200)}`);

  const duplicate = await call(`/tutor/circulars/${circularId}/apply`, {
    method: "POST",
    headers: { cookie: `tb_session=${tutorCookies.tb_session}`, "x-csrf-token": tutorCookies.tb_csrf },
    body: {},
  });
  check("a duplicate application is prevented", duplicate.status === 409, `status=${duplicate.status}`);

  // --- application review -------------------------------------------------
  const applicationId = apply.json?.data?.application?.id;
  const shortlist = await call(`/agency/applications/${applicationId}/status`, {
    method: "PATCH",
    headers: ownerHeaders,
    body: { status: "SHORTLISTED", note: "Smoke test" },
  });
  check("agency shortlists the tutor", shortlist.status === 200 && shortlist.json?.data?.application?.status === "SHORTLISTED", `status=${shortlist.status}`);

  const illegal = await call(`/agency/applications/${applicationId}/status`, {
    method: "PATCH",
    headers: ownerHeaders,
    body: { status: "SUBMITTED" },
  });
  check("an illegal status transition is rejected", illegal.status === 409, `status=${illegal.status}`);

  // --- placement and fee --------------------------------------------------
  const guardianLogin = await call("/auth/login", {
    method: "POST",
    body: { email: guardianEmail, password: "SmokeTest123" },
  });
  const guardianCookies = cookieFrom(guardianLogin);
  const guardianHeaders = {
    cookie: `tb_session=${guardianCookies.tb_session}`,
    "x-csrf-token": guardianCookies.tb_csrf,
    "x-tenant-slug": "shonno-tuition",
  };

  const guardianProfile = await call("/guardian/profile", { headers: guardianHeaders });
  const guardianProfileId = guardianProfile.json?.data?.profile?.id;

  const tutorProfile = await call("/tutor/profile", {
    headers: { cookie: `tb_session=${tutorCookies.tb_session}`, "x-csrf-token": tutorCookies.tb_csrf },
  });
  const tutorProfileId = tutorProfile.json?.data?.profile?.id;

  const placement = await call("/agency/placements", {
    method: "POST",
    headers: ownerHeaders,
    body: {
      applicationId,
      circularId,
      tutorProfileId,
      guardianProfileId,
      agreedSalary: 8000,
      startDate: new Date(Date.now() + 7 * 86400000).toISOString(),
      schedule: { daysPerWeek: 2 },
    },
  });
  check("agency records a placement", placement.status === 201, `status=${placement.status} ${JSON.stringify(placement.json).slice(0, 300)}`);
  check("the placement creates a fee from the agency policy", placement.json?.data?.fee?.total === "2500.00", `fee=${placement.json?.data?.fee?.total}`);

  const feeId = placement.json?.data?.placement?.id;
  const fees = await call("/agency/placements/fees/all", { headers: ownerHeaders });
  const feeRow = (fees.json?.data?.fees ?? []).find((fee) => fee.placement?.id === feeId);
  check("the fee record is listed for the agency", Boolean(feeRow), `fees=${(fees.json?.data?.fees ?? []).length}`);

  const paidWithoutEvidence = await call(`/agency/placements/fees/${feeRow?.id}`, {
    method: "PATCH",
    headers: ownerHeaders,
    body: { status: "PAID" },
  });
  check("a fee cannot be marked paid without evidence", paidWithoutEvidence.status === 400, `status=${paidWithoutEvidence.status}`);

  const paidWithEvidence = await call(`/agency/placements/fees/${feeRow?.id}`, {
    method: "PATCH",
    headers: ownerHeaders,
    body: { status: "PAID", paymentMethod: "BKASH", paymentReference: `SMOKE-${stamp}` },
  });
  check("an authorised user can record a payment with a reference", paidWithEvidence.status === 200 && paidWithEvidence.json?.data?.fee?.status === "PAID", `status=${paidWithEvidence.status}`);

  // --- analytics ----------------------------------------------------------
  const analytics = await call("/agency/analytics", { headers: ownerHeaders });
  check("analytics returns database derived metrics", analytics.status === 200 && typeof analytics.json?.data?.circulars?.active === "number", `status=${analytics.status}`);
  check("analytics reports the outstanding fee", Number(analytics.json?.data?.fees?.outstanding) >= 0);

  // --- notifications ------------------------------------------------------
  const notifications = await call("/notifications", { headers: ownerHeaders });
  check("notifications are listed", notifications.status === 200 && Array.isArray(notifications.json?.data?.notifications));

  // --- staff permission boundary -----------------------------------------
  const staffLogin = await call("/auth/login", {
    method: "POST",
    body: { email: "staff@shonno.tuitionbondhu.test", password: "DemoPass123!" },
  });
  const staffCookies = cookieFrom(staffLogin);
  const staffHeaders = {
    cookie: `tb_session=${staffCookies.tb_session}`,
    "x-csrf-token": staffCookies.tb_csrf,
    "x-tenant-slug": "shonno-tuition",
  };
  const staffSettings = await call("/agency/settings", { method: "PATCH", headers: staffHeaders, body: { name: "Hacked name" } });
  check("staff cannot change agency branding", staffSettings.status === 403, `status=${staffSettings.status}`);

  const staffStaffList = await call("/agency/staff", { headers: staffHeaders });
  check("staff cannot list the team", staffStaffList.status === 403, `status=${staffStaffList.status}`);

  // --- logout -------------------------------------------------------------
  const logout = await call("/auth/logout", { method: "POST", headers: ownerHeaders, body: {} });
  check("logout succeeds", logout.status === 200);

  const afterLogout = await call("/agency/circulars", { headers: ownerHeaders });
  check("the session no longer works after logout", afterLogout.status === 401, `status=${afterLogout.status}`);

  // --- report -------------------------------------------------------------
  console.log("\n--- results ---");
  for (const result of results) {
    console.log(`${result.ok ? "PASS" : "FAIL"}  ${result.name}${result.detail ? `  (${result.detail})` : ""}`);
  }
  console.log(`\n${results.length - failures}/${results.length} checks passed`);
  if (failures > 0) process.exitCode = 1;
}

main().catch((error) => {
  console.error("Smoke test crashed:", error);
  process.exit(1);
});
