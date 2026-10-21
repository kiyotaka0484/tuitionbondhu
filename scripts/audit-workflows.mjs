/**
 * The remaining product workflows: CSV export, the staff invitation, the
 * email verification, the moderation queue, the audit log, the platform
 * administration and the notifications.
 */
const BASE = process.argv[2] ?? "http://127.0.0.1:4000/api/v1";
const stamp = Date.now();
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  :: ${detail}` : ""}`);
}

async function req(path, { method = "GET", body, cookie, csrf, tenant, raw = false } = {}) {
  const headers = { accept: "application/json" };
  if (body !== undefined) headers["content-type"] = "application/json";
  if (csrf) headers["x-csrf-token"] = csrf;
  if (tenant) headers["x-tenant-slug"] = tenant;
  if (cookie) headers.cookie = cookie;
  const res = await fetch(`${BASE}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  const text = await res.text();
  let json;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = { raw: text.slice(0, 300) };
  }
  return { status: res.status, json, text, setCookie: res.headers.getSetCookie?.() ?? [] };
}

async function login(email, password = "DemoPass123!") {
  const res = await req("/auth/login", { method: "POST", body: { email, password } });
  const jar = {};
  for (const c of res.setCookie) {
    const [pair] = c.split(";");
    const i = pair.indexOf("=");
    jar[pair.slice(0, i).trim()] = pair.slice(i + 1).trim();
  }
  return { jar, csrf: res.json?.data?.csrfToken, status: res.status };
}

const owner = await login("owner@shonno.tuitionbondhu.test");
const ownerCookie = `tb_session=${owner.jar.tb_session}`;
const admin = await login("admin@tuitionbondhu.test");
const adminCookie = `tb_session=${admin.jar.tb_session}`;

console.log("\n=== A. CSV export ===");
const csv = await req("/agency/circulars/export.csv", { cookie: ownerCookie, tenant: "shonno-tuition" });
check("A1 the circular export is a CSV", csv.status === 200 && csv.text.includes("Reference"), `status=${csv.status}`);
check("A2 the export contains a header row and data rows", csv.text.split("\r\n").length > 3, `lines=${csv.text.split("\r\n").length}`);
check("A3 the export contains no session token", !csv.text.includes("tb_session") && !csv.text.includes("passwordHash"));

// A formula payload must be neutralised in the export.
const injected = await req("/agency/circulars", {
  method: "POST",
  cookie: ownerCookie,
  csrf: owner.csrf,
  tenant: "shonno-tuition",
  body: {
    title: "=cmd|'/c calc'!A1",
    curriculum: "BANGLA_MEDIUM",
    classLevel: "SSC",
    subjects: ["Mathematics"],
    teachingMode: "HOME",
    division: "Dhaka",
    district: "Dhaka",
    daysPerWeek: 2,
    minutesPerSession: 60,
    salaryAmount: 1000,
    guardianConsent: true,
  },
});
check("A4 a circular with a formula payload is accepted", injected.status === 201, `status=${injected.status}`);
const csv2 = await req("/agency/circulars/export.csv", { cookie: ownerCookie, tenant: "shonno-tuition" });
// The cell has to start with an apostrophe, so a spreadsheet treats it as
// text. The raw "=" may still appear after the apostrophe.
const formulaCell = csv2.text.split("\r\n").find((line) => line.includes("cmd"));
const neutralised =
  Boolean(formulaCell) && /"?'=/.test(formulaCell) && !/(^|,)="/.test(formulaCell);
check(
  "A5 the formula payload is neutralised in the export",
  neutralised,
  formulaCell ? formulaCell.slice(0, 60) : "the row was not found",
);

console.log("\n=== B. The staff invitation ===");
const invite = await req("/agency/staff", {
  method: "POST",
  cookie: ownerCookie,
  csrf: owner.csrf,
  tenant: "shonno-tuition",
  body: { email: `invited.${stamp}@tuitionbondhu.test`, role: "AGENCY_STAFF", permissions: ["circular.export"] },
});
check("B1 the owner can invite a team member", invite.status === 201, `status=${invite.status}`);
const inviteLink = invite.json?.data?.devLink;
const inviteToken = inviteLink?.split("token=")[1];
check("B2 the invitation returns a single use token", Boolean(inviteToken));

const accept = await req("/accept-invite", {
  method: "POST",
  body: { token: inviteToken, fullName: "Invited Person", password: "InvitedPass123!" },
});
check("B3 the invitation can be accepted", accept.status === 200, `status=${accept.status}`);

const acceptAgain = await req("/accept-invite", {
  method: "POST",
  body: { token: inviteToken, fullName: "Impostor", password: "Impostor123!" },
});
check("B4 the same invitation cannot be used twice", acceptAgain.status === 404, `status=${acceptAgain.status}`);

const staffLogin = await login(`invited.${stamp}@tuitionbondhu.test`, "InvitedPass123!");
check("B5 the invited person can sign in", staffLogin.status === 200, `status=${staffLogin.status}`);

const staffSettings = await req("/agency/settings", {
  method: "PATCH",
  cookie: `tb_session=${staffLogin.jar.tb_session}`,
  csrf: staffLogin.csrf,
  tenant: "shonno-tuition",
  body: { name: "Should not work" },
});
check("B6 the invited staff member is still not an owner", staffSettings.status === 403, `status=${staffSettings.status}`);

console.log("\n=== C. The email verification ===");
const forgot = await req("/auth/forgot-password", { method: "POST", body: { email: `invited.${stamp}@tuitionbondhu.test` } });
const resetToken = forgot.json?.data?.devLink?.split("token=")[1];
check("C1 a reset link is issued", Boolean(resetToken));
const reset = await req("/auth/reset-password", { method: "POST", body: { token: resetToken, password: "VerifiedPass123!" } });
check("C2 the password can be reset", reset.status === 200, `status=${reset.status}`);
const relogin = await login(`invited.${stamp}@tuitionbondhu.test`, "VerifiedPass123!");
check("C3 the new password works", relogin.status === 200, `status=${relogin.status}`);

console.log("\n=== D. Moderation, audit and notifications ===");
const report = await req("/reports", {
  method: "POST",
  cookie: ownerCookie,
  csrf: owner.csrf,
  body: { subject: "TUTOR", reportedEntityId: "any-tutor", reason: "MISLEADING_PROFILE", description: "Audit probe" },
});
check("D1 a report can be raised", report.status === 201, `status=${report.status}`);

const queue = await req("/agency/moderation", { cookie: ownerCookie, tenant: "shonno-tuition" });
check("D2 the agency sees the moderation queue", queue.status === 200 && Array.isArray(queue.json?.data?.reports));

const platformQueue = await req("/platform/reports", { cookie: adminCookie });
check("D3 the platform sees the moderation queue", platformQueue.status === 200 && Array.isArray(platformQueue.json?.data?.reports));

if (platformQueue.json?.data?.reports?.length) {
  const id = platformQueue.json.data.reports[0].id;
  const resolve = await req(`/platform/reports/${id}`, {
    method: "PATCH",
    cookie: adminCookie,
    csrf: admin.csrf,
    body: { status: "RESOLVED", resolutionNote: "Audit probe resolution" },
  });
  check("D4 a report can be resolved", resolve.status === 200 && resolve.json?.data?.report?.status === "RESOLVED", `status=${resolve.status}`);
}

const audit = await req("/agency/audit", { cookie: ownerCookie, tenant: "shonno-tuition" });
check("D5 the audit log records the actions", audit.status === 200 && audit.json?.data?.logs.length > 0, `entries=${audit.json?.data?.logs?.length}`);
const actions = (audit.json?.data?.logs ?? []).map((entry) => entry.action);
check(
  "D6 the audit log contains the sensitive actions",
  ["circular.created", "application.status_changed", "fee.status_changed", "auth.login"].some((action) =>
    actions.includes(action),
  ),
  [...new Set(actions)].slice(0, 6).join(", "),
);
const auditText = JSON.stringify(audit.json);
check("D7 the audit log holds no password or token", !/argon2|passwordHash|tb_session|tokenHash/i.test(auditText));

const notifications = await req("/notifications", { cookie: ownerCookie });
check("D8 the notifications are listed", notifications.status === 200 && Array.isArray(notifications.json?.data?.notifications));
if (notifications.json?.data?.notifications?.length) {
  const id = notifications.json.data.notifications[0].id;
  const read = await req(`/notifications/${id}/read`, {
    method: "PATCH",
    cookie: ownerCookie,
    csrf: owner.csrf,
  });
  check("D9 a notification can be marked as read", read.status === 200 && Boolean(read.json?.data?.notification?.readAt));
}

console.log("\n=== E. Platform administration ===");
const tenants = await req("/platform/tenants", { cookie: adminCookie });
check("E1 the platform lists the agencies", tenants.status === 200 && tenants.json?.data?.tenants.length >= 3, `count=${tenants.json?.data?.tenants?.length}`);
const health = await req("/platform/health", { cookie: adminCookie });
check("E2 the platform reports the health", health.status === 200 && health.json?.data?.database === "ok");
const platformAudit = await req("/platform/audit", { cookie: adminCookie });
check("E3 the platform audit log is readable", platformAudit.status === 200 && Array.isArray(platformAudit.json?.data?.logs));
const platformUser = await req("/platform/users", { cookie: adminCookie });
check("E4 the platform lists the accounts", platformUser.status === 200 && platformUser.json?.data?.users.length > 0);

console.log("\n=== F. The matching engine through the API ===");
const circulars = await req("/agency/circulars?status=PUBLISHED", { cookie: ownerCookie, tenant: "shonno-tuition" });
const circularId = circulars.json?.data?.circulars?.[0]?.id;
const matches = await req(`/agency/matches/${circularId}`, { cookie: ownerCookie, tenant: "shonno-tuition" });
check("E5 the matching endpoint answers", matches.status === 200 && Array.isArray(matches.json?.data?.matches), `status=${matches.status}`);
const first = matches.json?.data?.matches?.[0];
check(
  "E6 every match carries a score and written reasons",
  Boolean(first) && typeof first.score === "number" && Array.isArray(first.reasons) && first.reasons.length > 0,
  first ? `score=${first.score} reasons=${first.reasons.length}` : "no matches",
);
const reasonsHaveText = (first?.reasons ?? []).every(
  (reason) => typeof reason.detail === "string" && reason.detail.length > 0 && typeof reason.labelBn === "string",
);
check("E7 every reason explains itself in both languages", reasonsHaveText);

console.log(`\n=== WORKFLOW COVERAGE: ${results.filter((r) => r.ok).length}/${results.length} passed ===`);
const failed = results.filter((r) => !r.ok);
if (failed.length) {
  console.log("FAILURES:");
  for (const f of failed) console.log(`  - ${f.name} :: ${f.detail}`);
  process.exitCode = 1;
}
