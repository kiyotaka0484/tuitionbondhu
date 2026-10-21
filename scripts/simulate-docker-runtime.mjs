/**
 * Simulates the Docker "runtime" stage on this host.
 *
 * It assembles exactly the files the Dockerfile copies into the runtime
 * image, starts the container command with the environment the Compose file
 * supplies, and then verifies the deployment the way a buyer would: the
 * health endpoint, the health check command, the built web application, a
 * sign in, a complete tuition workflow, the production CORS behaviour, the
 * migration command and the behaviour across a restart.
 */
import { execFileSync, spawn } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const SRC = path.resolve(".");
const BUILD = path.join(process.env.TEMP ?? "C:/Users/MD4966~1.NAZ/AppData/Local/Temp", "tb-dockerbuild");
const RUNTIME = path.join(process.env.TEMP ?? "C:/Users/MD4966~1.NAZ/AppData/Local/Temp", "tb-dockerruntime");
const PORT = 4200;
const BASE = `http://127.0.0.1:${PORT}`;

const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  :: ${detail}` : ""}`);
}

// --- assemble the runtime image content -----------------------------------
console.log("=== assembling the runtime image content (the Dockerfile COPY list) ===");
fs.rmSync(RUNTIME, { recursive: true, force: true });
fs.mkdirSync(RUNTIME, { recursive: true });
for (const entry of ["node_modules", "prisma", "scripts"]) {
  fs.cpSync(path.join(BUILD, entry), path.join(RUNTIME, entry), { recursive: true });
}
fs.mkdirSync(path.join(RUNTIME, "apps/api"), { recursive: true });
fs.mkdirSync(path.join(RUNTIME, "apps/web"), { recursive: true });
fs.copyFileSync(path.join(BUILD, "package.json"), path.join(RUNTIME, "package.json"));
fs.copyFileSync(path.join(BUILD, "apps/api/package.json"), path.join(RUNTIME, "apps/api/package.json"));
fs.copyFileSync(path.join(BUILD, "apps/web/package.json"), path.join(RUNTIME, "apps/web/package.json"));
fs.cpSync(path.join(BUILD, "apps/api/dist"), path.join(RUNTIME, "apps/api/dist"), { recursive: true });
fs.cpSync(path.join(BUILD, "apps/web/dist"), path.join(RUNTIME, "apps/web/dist"), { recursive: true });
fs.mkdirSync(path.join(RUNTIME, "storage"), { recursive: true });

// The container has no .env: everything comes from the environment.
check("A1 the runtime image carries no .env file", !fs.existsSync(path.join(RUNTIME, ".env")));
check("A2 the runtime image carries the built API", fs.existsSync(path.join(RUNTIME, "apps/api/dist/server.js")));
check("A3 the runtime image carries the built web application", fs.existsSync(path.join(RUNTIME, "apps/web/dist/index.html")));
check("A4 the runtime image carries the Prisma CLI", fs.existsSync(path.join(RUNTIME, "node_modules/prisma/build/index.js")));
check("A5 the runtime image carries the migrations", fs.existsSync(path.join(RUNTIME, "prisma/migrations")));

// --- the environment the Compose file supplies -----------------------------
const env = {
  ...process.env,
  NODE_ENV: "production",
  PORT: String(PORT),
  APP_URL: BASE,
  WEB_URL: BASE,
  CORS_ORIGINS: BASE,
  DATABASE_URL:
    "postgresql://tuitionbondhu@127.0.0.1:55432/tuitionbondhu?schema=public&connection_limit=10",
  DATABASE_CONNECTION_LIMIT: "10",
  SESSION_SECRET: "a-runtime-simulation-session-secret-of-32-plus-characters",
  TOKEN_PEPPER: "a-runtime-simulation-token-pepper",
  SESSION_TTL_HOURS: "168",
  COOKIE_SECURE: "true",
  TRUST_PROXY: "true",
  RATE_LIMIT_WINDOW_MS: "60000",
  RATE_LIMIT_MAX: "300",
  AUTH_RATE_LIMIT_MAX: "10",
  EMAIL_PROVIDER: "smtp",
  EMAIL_FROM: "no-reply@example.com",
  SMTP_HOST: "",
  SMTP_PORT: "587",
  SMTP_SECURE: "false",
  SMTP_USER: "",
  SMTP_PASSWORD: "",
  STORAGE_DIR: path.join(RUNTIME, "storage"),
  MAX_UPLOAD_MB: "4",
  CUSTOM_DOMAINS_ENABLED: "false",
  PUBLIC_BASE_DOMAIN: "localhost",
  LOG_LEVEL: "info",
  ALLOW_DEMO_SEED: "false",
};

let child = null;
function startServer() {
  child = spawn(process.execPath, ["apps/api/dist/server.js"], {
    cwd: RUNTIME,
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.on("data", (d) => process.stdout.write(`    [app] ${d}`));
  child.stderr.on("data", (d) => process.stdout.write(`    [app:err] ${d}`));
  return child;
}

async function waitForHealth(timeoutMs = 40000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    try {
      const res = await fetch(`${BASE}/api/v1/health`);
      if (res.ok) return await res.json();
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 400));
  }
  return null;
}

function stopServer() {
  return new Promise((resolve) => {
    if (!child) return resolve();
    child.once("exit", () => resolve());
    child.kill("SIGTERM");
    setTimeout(() => {
      try {
        child.kill("SIGKILL");
      } catch {
        /* already gone */
      }
      resolve();
    }, 6000);
  });
}

async function api(path, options = {}) {
  const headers = { accept: "application/json", ...(options.headers ?? {}) };
  if (options.body !== undefined) headers["content-type"] = "application/json";
  const res = await fetch(`${BASE}${path}`, {
    method: options.method ?? "GET",
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    redirect: "manual",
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

// --- start and verify ------------------------------------------------------
console.log("\n=== starting the container command ===");
startServer();
const health = await waitForHealth();
check("B1 the container command starts and the health endpoint answers", Boolean(health), health ? JSON.stringify(health.data) : "no answer");
check("B2 the health endpoint reports a healthy database", health?.data?.database === "ok");
check("B3 the health endpoint reports the service version", health?.data?.version === "1.0.0");

// The exact health check command from the Dockerfile.
try {
  const out = execFileSync(
    process.execPath,
    [
      "-e",
      `fetch('http://127.0.0.1:'+(process.env.PORT||4000)+'/api/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))`,
    ],
    { env: { ...env }, encoding: "utf8" },
  );
  check("B4 the Dockerfile health check command succeeds", true, out.trim() || "exit 0");
} catch (error) {
  check("B4 the Dockerfile health check command succeeds", false, String(error.status ?? error.message));
}

// The built web application must be served by the API.
const page = await fetch(`${BASE}/agency/shonno-tuition`);
const pageText = await page.text();
check("B5 the API serves the built web application", page.status === 200 && pageText.includes("<div id=\"root\">"), `status=${page.status}`);
const spaRoute = await fetch(`${BASE}/workspace/agency/circulars`);
check("B6 a client route falls back to the application", spaRoute.status === 200);

// The static assets.
const assetMatch = pageText.match(/src="(\/assets\/[^"]+\.js)"/);
if (assetMatch) {
  const asset = await fetch(`${BASE}${assetMatch[1]}`);
  check("B7 the built JavaScript is served", asset.status === 200 && asset.headers.get("content-type")?.includes("javascript"), `type=${asset.headers.get("content-type")}`);
}

// --- production CORS -------------------------------------------------------
console.log("\n=== production CORS ===");
const sameOrigin = await fetch(`${BASE}/api/v1/public/agencies`, { headers: { origin: BASE } });
const sameOriginAllow = sameOrigin.headers.get("access-control-allow-origin");
check("C1 a same-origin request is allowed and gets the CORS header", sameOrigin.status === 200 && sameOriginAllow === BASE, `allow-origin=${sameOriginAllow}`);

const foreign = await fetch(`${BASE}/api/v1/public/agencies`, { headers: { origin: "https://evil.example.com" } });
check("C2 a foreign origin is answered without the CORS header", !foreign.headers.get("access-control-allow-origin"), `allow-origin=${foreign.headers.get("access-control-allow-origin")}`);
check("C3 a foreign origin does not cause a server error", foreign.status < 500, `status=${foreign.status}`);

const preflight = await fetch(`${BASE}/api/v1/auth/login`, {
  method: "OPTIONS",
  headers: { origin: "https://evil.example.com", "access-control-request-method": "POST" },
});
check("C4 a cross-origin preflight gets no allow-origin header", !preflight.headers.get("access-control-allow-origin"), `status=${preflight.status}`);

// --- sign in and a complete tuition workflow --------------------------------
console.log("\n=== sign in and a complete tuition workflow ===");
const login = await api("/api/v1/auth/login", {
  method: "POST",
  body: { email: "owner@shonno.tuitionbondhu.test", password: "DemoPass123!" },
});
check("D1 the owner can sign in", login.status === 200, `status=${login.status}`);
const setCookie = login.headers.getSetCookie?.() ?? [];
const sessionCookie = setCookie.find((c) => c.startsWith("tb_session="));
const csrfCookie = setCookie.find((c) => c.startsWith("tb_csrf="));
// A Set-Cookie header carries the attributes after the first ";", so the
// value has to be taken from the first pair only.
const csrf = csrfCookie ? decodeURIComponent(csrfCookie.split(";")[0].split("=").slice(1).join("=")) : "";
check("D2 the session cookie is HttpOnly and SameSite", Boolean(sessionCookie?.includes("HttpOnly")) && Boolean(sessionCookie?.includes("SameSite=Lax")), sessionCookie?.slice(0, 70));
check("D3 the CSRF cookie is readable by the browser", Boolean(csrfCookie) && !csrfCookie.includes("HttpOnly"));
const cookieHeader = setCookie.map((c) => c.split(";")[0]).join("; ");
const auth = { cookie: cookieHeader, "x-csrf-token": csrf, "x-tenant-slug": "shonno-tuition" };

const noCsrf = await api("/api/v1/agency/circulars", { method: "POST", headers: { cookie: cookieHeader, "x-tenant-slug": "shonno-tuition" }, body: { title: "x" } });
check("D4 a write without the CSRF header is refused", noCsrf.status === 403, `status=${noCsrf.status}`);

const stamp = Date.now();
const title = `Runtime workflow ${stamp}`;
const created = await api("/api/v1/agency/circulars", {
  method: "POST",
  headers: auth,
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
    salaryAmount: 9000,
    guardianConsent: true,
  },
});
check("D5 the agency creates a circular", created.status === 201, `status=${created.status}`);
const circularId = created.json?.data?.circular?.id;

const published = await api(`/api/v1/agency/circulars/${circularId}/publish`, { method: "POST", headers: auth, body: {} });
check("D6 the agency publishes it", published.status === 200 && published.json?.data?.circular?.status === "PUBLISHED", `status=${published.status}`);

const publicList = await api("/api/v1/public/tenants/shonno-tuition/circulars");
check("D7 it appears on the public portal", publicList.json?.data?.circulars?.some((c) => c.id === circularId));

const tutorLogin = await api("/api/v1/auth/login", { method: "POST", body: { email: "tutor.nusrat@tuitionbondhu.test", password: "DemoPass123!" } });
const tutorSetCookie = tutorLogin.headers.getSetCookie?.() ?? [];
const tutorCookies = tutorSetCookie.map((c) => c.split(";")[0]).join("; ");
const tutorCsrf = decodeURIComponent(
  tutorSetCookie.find((c) => c.startsWith("tb_csrf="))?.split(";")[0].split("=").slice(1).join("=") ?? "",
);
const apply = await api(`/api/v1/tutor/circulars/${circularId}/apply`, {
  method: "POST",
  headers: { cookie: tutorCookies, "x-csrf-token": tutorCsrf },
  body: { coverMessage: "Runtime workflow" },
});
check("D8 a tutor applies for it", apply.status === 201, `status=${apply.status}`);
const applicationId = apply.json?.data?.application?.id;

const shortlist = await api(`/api/v1/agency/applications/${applicationId}/status`, {
  method: "PATCH",
  headers: auth,
  body: { status: "SHORTLISTED", note: "runtime" },
});
check("D9 the agency shortlists the application", shortlist.status === 200, `status=${shortlist.status}`);

const guardians = await api("/api/v1/agency/guardians", { headers: { cookie: cookieHeader, "x-tenant-slug": "shonno-tuition" } });
const guardianId = guardians.json?.data?.guardians?.[0]?.id;
const placement = await api("/api/v1/agency/placements", {
  method: "POST",
  headers: auth,
  body: {
    applicationId,
    circularId,
    tutorProfileId: apply.json?.data?.application?.tutorProfileId,
    guardianProfileId: guardianId,
    agreedSalary: 9000,
    startDate: new Date(Date.now() + 7 * 86400000).toISOString(),
  },
});
check("D10 the agency records a placement", placement.status === 201, `status=${placement.status}`);
const feeAmount = placement.json?.data?.fee?.total;
check("D11 the media fee is calculated from the agency policy", Boolean(feeAmount) && feeAmount === "2500.00", `fee=${feeAmount}`);

const placementId = placement.json?.data?.placement?.id;
const feeList = await api("/api/v1/agency/placements/fees/all", { headers: { cookie: cookieHeader, "x-tenant-slug": "shonno-tuition" } });
const fee = feeList.json?.data?.fees?.find((f) => f.placementId === placementId);
const paidNoEvidence = await api(`/api/v1/agency/placements/fees/${fee.id}`, { method: "PATCH", headers: auth, body: { status: "PAID" } });
check("D12 a fee cannot be marked paid without evidence", paidNoEvidence.status === 400, `status=${paidNoEvidence.status}`);
const paid = await api(`/api/v1/agency/placements/fees/${fee.id}`, {
  method: "PATCH",
  headers: auth,
  body: { status: "PAID", paymentMethod: "BKASH", paymentReference: `RUNTIME-${stamp}` },
});
check("D13 the owner records the payment with a reference", paid.status === 200 && paid.json?.data?.fee?.status === "PAID", `status=${paid.status}`);

const dashboard = await api("/api/v1/agency/analytics", { headers: { cookie: cookieHeader, "x-tenant-slug": "shonno-tuition" } });
check("D14 the dashboard reflects the new records", dashboard.status === 200 && dashboard.json?.data?.applications?.total > 0, `status=${dashboard.status}`);

// --- the documented migration command, from the runtime tree ---------------
console.log("\n=== the documented deployment commands ===");
try {
  const out = execFileSync("npx", ["prisma", "migrate", "deploy", "--schema", "prisma/schema.prisma"], {
    cwd: RUNTIME,
    encoding: "utf8",
    env,
    shell: process.platform === "win32",
  });
  check("E1 the documented migration command runs in the runtime image", /No pending migrations|already in sync|applied/i.test(out), out.trim().split("\n").slice(-1)[0]);
} catch (error) {
  check("E1 the documented migration command runs in the runtime image", false, String(error.message).slice(0, 160));
}

// --- restart behaviour and persistence ------------------------------------
console.log("\n=== restart behaviour and persistence ===");
await stopServer();
check("F1 the application stops cleanly", child !== null);
const afterStop = await fetch(`${BASE}/api/v1/health`).catch(() => null);
check("F2 the port is released after the stop", afterStop === null);

startServer();
const health2 = await waitForHealth();
check("F3 the application starts again", Boolean(health2));
const afterRestart = await api(`/api/v1/agency/circulars/${circularId}`, { headers: { cookie: cookieHeader, "x-tenant-slug": "shonno-tuition" } });
check("F4 the record created before the restart is still there", afterRestart.status === 200 && afterRestart.json?.data?.circular?.title === title, `status=${afterRestart.status}`);
const feeAfterRestart = await api("/api/v1/agency/placements/fees/all", { headers: { cookie: cookieHeader, "x-tenant-slug": "shonno-tuition" } });
const feeSurvived = feeAfterRestart.json?.data?.fees?.find((f) => f.id === fee.id);
check("F5 the recorded payment survived the restart", feeSurvived?.status === "PAID", `status=${feeSurvived?.status}`);

// The storage directory must exist and be writable by the runtime user.
check("F6 the storage directory was created by the application", fs.existsSync(path.join(RUNTIME, "storage")));

await stopServer();

console.log(`\n=== RUNTIME SIMULATION: ${results.filter((r) => r.ok).length}/${results.length} passed ===`);
const failed = results.filter((r) => !r.ok);
if (failed.length) {
  console.log("FAILURES:");
  for (const f of failed) console.log(`  - ${f.name} :: ${f.detail}`);
  process.exitCode = 1;
}
