import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { useTestEntities } from "./support/entities";
import { login } from "./support/login";

test.describe("history", () => {
  // SQLite rejects writes from parallel tests.
  test.describe.configure({ mode: "serial" });
  // In WebKit, requests through the service worker don't reach page.route.
  test.use({ serviceWorkers: "block" });

  const entities = useTestEntities();
  let headers: { Authorization: string };
  let name: string;
  let cellar: string;

  test.beforeEach(async ({ page }) => {
    headers = await login(page);
    entities.init(page, headers);
    name = `Eggs ${randomUUID().slice(0, 8)}`;
    cellar = await entities.create(`Cellar ${name}`, true, null);
  });
  test.afterEach(() => entities.cleanUp());

  test("counts every quick tap and combines them into one entry that can be undone", async ({ page }) => {
    const id = await entities.create(name, false, cellar, { quantity: 6, stockMode: "count", stockMin: 1 });

    await page.goto(`/item/${id}`);
    const less = page
      .getByRole("group", { name: `Stock of ${name}` })
      .getByRole("button", { name: "Decrease quantity" });
    await expect(less).toBeVisible();
    // Slower than the taps.
    await page.route("**/api/v1/entities/*", async route => {
      if (route.request().method() === "PATCH") await new Promise(resolve => setTimeout(resolve, 300));
      await route.continue();
    });
    for (let i = 0; i < 3; i++) await less.click();
    await expect.poll(async () => (await entities.load(id)).quantity).toBe(3);

    await page.getByRole("link", { name: "History", exact: true }).last().click();
    await expect(page).toHaveURL(new RegExp(`/item/${id}/history$`));
    const entry = page.getByRole("main").getByRole("listitem").filter({ hasText: "used" });
    await expect(entry).toHaveCount(1);
    await expect(entry.getByText("3 times")).toBeVisible();
    await expect(page.getByRole("img", { name: `Stock of ${name} over the last 4 weeks` })).toBeVisible();

    await entry.getByRole("button", { name: `Undo: ${name}` }).click();
    await expect(page.getByRole("main").getByText("undone by Demo")).toBeVisible();
    await expect(page.getByRole("button", { name: `Undo: ${name}` }).filter({ hasText: "Undo" })).toHaveCount(1);
    expect((await entities.load(id)).quantity).toBe(6);
  });

  test("shows moves and deleted items to everyone and can be filtered", async ({ page }) => {
    const garage = await entities.create(`Garage ${name}`, true, null);
    const id = await entities.create(name, false, cellar, { parentId: garage });

    await page.goto("/history");
    const entries = page.getByRole("main").getByRole("listitem").filter({ hasText: name });
    const moved = entries.filter({ hasText: "moved" });
    await expect(moved).toContainText(`Cellar ${name} → Garage ${name}`);

    await page.getByRole("button", { name: "Moved", exact: true }).click();
    await expect(entries).toHaveCount(1);
    await moved.getByRole("button", { name: `Undo: ${name}` }).click();
    await expect(moved.or(entries.filter({ hasText: "undone by" }))).toHaveCount(1);
    await expect(moved).toHaveCount(0);

    // Arrives without reloading the page.
    await page.getByRole("button", { name: "New and deleted" }).click();
    await page.request.delete(`/api/v1/entities/${id}`, { headers });
    const deleted = entries.filter({ hasText: `${name} deleted` });
    await expect(deleted).toBeVisible();
    await expect(deleted.getByRole("link")).toHaveCount(0);

    await page.goto("/home");
    await expect(page.getByRole("main").getByText(`${name} deleted`)).toBeVisible();
  });

  test("refuses to undo what was changed again since", async ({ page }) => {
    const id = await entities.create(name, false, cellar, { stockMin: 2 });
    // Somebody else is faster than the click, and the page doesn't know yet.
    await page.route("**/api/v1/history/*/undo", async route => {
      await page.request.patch(`/api/v1/entities/${id}`, { headers, data: { id, stockMin: 5 } });
      await route.continue();
    });

    await page.goto(`/item/${id}/history`);
    const undo = page.getByRole("button", { name: `Undo: ${name}` });
    await expect(undo).toHaveCount(1);
    await undo.click();
    await expect(page.getByText("This can't be undone, as it was changed again since")).toBeVisible();
    expect((await entities.load(id)).stockMin).toBe(5);
  });
});
