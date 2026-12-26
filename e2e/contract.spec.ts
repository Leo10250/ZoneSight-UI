import { test, expect } from "@playwright/test";

test("the dashboard works with the real ZoneSight API", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.goto("/", { waitUntil: "domcontentloaded" });
  await page.getByLabel("Server password").fill("test-only");
  await page.getByRole("button", { name: "Sign in" }).click();

  await expect(page.locator(".stat")).toHaveText("1");
  await expect(page.getByAltText("Live camera")).toHaveJSProperty(
    "naturalWidth",
    320,
  );
  await expect(page.locator(".events")).toContainText("#7");
  await page.getByRole("button", { name: "Edit zones" }).click();
  await page.getByLabel("Zone name").fill("Front door");
  await page.getByRole("button", { name: "Save changes" }).click();
  await expect(page.locator(".zone-list")).toContainText("Front door");

  await page.getByRole("link", { name: "History", exact: true }).click();
  await expect(page.locator(".events")).toContainText("#7");
  await page.getByRole("link", { name: "Analytics" }).click();
  await expect(page.locator(".summary")).toBeVisible();
  await page.getByRole("link", { name: "Live", exact: true }).click();
  await expect(page.locator(".zone-list")).toContainText("Front door");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(page.getByLabel("Server password")).toBeVisible();
  expect(errors).toEqual([]);
});
