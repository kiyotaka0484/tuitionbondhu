import { chromium } from "@playwright/test";

/**
 * Frontend quality audit: responsive layout at 360px, empty states, form
 * validation messages, error handling when the API is unreachable, and the
 * language switch on every screen.
 */
const BASE = process.argv[2] ?? "http://127.0.0.1:4100";
const results = [];
function check(name, ok, detail = "") {
  results.push({ name, ok, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  :: ${detail}` : ""}`);
}

const browser = await chromium.launch();

// --- 1. Mobile layout at 360 px -------------------------------------------
console.log("\n=== A. Mobile layout at 360 px ===");
const mobile = await browser.newContext({
  viewport: { width: 360, height: 780 },
  isMobile: true,
  hasTouch: true,
  deviceScaleFactor: 3,
});
const mp = await mobile.newPage();

async function overflow(page) {
  return page.evaluate(() => ({
    scrollWidth: document.documentElement.scrollWidth,
    clientWidth: document.documentElement.clientWidth,
    bodyScroll: document.body.scrollWidth,
  }));
}

const mobileRoutes = [
  "/",
  "/agency/shonno-tuition",
  "/agency/shonno-tuition/circulars",
  "/agency/shonno-tuition/tutors",
  "/login",
  "/register",
  "/forgot-password",
];
for (const route of mobileRoutes) {
  await mp.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
  const o = await overflow(mp);
  check(
    `A ${route} has no horizontal overflow at 360 px`,
    o.scrollWidth <= o.clientWidth + 1 && o.bodyScroll <= o.clientWidth + 1,
    `scroll=${o.scrollWidth} client=${o.clientWidth} body=${o.bodyScroll}`,
  );
}

// The workspace on a phone.
await mp.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await mp.getByLabel("Email address").fill("owner@shonno.tuitionbondhu.test");
await mp.getByLabel("Password", { exact: true }).fill("DemoPass123!");
await mp.getByRole("button", { name: "Sign in" }).click();
await mp.waitForURL(/\/workspace/, { timeout: 20000 });
for (const route of [
  "/workspace/agency",
  "/workspace/agency/circulars",
  "/workspace/agency/applications",
  "/workspace/agency/fees",
  "/workspace/agency/tutors",
  "/workspace/agency/branding",
]) {
  await mp.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
  const o = await overflow(mp);
  check(
    `A ${route} has no horizontal overflow at 360 px`,
    o.scrollWidth <= o.clientWidth + 1 && o.bodyScroll <= o.clientWidth + 1,
    `scroll=${o.scrollWidth} client=${o.clientWidth}`,
  );
}

// The mobile navigation opens and closes.
await mp.goto(`${BASE}/agency/shonno-tuition`, { waitUntil: "networkidle" });
const menuButton = mp.getByRole("button", { name: "Open navigation" });
check("A the mobile navigation button is visible", await menuButton.isVisible());
await menuButton.click();
check("A the mobile navigation opens", await mp.getByRole("link", { name: "Tuition circulars", exact: true }).isVisible());
await mp.getByRole("button", { name: "Close navigation" }).click();
check("A the mobile navigation closes", !(await mp.getByRole("link", { name: "Tuition circulars", exact: true }).isVisible()));

// Touch targets should be usable on a phone. An anchor that only wraps a
// button inherits the button's target, so the button is measured instead.
const smallTargets = await mp.evaluate(() => {
  const results = [];
  for (const el of document.querySelectorAll("button, a[href]")) {
    const target = el.tagName === "A" && el.querySelector("button") ? el.querySelector("button") : el;
    const rect = target.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) continue;
    if (rect.height < 24) {
      results.push(`${target.tagName}.${target.className.toString().slice(0, 30)} h=${Math.round(rect.height)}`);
    }
  }
  return results.slice(0, 6);
});
check("A every touch target is at least 24 px tall", smallTargets.length === 0, smallTargets.join(", "));

// --- 2. Form validation ---------------------------------------------------
console.log("\n=== B. Form validation and error handling ===");
const desktop = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const dp = await desktop.newPage();

await dp.goto(`${BASE}/register`, { waitUntil: "networkidle" });
await dp.getByRole("button", { name: "Create account" }).click();
await dp.waitForTimeout(700);
const registerErrors = await dp.locator('[role="alert"]').allInnerTexts();
check(
  "B1 an empty registration form shows validation messages",
  registerErrors.length > 0,
  registerErrors.join(" | ").slice(0, 150),
);

await dp.getByLabel("Email address").fill("not-an-email");
await dp.getByLabel("Password", { exact: true }).fill("short");
await dp.getByRole("button", { name: "Create account" }).click();
await dp.waitForTimeout(700);
const emailError = await dp.getByText("Enter a valid email address.").count();
const passwordError = await dp.getByText(/8 characters/).count();
check("B2 an invalid email is reported on the field", emailError > 0);
check("B3 a weak password is reported on the field", passwordError > 0);

await dp.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await dp.getByLabel("Email address").fill("owner@shonno.tuitionbondhu.test");
await dp.getByLabel("Password", { exact: true }).fill("WrongPassword123");
await dp.getByRole("button", { name: "Sign in" }).click();
await dp.waitForTimeout(1200);
const loginError = await dp.locator("text=Email or password is incorrect.").count();
check("B4 a wrong password shows a clear message", loginError > 0, `found=${loginError}`);

// --- 3. Empty states ------------------------------------------------------
console.log("\n=== C. Empty states ===");
await dp.goto(`${BASE}/login`, { waitUntil: "networkidle" });
await dp.getByLabel("Email address").fill("owner@universal.tuitionbondhu.test");
await dp.getByLabel("Password", { exact: true }).fill("DemoPass123!");
await dp.getByRole("button", { name: "Sign in" }).click();
await dp.waitForURL(/\/workspace/, { timeout: 20000 });
await dp.goto(`${BASE}/workspace/agency/circulars?status=CANCELLED`, { waitUntil: "networkidle" });
const emptyText = await dp.locator("body").innerText();
check(
  "C1 an empty circular list shows an empty state, not a blank page",
  /No circulars|empty/i.test(emptyText) && emptyText.length > 200,
  emptyText.slice(0, 90).replace(/\n/g, " "),
);

// A filter that matches nothing.
await dp.goto(`${BASE}/agency/shonno-tuition/circulars?q=zzzzzznotfound`, { waitUntil: "networkidle" });
const emptyPublic = await dp.locator("body").innerText();
check("C2 an empty public search shows an empty state", /No circulars|match these filters/i.test(emptyPublic));

// --- 4. Error handling when the API is unreachable ------------------------
console.log("\n=== D. Error handling ===");
const broken = await browser.newContext({ viewport: { width: 1280, height: 900 } });
const bp = await broken.newPage();
// Point the page at a port where nothing listens, but serve the real assets.
await broken.route("**/api/v1/**", (route) => route.abort("failed"));
await bp.goto(`${BASE}/agency/shonno-tuition`, { waitUntil: "domcontentloaded" });
await bp.waitForTimeout(2500);
const brokenBody = await bp.locator("body").innerText();
check(
  "D1 an unreachable API does not leave a blank page",
  brokenBody.length > 100,
  brokenBody.slice(0, 90).replace(/\n/g, " "),
);
check(
  "D2 the header still renders when the API is down",
  (await bp.getByRole("link", { name: /TuitionBondhu|টিউশনবন্ধু/ }).count()) > 0,
);

// --- 5. Language switching on every screen -------------------------------
console.log("\n=== E. Language switching ===");
for (const route of ["/agency/shonno-tuition", "/agency/shonno-tuition/circulars", "/login", "/register"]) {
  await dp.goto(`${BASE}${route}`, { waitUntil: "networkidle" });
  await dp.getByRole("button", { name: "বাংলা" }).first().click();
  await dp.waitForTimeout(500);
  const lang = await dp.locator("html").getAttribute("lang");
  const text = await dp.locator("body").innerText();
  const banglaShare = (text.match(/[ঀ-৿]/g) ?? []).length;
  const latinShare = (text.match(/[A-Za-z]/g) ?? []).length;
  check(
    `E ${route} switches to Bangla`,
    lang === "bn" && banglaShare > latinShare,
    `lang=${lang} bangla=${banglaShare} latin=${latinShare}`,
  );
  await dp.getByRole("button", { name: "EN" }).first().click();
  await dp.waitForTimeout(400);
  const back = await dp.locator("html").getAttribute("lang");
  check(`E ${route} switches back to English`, back === "en", `lang=${back}`);
}

// --- 6. Accessibility basics ---------------------------------------------
console.log("\n=== F. Accessibility basics ===");
await dp.goto(`${BASE}/agency/shonno-tuition`, { waitUntil: "networkidle" });
const unnamedButtons = await dp.evaluate(() =>
  [...document.querySelectorAll("button")]
    .filter((b) => !b.textContent?.trim() && !b.getAttribute("aria-label") && !b.getAttribute("title"))
    .map((b) => b.outerHTML.slice(0, 80)),
);
check("F1 every icon only button has an accessible name", unnamedButtons.length === 0, unnamedButtons.join(" | "));

const imagesWithoutAlt = await dp.evaluate(() =>
  [...document.querySelectorAll("img")].filter((i) => !i.hasAttribute("alt")).length,
);
check("F2 every image has an alt attribute", imagesWithoutAlt === 0, `count=${imagesWithoutAlt}`);

const inputsWithoutLabel = await dp.evaluate(() =>
  [...document.querySelectorAll("input, select, textarea")]
    .filter((el) => {
      if (el.getAttribute("aria-label") || el.getAttribute("aria-labelledby")) return false;
      if (el.id && document.querySelector(`label[for="${el.id}"]`)) return false;
      return !el.closest("label");
    })
    .map((el) => el.outerHTML.slice(0, 70)),
);
check("F3 every form control has a label", inputsWithoutLabel.length === 0, inputsWithoutLabel.join(" | "));

const headingOrder = await dp.evaluate(() => {
  const levels = [...document.querySelectorAll("h1,h2,h3,h4")].map((h) => Number(h.tagName[1]));
  const issues = [];
  for (let i = 1; i < levels.length; i += 1) {
    if (levels[i] - levels[i - 1] > 1) issues.push(`${levels[i - 1]}->${levels[i]}`);
  }
  return { count: levels.length, h1: levels.filter((l) => l === 1).length, issues };
});
check("F4 the page has exactly one h1", headingOrder.h1 === 1, `h1=${headingOrder.h1}`);
check("F5 the heading levels do not skip", headingOrder.issues.length === 0, headingOrder.issues.join(", "));

console.log(`\n=== FRONTEND QUALITY: ${results.filter((r) => r.ok).length}/${results.length} passed ===`);
const failed = results.filter((r) => !r.ok);
if (failed.length) {
  console.log("FAILURES:");
  for (const f of failed) console.log(`  - ${f.name} :: ${f.detail}`);
  process.exitCode = 1;
}
await browser.close();
