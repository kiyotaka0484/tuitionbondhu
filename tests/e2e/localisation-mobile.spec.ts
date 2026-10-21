import { expect, test } from "@playwright/test";
import { expectNoHorizontalOverflow, signIn, OWNER } from "./helpers.js";

test.describe("interface language", () => {
  test("the language switcher moves the interface between English and Bangla", async ({ page }) => {
    await page.goto(`/agency/${OWNER.tenant}`);

    const banglaButton = page.getByRole("button", { name: "বাংলা" }).first();
    const englishButton = page.getByRole("button", { name: "EN" }).first();
    await expect(banglaButton).toBeVisible();
    await expect(englishButton).toBeVisible();

    await banglaButton.click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("টিউটর", { timeout: 15_000 });
    await expect(page.locator("html")).toHaveAttribute("lang", "bn");

    await englishButton.click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("tutor", { timeout: 15_000 });
    await expect(page.locator("html")).toHaveAttribute("lang", "en");
  });

  test("the language preference survives a reload", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "বাংলা" }).first().click();
    await page.reload();
    await expect(page.locator("html")).toHaveAttribute("lang", "bn");
  });
});

test.describe("mobile layout", () => {
  test("the public portal has no horizontal overflow on a small screen", async ({ page }) => {
    await page.goto(`/agency/${OWNER.tenant}`);
    await expectNoHorizontalOverflow(page);

    await page.goto(`/agency/${OWNER.tenant}/circulars`);
    await expectNoHorizontalOverflow(page);
  });

  test("the agency workspace has no horizontal overflow on a small screen", async ({ page }) => {
    await signIn(page, OWNER.email, OWNER.password);
    await page.goto("/workspace/agency");
    await expectNoHorizontalOverflow(page);

    await page.goto("/workspace/agency/circulars");
    await expectNoHorizontalOverflow(page);
  });

  test("the navigation can be opened on a small screen", async ({ page, viewport }) => {
    test.skip(viewport.width > 800, "the navigation is always visible on a wide screen");
    await page.goto(`/agency/${OWNER.tenant}`);
    const menuButton = page.getByRole("button", { name: "Open navigation" });
    await expect(menuButton).toBeVisible();
    await menuButton.click();
    await expect(page.getByRole("link", { name: "Tuition circulars", exact: true })).toBeVisible({ timeout: 10_000 });
    await expectNoHorizontalOverflow(page);
  });
});
