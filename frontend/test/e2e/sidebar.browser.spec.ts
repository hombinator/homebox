import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { login } from "./support/login";

const sidebar = (page: Page) => page.locator("[data-state][data-collapsible]").first();
const more = (page: Page) =>
  page.getByRole("navigation", { name: "Quick navigation" }).getByRole("button", { name: "More" });

async function scrollDown(page: Page) {
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50);
}

test.describe("sidebar", () => {
  test("edge button collapses and expands the menu", async ({ page }) => {
    await login(page);
    await page.getByRole("button", { name: "Collapse menu" }).click();
    await expect(sidebar(page)).toHaveAttribute("data-state", "collapsed");
    await page.getByRole("button", { name: "Expand menu" }).click();
    await expect(sidebar(page)).toHaveAttribute("data-state", "expanded");
  });

  test("menu button stays reachable after scrolling", async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 500 });
    await login(page);
    await scrollDown(page);
    const collapse = page.getByRole("button", { name: "Collapse menu" });
    await expect(collapse).toBeInViewport({ ratio: 1 });
    await collapse.click();
    await expect(sidebar(page)).toHaveAttribute("data-state", "collapsed");
  });

  test("phone shows the full menu after collapsing it on desktop", async ({ page }) => {
    await login(page);
    await page.getByRole("button", { name: "Collapse menu" }).click();
    await page.setViewportSize({ width: 375, height: 700 });
    await scrollDown(page);
    await expect(more(page)).toBeInViewport();
    await more(page).click();
    const menu = page.locator("[data-mobile='true']");
    await expect(menu.getByRole("link", { name: "Locations", exact: true })).toBeVisible();
    // The collection selector shrinks to an icon only in the collapsed desktop menu.
    await expect(menu.getByRole("combobox")).toHaveText(/\S/);
  });
});
