import { chromium } from "@playwright/test";

/**
 * Browser check of the PRODUCTION build, served by the API under the Helmet
 * content security policy. The dev server does not apply the CSP, so this is
 * the only way to know whether the policy breaks the application.
 */
const BASE = process.argv[2] ?? "http://127.0.0.1:4100";
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  :: ${detail}` : ""}`);
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 }, ignoreHTTPSErrors: true });
const page = await context.newPage();

const consoleErrors = [];
const pageErrors = [];
const failedRequests = [];
const cspViolations = [];

page.on("console", (message) => {
  const text = message.text();
  if (message.type() === "error") {
    consoleErrors.push(text);
    if (/Content Security Policy|Refused to/i.test(text)) cspViolations.push(text);
  }
});
page.on("pageerror", (error) => pageErrors.push(error.message));
page.on("requestfailed", (request) => {
  failedRequests.push(`${request.method()} ${request.url()} ${request.failure()?.errorText ?? ""}`);
});
page.on("response", (response) => {
  if (response.status() >= 400 && response.url().includes("/api/")) {
    failedRequests.push(`API ${response.status()} ${response.url()}`);
  }
});

const routes = [
  "/",
  "/agency/shonno-tuition",
  "/agency/shonno-tuition/circulars",
  "/agency/shonno-tuition/tutors",
  "/agency/shonno-tuition/about",
  "/agency/shonno-tuition/contact",
  "/login",
  "/register",
  "/forgot-password",
  "/privacy",
  "/terms",
  "/does-not-exist",
];

for (const route of routes) {
  consoleErrors.length = 0;
  pageErrors.length = 0;
  failedRequests.length = 0;
  cspViolations.length = 0;

  const response = await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
  const heading = await page.locator("h1").first().innerText().catch(() => "");
  const rootHtml = await page.locator("#root").innerHTML().catch(() => "");

  check(`P1 ${route} returns 200`, response?.status() === 200, `status=${response?.status()}`);
  check(`P2 ${route} renders content`, rootHtml.length > 400 && heading.length > 0, `heading="${heading.slice(0, 40)}"`);
  check(`P3 ${route} has no uncaught page error`, pageErrors.length === 0, pageErrors.join(" | ").slice(0, 160));
  check(`P4 ${route} has no console error`, consoleErrors.length === 0, consoleErrors.join(" | ").slice(0, 200));
  check(`P5 ${route} has no failed request`, failedRequests.length === 0, failedRequests.join(" | ").slice(0, 200));
  check(`P6 ${route} has no CSP violation`, cspViolations.length === 0, cspViolations.join(" | ").slice(0, 200));
}

// The workspace needs a session. Sign in through the real form.
consoleErrors.length = 0;
pageErrors.length = 0;
cspViolations.length = 0;
await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.getByLabel("Email address").fill("owner@shonno.tuitionbondhu.test");
await page.getByLabel("Password", { exact: true }).fill("DemoPass123!");
await page.getByRole("button", { name: "Sign in" }).click();
await page.waitForURL(/\/workspace/, { timeout: 20000 });
check("P7 signing in works in the production build", page.url().includes("/workspace"), page.url());

const workspaceRoutes = [
  "/workspace/agency",
  "/workspace/agency/circulars",
  "/workspace/agency/circulars/new",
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
for (const route of workspaceRoutes) {
  consoleErrors.length = 0;
  pageErrors.length = 0;
  cspViolations.length = 0;
  await page.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
  const bodyText = await page.locator("body").innerText();
  check(
    `P8 ${route} renders the workspace under the CSP`,
    pageErrors.length === 0 && cspViolations.length === 0 && bodyText.length > 60,
    `errors=${pageErrors.join("|")} csp=${cspViolations.join("|")}`,
  );
}

// The Bangla interface in the production build.
await page.goto(`${BASE}/agency/shonno-tuition`, { waitUntil: "networkidle" });
await page.getByRole("button", { name: "বাংলা" }).first().click();
await page.waitForTimeout(600);
const lang = await page.locator("html").getAttribute("lang");
const banglaText = await page.locator("body").innerText();
check("P9 the Bangla interface works in the production build", lang === "bn" && /[ঀ-৿]/.test(banglaText), `lang=${lang}`);

// The self-hosted font must actually load.
const fontLoaded = await page.evaluate(async () => {
  await document.fonts.ready;
  return document.fonts.check('16px "Noto Sans Bengali"');
});
check("P10 the bundled Bangla webfont is loaded", fontLoaded);

// Every internal link on the public portal must resolve.
await page.goto(`${BASE}/agency/shonno-tuition`, { waitUntil: "networkidle" });
const links = await page.locator("a[href^='/']").evaluateAll((nodes) =>
  nodes.map((node) => node.getAttribute("href")),
);
const unique = [...new Set(links)];
let broken = [];
for (const link of unique) {
  const res = await page.request.get(`${BASE}${link}`);
  if (res.status() >= 400) broken.push(`${link}=${res.status()}`);
}
check("P11 every internal link on the public portal resolves", broken.length === 0, broken.join(", "));

console.log(`\n=== PRODUCTION BROWSER CHECK: ${results.filter((r) => r.ok).length}/${results.length} passed ===`);
const failed = results.filter((r) => !r.ok);
if (failed.length) {
  console.log("FAILURES:");
  for (const f of failed) console.log(`  - ${f.name} :: ${f.detail}`);
  process.exitCode = 1;
}
await browser.close();
