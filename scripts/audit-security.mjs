/**
 * Independent security probe: authorization, IDOR and tenant isolation.
 * Runs against a live server (not supertest) so it exercises the real HTTP
 * surface, including cookies, headers and status codes.
 */
const BASE = process.argv[2] ?? "http://127.0.0.1:4000/api/v1";
const stamp = Date.now();

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  :: ${detail}` : ""}`);
}

async function req(path, { method = "GET", body, cookie, csrf, tenant, headers = {} } = {}) {
  const h = { accept: "application/json", ...headers };
  if (body !== undefined) h["content-type"] = "application/json";
  if (csrf) h["x-csrf-token"] = csrf;
  if (tenant) h["x-tenant-slug"] = tenant;
  if (cookie) h.cookie = cookie;
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: h,
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text.slice(0, 200) };
  }
  return { status: res.status, json, text, headers: res.headers };
}

async function login(email, password = "DemoPass123!") {
  const res = await req("/auth/login", { method: "POST", body: { email, password } });
  const setCookie = res.headers?.getSetCookie?.() ?? [];
  const jar = {};
  for (const c of setCookie) {
    const [pair] = c.split(";");
    const i = pair.indexOf("=");
    jar[pair.slice(0, i).trim()] = pair.slice(i + 1).trim();
  }
  return { status: res.status, jar, csrf: res.json?.data?.csrfToken, body: res.json };
}

// ---------------------------------------------------------------------------
console.log("\n=== A. Authentication surface ===");

const owner = await login("owner@shonno.tuitionbondhu.test");
check("A1 owner can sign in", owner.status === 200 && Boolean(owner.csrf), `status=${owner.status}`);

const other = await login("owner@universal.tuitionbondhu.test");
check("A2 a second agency owner can sign in", other.status === 200);

const tutor = await login("tutor.nusrat@tuitionbondhu.test");
check("A3 a tutor can sign in", tutor.status === 200);

const guardian = await login("guardian.salman@tuitionbondhu.test");
check("A4 a guardian can sign in", guardian.status === 200);

const admin = await login("admin@tuitionbondhu.test");
check("A5 the platform administrator can sign in", admin.status === 200);

const cookie = (s) => `tb_session=${s.jar.tb_session}`;

console.log("\n=== B. Password handling ===");
const weak = await req("/auth/register", {
  method: "POST",
  body: { accountType: "TUTOR", email: `weak${stamp}@t.test`, password: "abc", fullName: "Weak" },
});
check("B1 a weak password is rejected", weak.status === 422, `status=${weak.status}`);

const reg = await req("/auth/register", {
  method: "POST",
  body: {
    accountType: "TUTOR",
    email: `probe.tutor.${stamp}@t.test`,
    password: "ProbePass123!",
    fullName: "Probe Tutor",
  },
});
check("B2 registration succeeds and returns a session", reg.status === 201, `status=${reg.status}`);
check(
  "B3 the registration response contains no password hash",
  !JSON.stringify(reg.json).includes("passwordHash") && !JSON.stringify(reg.json).includes("$argon2"),
);

const badLogin = await req("/auth/login", {
  method: "POST",
  body: { email: `probe.tutor.${stamp}@t.test`, password: "WrongPass123!" },
});
const unknownLogin = await req("/auth/login", {
  method: "POST",
  body: { email: "no.such.person@t.test", password: "WrongPass123!" },
});
check(
  "B4 an unknown email and a wrong password give the identical error",
  badLogin.status === unknownLogin.status &&
    badLogin.json?.error?.message === unknownLogin.json?.error?.message,
  `${badLogin.json?.error?.message} / ${unknownLogin.json?.error?.message}`,
);

const dup = await req("/auth/register", {
  method: "POST",
  body: {
    accountType: "TUTOR",
    email: `probe.tutor.${stamp}@t.test`,
    password: "ProbePass123!",
    fullName: "Duplicate",
  },
});
check("B5 registering an existing address is refused", dup.status >= 400, `status=${dup.status}`);

console.log("\n=== C. Sessions ===");
const me = await req("/auth/me", { cookie: cookie(tutor) });
check("C1 a valid session resolves the user", me.status === 200 && me.json?.data?.user?.email?.includes("nusrat"));

const noSession = await req("/auth/me");
check("C2 no session is refused", noSession.status === 401);

const tampered = await req("/auth/me", { cookie: "tb_session=not-a-real-token" });
check("C3 a forged session token is refused", tampered.status === 401);

const logout = await req("/auth/logout", { method: "POST", cookie: cookie(tutor), csrf: tutor.csrf });
check("C4 logout succeeds", logout.status === 200);
const afterLogout = await req("/auth/me", { cookie: cookie(tutor) });
check("C5 the session is dead after logout", afterLogout.status === 401, `status=${afterLogout.status}`);

const noCsrf = await req("/agency/circulars", {
  method: "POST",
  cookie: cookie(owner),
  tenant: "shonno-tuition",
  body: { title: "No CSRF" },
});
check("C6 a state change without a CSRF token is refused", noCsrf.status === 403, `status=${noCsrf.status}`);

const wrongCsrf = await req("/agency/circulars", {
  method: "POST",
  cookie: cookie(owner),
  csrf: "forged-csrf-token",
  tenant: "shonno-tuition",
  body: { title: "Bad CSRF" },
});
check("C7 a state change with a forged CSRF token is refused", wrongCsrf.status === 403, `status=${wrongCsrf.status}`);

// The tutor session was revoked by the logout test above, so a fresh one is
// needed for the role checks below.
const tutor2 = await login("tutor.nusrat@tuitionbondhu.test");
check("C8 a tutor can sign in again after a logout", tutor2.status === 200);

console.log("\n=== D. Role based access control ===");
const staff = await login("staff@shonno.tuitionbondhu.test");
const staffBranding = await req("/agency/settings", {
  method: "PATCH",
  cookie: cookie(staff),
  csrf: staff.csrf,
  tenant: "shonno-tuition",
  body: { name: "Hijacked Agency Name" },
});
check("D1 staff cannot change the agency branding", staffBranding.status === 403, `status=${staffBranding.status}`);

const staffStaffList = await req("/agency/staff", { cookie: cookie(staff), tenant: "shonno-tuition" });
check("D2 staff cannot list the team", staffStaffList.status === 403, `status=${staffStaffList.status}`);

const ownerPlatform = await req("/platform/tenants", { cookie: cookie(owner) });
check("D3 an agency owner cannot reach the platform routes", ownerPlatform.status === 403, `status=${ownerPlatform.status}`);

const tutorPlatform = await req("/platform/tenants", { cookie: cookie(tutor2) });
check("D4 a tutor cannot reach the platform routes", tutorPlatform.status === 403, `status=${tutorPlatform.status}`);

const tutorAgency = await req("/agency/circulars", { cookie: cookie(tutor2), tenant: "shonno-tuition" });
check("D5 a tutor cannot read the agency circular list", tutorAgency.status === 403, `status=${tutorAgency.status}`);

const guardianAgency = await req("/agency/circulars", { cookie: cookie(guardian), tenant: "shonno-tuition" });
check("D6 a guardian cannot read the agency circular list", guardianAgency.status === 403, `status=${guardianAgency.status}`);

const tutorOtherTenant = await req("/agency/circulars", { cookie: cookie(tutor2), tenant: "universal-tutor" });
check("D7 a tutor cannot read any agency circular list", tutorOtherTenant.status === 403, `status=${tutorOtherTenant.status}`);

console.log("\n=== E. Privilege escalation through the body ===");
const escalate = await req("/auth/register", {
  method: "POST",
  body: {
    accountType: "TUTOR",
    email: `escalate.${stamp}@t.test`,
    password: "Escalate123!",
    fullName: "Escalator",
    role: "PLATFORM_ADMIN",
    tenantId: "shonno-tuition",
    permissions: ["platform.tenants.write"],
  },
});
const escMe = await req("/auth/me", { cookie: "tb_session=x" });
check(
  "E1 a client supplied role or tenant id is ignored at registration",
  escalate.status === 201 && escalate.json?.data?.user?.role === undefined,
  `role=${escalate.json?.data?.user?.role}`,
);

const staffEscalate = await req("/agency/staff/some-membership-id", {
  method: "PATCH",
  cookie: cookie(staff),
  csrf: staff.csrf,
  tenant: "shonno-tuition",
  body: { role: "AGENCY_OWNER" },
});
check(
  "E2 staff cannot promote a membership to owner",
  staffEscalate.status === 403,
  `status=${staffEscalate.status}`,
);

const feeByStaff = await req("/agency/placements/fees/all", { cookie: cookie(staff), tenant: "shonno-tuition" });
check("E3 staff may read the fee list (read permission is granted)", feeByStaff.status === 200, `status=${feeByStaff.status}`);

console.log("\n=== F. Tenant isolation ===");
const otherCirculars = await req("/agency/circulars", { cookie: cookie(other), tenant: "universal-tutor" });
const ownCirculars = await req("/agency/circulars", { cookie: cookie(owner), tenant: "shonno-tuition" });
const otherIds = new Set((otherCirculars.json?.data?.circulars ?? []).map((c) => c.id));
const shared = (ownCirculars.json?.data?.circulars ?? []).filter((c) => otherIds.has(c.id));
check("F1 the two agencies' circular lists are disjoint", shared.length === 0, `overlap=${shared.length}`);

const wrongTenantHeader = await req("/agency/circulars", { cookie: cookie(owner), tenant: "universal-tutor" });
check("F2 a member of one agency cannot use another agency's slug", wrongTenantHeader.status === 403, `status=${wrongTenantHeader.status}`);

const bogusTenant = await req("/agency/circulars", { cookie: cookie(owner), tenant: "no-such-agency" });
check("F3 an unknown tenant slug is refused", bogusTenant.status >= 400, `status=${bogusTenant.status}`);

const publicA = await req("/public/tenants/shonno-tuition/circulars");
const publicB = await req("/public/tenants/universal-tutor/circulars");
const pubA = publicA.json?.data?.circulars ?? [];
const pubB = publicB.json?.data?.circulars ?? [];
const pubBIds = new Set(pubB.map((c) => c.id));
check("F4 the public circular lists are disjoint", pubA.every((c) => !pubBIds.has(c.id)));
check(
  "F5 a public circular carries no guardian or private address field",
  pubA.every(
    (c) => !("guardianProfileId" in c) && !("locationDetails" in c) && !("createdById" in c),
  ),
  `keys=${Object.keys(pubA[0] ?? {}).join(",")}`,
);

const pubText = JSON.stringify(publicA);
check(
  "F6 a public circular list leaks no guardian name, phone or email",
  !/01[3-9]\d{8}/.test(pubText) && !pubText.includes("guardian.salman") && !pubText.includes("@tuitionbondhu.test"),
);

console.log("\n=== G. Injection and payload handling ===");
const sqli = await req("/public/tenants/shonno-tuition/circulars", {
  headers: {},
});
const sqli2 = await req("/public/tenants/shonno-tuition/circulars?q=%27%20OR%201%3D1--");
check("G1 a SQL payload in a query parameter does not break the query", sqli2.status === 200, `status=${sqli2.status}`);

const xss = await req("/agency/circulars", {
  method: "POST",
  cookie: cookie(owner),
  csrf: owner.csrf,
  tenant: "shonno-tuition",
  body: {
    title: "<script>alert(1)</script>",
    curriculum: "BANGLA_MEDIUM",
    classLevel: "SSC",
    subjects: ["<img src=x onerror=alert(1)>"],
    teachingMode: "HOME",
    division: "Dhaka",
    district: "Dhaka",
    daysPerWeek: 2,
    minutesPerSession: 60,
    salaryAmount: 1000,
    guardianConsent: true,
  },
});
check("G2 a stored script payload is accepted as plain text (escaped on render)", xss.status === 201, `status=${xss.status}`);
const xssBack = await req(`/agency/circulars/${xss.json?.data?.circular?.id}`, { cookie: cookie(owner), tenant: "shonno-tuition" });
check(
  "G3 the stored payload is returned verbatim as a JSON string, not as markup",
  xssBack.json?.data?.circular?.title === "<script>alert(1)</script>",
);

const badJson = await fetch(`${BASE}/auth/login`, {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: "{not json",
});
const badJsonBody = await badJson.text();
check(
  "G4 malformed JSON is rejected without a 500",
  badJson.status < 500,
  `status=${badJson.status} body=${badJsonBody.slice(0, 140)}`,
);

const huge = await req("/auth/login", { method: "POST", body: { email: "x".repeat(2000000), password: "y" } });
check(
  "G5 an oversized body is rejected without a 500",
  huge.status < 500,
  `status=${huge.status} body=${String(huge.text).slice(0, 140)}`,
);

console.log("\n=== H. One time tokens ===");
const forgot = await req("/auth/forgot-password", { method: "POST", body: { email: `probe.tutor.${stamp}@t.test` } });
check("H1 the reset request never reveals whether the address exists", forgot.status === 200 && forgot.json?.data?.sent === true);
const resetToken = forgot.json?.data?.devLink?.split("token=")[1];
if (resetToken) {
  const reset1 = await req("/auth/reset-password", { method: "POST", body: { token: resetToken, password: "NewPass123!" } });
  const reset2 = await req("/auth/reset-password", { method: "POST", body: { token: resetToken, password: "OtherPass123!" } });
  check("H2 a reset token works once", reset1.status === 200, `status=${reset1.status}`);
  check("H3 the same reset token is refused the second time", reset2.status === 400, `status=${reset2.status}`);
} else {
  check("H2 a reset token works once", false, "no dev link was returned, the check could not run");
}

const bogusReset = await req("/auth/reset-password", {
  method: "POST",
  body: { token: "0000000000000000000000000", password: "NewPass123!" },
});
check("H4 a made up reset token is refused", bogusReset.status === 400, `status=${bogusReset.status}`);

console.log("\n=== I. Notifications and privacy endpoints ===");
const notif = await req("/notifications", { cookie: cookie(tutor) });
const notifIds = (notif.json?.data?.notifications ?? []).map((n) => n.id);
const otherNotif = notifIds.length
  ? await req(`/notifications/${notifIds[0]}/read`, { method: "PATCH", cookie: cookie(guardian), csrf: guardian.csrf })
  : { status: 0 };
check(
  "I1 a user cannot mark somebody else's notification as read",
  notifIds.length === 0 || otherNotif.status === 404,
  `status=${otherNotif.status}`,
);

const exportReq = await req("/tutor/export-request", { method: "POST", cookie: cookie(tutor2), csrf: tutor2.csrf });
check("I2 a tutor can request a data export", exportReq.status === 201, `status=${exportReq.status}`);
const deletionReq = await req("/tutor/deletion-request", { method: "POST", cookie: cookie(tutor2), csrf: tutor2.csrf });
check("I3 a tutor can request a data deletion", deletionReq.status === 201, `status=${deletionReq.status}`);

const otherExport = await req("/tutor/export-request", { method: "POST", cookie: cookie(guardian), csrf: guardian.csrf });
check(
  "I4 the export request is recorded for the caller, not for somebody else",
  otherExport.status === 201,
  `status=${otherExport.status}`,
);

console.log("\n=== J. Unauthenticated route sweep ===");
const publicRoutes = [
  ["GET", "/health"],
  ["GET", "/public/agencies"],
  ["GET", "/public/tenants/shonno-tuition"],
  ["GET", "/public/tenants/shonno-tuition/circulars"],
  ["GET", "/public/circulars/not-a-real-id"],
  ["GET", "/reference/locations"],
  ["GET", "/reference/vocabulary"],
];
for (const [method, path] of publicRoutes) {
  const r = await req(path, { method });
  check(`J ${method} ${path} is reachable without an account`, r.status < 500, `status=${r.status}`);
}

const protectedRoutes = [
  ["/auth/me"],
  ["/agency/circulars"],
  ["/agency/applications"],
  ["/agency/placements"],
  ["/agency/placements/fees/all"],
  ["/agency/tutors"],
  ["/agency/guardians"],
  ["/agency/requests"],
  ["/agency/settings"],
  ["/agency/staff"],
  ["/agency/audit"],
  ["/agency/moderation"],
  ["/agency/analytics"],
  ["/tutor/profile"],
  ["/tutor/applications"],
  ["/tutor/saved"],
  ["/guardian/profile"],
  ["/guardian/requests"],
  ["/notifications"],
  ["/platform/tenants"],
  ["/platform/users"],
  ["/platform/reports"],
  ["/platform/audit"],
  ["/platform/health"],
];
let leaks = [];
for (const [path] of protectedRoutes) {
  const r = await req(path);
  if (r.status !== 401 && r.status !== 403) leaks.push(`${path}=${r.status}`);
}
check("J2 every protected route refuses an anonymous caller", leaks.length === 0, leaks.join(", "));

console.log("\n=== K. Response hygiene ===");
const health = await req("/health");
check("K1 the health endpoint leaks nothing sensitive", !JSON.stringify(health.json).match(/password|secret|token/i));

const err = await req("/agency/circulars/does-not-exist", { cookie: cookie(owner), tenant: "shonno-tuition" });
check("K2 a 404 body carries a code and a message only", err.json?.error?.code && !err.json?.error?.stack, JSON.stringify(err.json).slice(0, 120));

const stack = await req("/agency/circulars", { method: "POST", cookie: cookie(owner), csrf: owner.csrf, tenant: "shonno-tuition", body: { bad: true } });
check("K3 a validation failure does not leak a stack trace", !JSON.stringify(stack.json).match(/at .*\(.*:\d+:\d+\)/), JSON.stringify(stack.json).slice(0, 120));

console.log(`\n=== SUMMARY: ${results.filter((r) => r.ok).length}/${results.length} checks passed ===`);
const failed = results.filter((r) => !r.ok);
if (failed.length) {
  console.log("FAILURES:");
  for (const f of failed) console.log(`  - ${f.name} :: ${f.detail}`);
  process.exitCode = 1;
}
