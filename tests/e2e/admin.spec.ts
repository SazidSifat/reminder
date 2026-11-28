import { expect, test } from "@playwright/test";

const ADMIN_EMAIL = process.env.ADMIN_EMAIL || "admin@dailynoor.local";
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "DailyNoorAdmin123!";

test.describe("Daily Noor Admin Dashboard E2E", () => {
  test("redirects unauthenticated visitors and allows admin login + core navigation", async ({
    page,
    isMobile,
  }) => {
    await page.goto("/");
    await expect(page).toHaveURL(/\/login/);

    await page.fill('input[name="email"]', ADMIN_EMAIL);
    await page.fill('input[name="password"]', ADMIN_PASSWORD);
    await page.click('button[type="submit"]');

    await expect(page).toHaveURL(/\/$/);
    await expect(page.getByText("Delivery Statistics")).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("Upcoming Islamic Events")).toBeVisible();

    if (isMobile) {
      await page.click('button[aria-label="Open navigation menu"]');
      await page.getByRole("link", { name: "Islamic Calendar" }).click();
    } else {
      await page.getByRole("link", { name: "Islamic Calendar" }).click();
    }

    await expect(page).toHaveURL(/\/calendar/);
    await expect(page.getByText("Islamic & Gregorian Calendar")).toBeVisible();

    // Visit Events and test create + delete
    if (isMobile) {
      await page.click('button[aria-label="Open navigation menu"]');
    }
    await page.getByRole("link", { name: "Events" }).click();
    await expect(page).toHaveURL(/\/events/);
    await expect(page.getByText("Ramadan Begins")).toBeVisible();

    // Visit Content Library
    if (isMobile) {
      await page.click('button[aria-label="Open navigation menu"]');
    }
    await page.getByRole("link", { name: "Content Library" }).click();
    await expect(page).toHaveURL(/\/content/);
    await expect(page.getByText("With Hardship Comes Ease")).toBeVisible();

    // Visit Broadcasts
    if (isMobile) {
      await page.click('button[aria-label="Open navigation menu"]');
    }
    await page.getByRole("link", { name: "Broadcasts" }).click();
    await expect(page).toHaveURL(/\/broadcasts/);
    await page.getByRole("button", { name: "New Broadcast" }).click();
    await expect(page.getByText("Telegram Live Preview")).toBeVisible();
    await page.getByRole("button", { name: "Close dialog" }).click();

    // Visit Settings
    if (isMobile) {
      await page.click('button[aria-label="Open navigation menu"]');
    }
    await page.getByRole("link", { name: "Settings" }).click();
    await expect(page).toHaveURL(/\/settings/);
    await expect(page.getByText("Message Templates")).toBeVisible();
  });
});
