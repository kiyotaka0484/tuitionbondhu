import { expect, type Page } from "@playwright/test";

export const DEMO_PASSWORD = "DemoPass123!";

export const OWNER = {
  email: "owner@shonno.tuitionbondhu.test",
  password: DEMO_PASSWORD,
  tenant: "shonno-tuition",
};

export const STAFF = {
  email: "staff@shonno.tuitionbondhu.test",
  password: DEMO_PASSWORD,
  tenant: "shonno-tuition",
};

export const OTHER_OWNER = {
  email: "owner@universal.tuitionbondhu.test",
  password: DEMO_PASSWORD,
  tenant: "universal-tutor",
};

export const TUTOR = {
  email: "tutor.nusrat@tuitionbondhu.test",
  password: DEMO_PASSWORD,
};

export const GUARDIAN = {
  email: "guardian.salman@tuitionbondhu.test",
  password: DEMO_PASSWORD,
};

export const PLATFORM_ADMIN = {
  email: "admin@tuitionbondhu.test",
  password: DEMO_PASSWORD,
};

export async function signIn(page: Page, email: string, password: string): Promise<void> {
  await page.goto("/login");
  await page.getByLabel("Email address").fill(email);
  await page.getByLabel("Password", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/workspace/, { timeout: 30_000 });
}
export function uniqueSuffix(): string {
  return `${Date.now()}${Math.floor(Math.random() * 1000)}`;
}

/** Fails when the page is wider than the viewport, which means a horizontal scrollbar. */
export async function expectNoHorizontalOverflow(page: Page): Promise<void> {
  const overflow = await page.evaluate(() => {
    const doc = document.documentElement;
    return {
      scrollWidth: doc.scrollWidth,
      clientWidth: doc.clientWidth,
      bodyScrollWidth: document.body.scrollWidth,
    };
  });
  expect(overflow.scrollWidth, "the document must not be wider than the viewport").toBeLessThanOrEqual(
    overflow.clientWidth + 1,
  );
  expect(overflow.bodyScrollWidth, "the body must not be wider than the viewport").toBeLessThanOrEqual(
    overflow.clientWidth + 1,
  );
}
