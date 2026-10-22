import { expect, test } from "@playwright/test";
import { GUARDIAN, OTHER_OWNER, OWNER, PLATFORM_ADMIN, STAFF, TUTOR, signIn, uniqueSuffix } from "./helpers.js";

/**
 * The core workflow of the product, from a tutor registering to a media fee
 * being recorded.
 */
test.describe("core tuition workflow", () => {
  test("a tutor registers and completes a profile", async ({ page }) => {
    const email = `e2e.tutor.${uniqueSuffix()}@tuitionbondhu.test`;

    await page.goto("/register");
    await page.getByLabel("I am joining as").selectOption("TUTOR");
    await page.getByLabel("Full name").fill("ইব্রাহিম টিউটর");
    await page.getByLabel("Email address").fill(email);
    await page.getByLabel("Mobile number").fill("01712345678");
    await page.getByLabel("Password", { exact: true }).fill("StrongPass123");
    await page.getByLabel("Confirm password").fill("StrongPass123");
    await page.getByRole("button", { name: "Create account" }).click();

    await page.waitForURL(/\/workspace/, { timeout: 30_000 });

    await page.goto("/workspace/tutor/profile");
    await page.getByLabel("University or institution").fill("University of Dhaka");
    await page.getByLabel("Department").fill("Mathematics");
    await page.getByLabel("Degree").fill("BSc");
    await page.getByLabel("Subjects you teach").fill("Mathematics, Physics");
    await page.getByLabel("Classes you teach").fill("SSC, HSC");
    await page.getByLabel("Teaching introduction").fill("আমি গণিত ও পদার্থবিজ্ঞান পড়াই।");
    await page.getByRole("button", { name: "Save", exact: true }).click();

    await expect(page.getByText("Saved", { exact: true })).toBeVisible({ timeout: 15_000 });

    await page.reload();
    await expect(page.getByLabel("Subjects you teach")).toHaveValue("Mathematics, Physics");
    await expect(page.getByLabel("University or institution")).toHaveValue("University of Dhaka");
  });

  test("an agency publishes a tuition circular", async ({ page }) => {
    await signIn(page, OWNER.email, OWNER.password);
    await page.goto("/workspace/agency/circulars/new");

    const title = `E2E Physics tuition ${uniqueSuffix()}`;
    await page.getByLabel("Title of the circular").fill(title);
    await page.getByLabel("Class or level").fill("HSC");
    await page.getByLabel("Subjects").fill("Physics, Chemistry");
    await page.getByLabel("Monthly salary (BDT)").fill("9500");
    await page.getByLabel("Area or locality").fill("Uttara");
    await page.getByRole("button", { name: "Save", exact: true }).click();

    await page.waitForURL(/\/workspace\/agency\/circulars$/, { timeout: 30_000 });
    await expect(page.getByText(title)).toBeVisible({ timeout: 20_000 });

    // Publish the circular that was just created.
    const row = page.getByTestId("circular-row").filter({ hasText: title });
    await row.getByRole("button", { name: "Publish" }).click();
    await expect(row.getByTestId("status-badge")).toHaveText("Published", { timeout: 20_000 });

    await page.goto(`/agency/${OWNER.tenant}/circulars`);
    await expect(page.getByText(title)).toBeVisible({ timeout: 20_000 });
  });

  test("a tutor discovers a circular and applies for it", async ({ page }) => {
    const title = `E2E Discoverable tuition ${uniqueSuffix()}`;

    await signIn(page, OWNER.email, OWNER.password);
    await page.goto("/workspace/agency/circulars/new");
    await page.getByLabel("Title of the circular").fill(title);
    await page.getByLabel("Class or level").fill("SSC");
    await page.getByLabel("Subjects").fill("Mathematics");
    await page.getByLabel("Monthly salary (BDT)").fill("8000");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.waitForURL(/\/workspace\/agency\/circulars$/, { timeout: 30_000 });
    const row = page.getByTestId("circular-row").filter({ hasText: title });
    await row.getByRole("button", { name: "Publish" }).click();
    await expect(row.getByTestId("status-badge")).toHaveText("Published", { timeout: 20_000 });

    await signIn(page, TUTOR.email, TUTOR.password);

    await page.goto(`/agency/${OWNER.tenant}/circulars?q=${encodeURIComponent("E2E Discoverable")}`);
    await expect(page.getByText(title).first()).toBeVisible({ timeout: 20_000 });
    await page.getByRole("link", { name: "View details" }).first().click();
    await page.waitForURL(/\/circulars\//, { timeout: 20_000 });

    await page.getByLabel("Why are you a good fit?").fill("I teach mathematics for SSC students.");
    await page.getByRole("button", { name: "Apply for this tuition" }).click();

    await page.goto("/workspace/tutor/applications");
    await expect(page.getByText(title).first()).toBeVisible({ timeout: 20_000 });
  });

  test("agency staff reviews and shortlists a tutor", async ({ page }) => {
    await signIn(page, STAFF.email, STAFF.password);
    await page.goto("/workspace/agency/applications");

    const tutorRow = page.getByText("নুসরাত জাহান").first();
    await expect(tutorRow).toBeVisible({ timeout: 20_000 });
    await tutorRow.click();

    await expect(page.getByRole("dialog")).toBeVisible({ timeout: 15_000 });
    await page.getByRole("button", { name: "Shortlist", exact: true }).click();
    await expect(page.getByText("The application status was updated.")).toBeVisible({ timeout: 20_000 });

    await page.goto("/workspace/agency/applications");
    const shortlisted = page.getByTestId("application-row").filter({ hasText: "Shortlisted" });
    await expect(shortlisted.first()).toBeVisible({ timeout: 20_000 });
  });

  test("the agency records a placement", async ({ page }) => {
    const title = `E2E Placement ${uniqueSuffix()}`;

    // The agency publishes a circular.
    await signIn(page, OWNER.email, OWNER.password);
    await page.goto("/workspace/agency/circulars/new");
    await page.getByLabel("Title of the circular").fill(title);
    await page.getByLabel("Class or level").fill("SSC");
    await page.getByLabel("Subjects").fill("Mathematics");
    await page.getByLabel("Monthly salary (BDT)").fill("8500");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await page.waitForURL(/\/workspace\/agency\/circulars$/, { timeout: 30_000 });
    const circularRow = page.getByTestId("circular-row").filter({ hasText: title });
    await circularRow.getByRole("button", { name: "Publish" }).click();
    await expect(circularRow.getByTestId("status-badge")).toHaveText("Published", { timeout: 20_000 });

    // The tutor applies.
    await signIn(page, TUTOR.email, TUTOR.password);
    await page.goto(`/agency/${OWNER.tenant}/circulars?q=${encodeURIComponent("E2E Placement")}`);
    await page.getByRole("link", { name: "View details" }).first().click();
    await page.waitForURL(/\/circulars\//, { timeout: 20_000 });
    await page.getByRole("button", { name: "Apply for this tuition" }).click();
    await expect(page.getByText("The application status was updated.")).toBeVisible({ timeout: 20_000 });

    // The agency shortlists the application and records a placement.
    await signIn(page, OWNER.email, OWNER.password);
    await page.goto("/workspace/agency/applications");
    const applicationRow = page.getByTestId("application-row").filter({ hasText: "নুসরাত জাহান" }).first();
    await applicationRow.click();
    await page.getByRole("button", { name: "Shortlist", exact: true }).click();
    await expect(page.getByText("The application status was updated.")).toBeVisible({ timeout: 20_000 });

    await page.goto("/workspace/agency/placements");
    await page.getByRole("button", { name: "Record a placement" }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible({ timeout: 15_000 });
    await dialog.getByTestId("placement-candidate").filter({ hasText: title }).click();
    await dialog.getByLabel("Agreed salary (BDT)").fill("8500");
    const startDate = new Date(Date.now() + 10 * 86400000).toISOString().slice(0, 10);
    await dialog.getByLabel("Start date").fill(startDate);
    await dialog.getByLabel("Guardian").selectOption({ index: 1 });
    await dialog.getByRole("button", { name: "Confirm" }).click();

    await expect(page.getByText("The placement was recorded and the media fee was calculated.")).toBeVisible({
      timeout: 20_000,
    });
    await expect(page.getByText("নুসরাত জাহান").first()).toBeVisible({ timeout: 20_000 });
  });

  test("a fee can only be marked as paid with a payment reference", async ({ page }) => {
    // The universal agency has a fee that was agreed but not paid yet.
    await signIn(page, OTHER_OWNER.email, OTHER_OWNER.password);
    await page.goto("/workspace/agency/fees");

    const payButton = page.getByRole("button", { name: "Mark as paid" }).first();
    await expect(payButton).toBeVisible({ timeout: 20_000 });

    await page.getByLabel("Payment method").first().selectOption("BKASH");
    await page.getByLabel("Payment reference").first().fill("");
    await payButton.click();
    await expect(page.getByText(/A payment method and a payment reference/)).toBeVisible({ timeout: 20_000 });

    await page.getByLabel("Payment reference").first().fill("E2E-TX-0001");
    await payButton.click();
    await expect(page.getByText("The payment was recorded.")).toBeVisible({ timeout: 20_000 });
  });

  test("a guardian manages a tuition request", async ({ page }) => {
    await signIn(page, GUARDIAN.email, GUARDIAN.password);
    await page.goto("/workspace/guardian/requests/new");

    const title = `E2E Guardian request ${uniqueSuffix()}`;
    await page.getByLabel("What do you need?").fill(title);
    await page.getByLabel("Class or level").fill("HSC");
    await page.getByLabel("Subjects").fill("Physics");
    await page.getByLabel("Budget up to (BDT)").fill("12000");
    await page.getByLabel("Details").fill("Looking for a patient physics teacher.");
    await page.getByRole("button", { name: "Submit" }).click();

    await page.waitForURL(/\/workspace\/guardian\/requests$/, { timeout: 30_000 });
    await expect(page.getByText(title)).toBeVisible({ timeout: 20_000 });
  });
});

test.describe("access control", () => {
  test("a platform administrator is redirected away from agency analytics", async ({ page }) => {
    await signIn(page, PLATFORM_ADMIN.email, PLATFORM_ADMIN.password);
    await page.goto("/workspace/agency/analytics");

    await page.waitForURL(/\/workspace\/platform$/, { timeout: 20_000 });
    await expect(page.getByText("Something went wrong")).toHaveCount(0);
  });

  test("an unauthorised visitor cannot open a restricted page", async ({ page }) => {
    await page.goto("/workspace/agency/circulars");
    await page.waitForURL(/\/login/, { timeout: 20_000 });
    await expect(page.getByLabel("Email address")).toBeVisible();
  });

  test("one agency cannot see another agency's tutors", async ({ page }) => {
    await signIn(page, OTHER_OWNER.email, OTHER_OWNER.password);
    await page.goto("/workspace/agency/tutors");

    await expect(page.getByText("নুসরাত জাহান")).toHaveCount(0, { timeout: 20_000 });
    await expect(page.getByText("Tanvir Ahmed")).toHaveCount(0, { timeout: 20_000 });
  });

  test("a staff member cannot open the owner only branding page", async ({ page }) => {
    await signIn(page, STAFF.email, STAFF.password);
    await page.goto("/workspace/agency/branding");

    await expect(page.getByText("You do not have access to this page", { exact: true })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByLabel("Agency name")).toHaveCount(0);
  });

  test("a staff member cannot see the staff management page", async ({ page }) => {
    await signIn(page, STAFF.email, STAFF.password);
    await page.goto("/workspace/agency/staff");
    await expect(page.getByText("You do not have access to this page", { exact: true })).toBeVisible({ timeout: 20_000 });
  });
});

test.describe("public portal privacy", () => {
  test("the public landing page exposes a working Live Demo link", async ({ page }) => {
    await page.goto("/");

    const liveDemo = page.getByRole("link", { name: /Live Demo/i }).first();
    await expect(liveDemo).toBeVisible();
    await expect(liveDemo).toHaveAttribute("href", "/login");
  });

  test("a public circular does not reveal guardian contact details", async ({ page }) => {
    await page.goto(`/agency/${OWNER.tenant}/circulars`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 20_000 });

    const body = await page.locator("body").innerText();
    expect(body).not.toContain("0171");
    expect(body).not.toContain("0181");
    expect(body).not.toContain("0191");
    expect(body).not.toContain("মোহাম্মদ সালমান");
  });

  test("the public portal works without an account", async ({ page }) => {
    await page.goto(`/agency/${OWNER.tenant}`);
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible({ timeout: 20_000 });
    await expect(page.getByRole("link", { name: "Sign in" }).first()).toBeVisible();
  });
});
