import { chromium } from "@playwright/test";

/**
 * Checks the sign in behaviour in a real browser against the production
 * runtime, with and without the Secure cookie flag, because the Compose file
 * defaults COOKIE_SECURE to true and the documented local quick start serves
 * plain HTTP.
 */
const BASE = process.argv[2] ?? "http://127.0.0.1:4200";
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  :: ${detail}` : ""}`);
}

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const page = await context.newPage();

await page.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await page.getByLabel("Email address").fill("owner@shonno.tuitionbondhu.test");
await page.getByLabel("Password", { exact: true }).fill("DemoPass123!");
await page.getByRole("button", { name: "Sign in" }).click();

let signedIn = false;
try {
  await page.waitForURL(/\/workspace/, { timeout: 15000 });
  signedIn = true;
} catch {
  signedIn = false;
}
check("A1 the browser can sign in over plain HTTP", signedIn, signedIn ? page.url() : "stayed on the sign in page");

const cookies = await context.cookies();
const session = cookies.find((c) => c.name === "tb_session");
const csrf = cookies.find((c) => c.name === "tb_csrf");
check("A2 the browser stored the session cookie", Boolean(session), session ? `secure=${session.secure} sameSite=${session.sameSite}` : "not stored");
check("A3 the browser stored the CSRF cookie", Boolean(csrf), csrf ? `secure=${csrf.secure}` : "not stored");

if (signedIn) {
  await page.goto(`${BASE}/workspace/agency`, { waitUntil: "networkidle" });
  const body = await page.locator("body").innerText();
  check("A4 the workspace loads with the stored session", body.includes("Dashboard") || body.includes("ড্যাশবোর্ড"), `${body.length} chars`);
}

await browser.close();
console.log(`\n=== BROWSER SIGN IN: ${results.filter((r) => r.ok).length}/${results.length} passed ===`);
if (results.some((r) => !r.ok)) process.exitCode = 1;
