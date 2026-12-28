import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { login } from "./support/login";

type EntityType = { id: string; isLocation: boolean; createdAt: string };
type Entity = { id: string; quantity: number; stockMode: string; stockLevel: number; stockMin: number };

test.describe("stock", () => {
  // SQLite rejects writes from parallel tests.
  test.describe.configure({ mode: "serial" });

  let headers: { Authorization: string };
  let name: string;
  let ids: string[];

  async function create(page: Page, label: string, isLocation: boolean, parentId: string | null, stock?: object) {
    const types = (await (await page.request.get("/api/v1/entity-types", { headers })).json()) as EntityType[];
    const type = types
      .filter(entityType => entityType.isLocation === isLocation)
      .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())[0]!;
    const created = await page.request.post("/api/v1/entities", {
      headers,
      data: { name: label, entityTypeId: type.id, parentId, quantity: 1, description: "", tagIds: [] },
    });
    expect(created.ok()).toBeTruthy();
    const { id } = (await created.json()) as Entity;
    ids.push(id);
    if (stock) {
      const patched = await page.request.patch(`/api/v1/entities/${id}`, { headers, data: { id, ...stock } });
      expect(patched.ok()).toBeTruthy();
    }
    return id;
  }

  const load = async (page: Page, id: string) =>
    (await (await page.request.get(`/api/v1/entities/${id}`, { headers })).json()) as Entity;

  test.beforeEach(async ({ page }) => {
    ids = [];
    name = `Glue ${randomUUID().slice(0, 8)}`;
    headers = await login(page);
  });

  test.afterEach(async ({ page }) => {
    for (const id of ids.reverse()) {
      await page.request.delete(`/api/v1/entities/${id}`, { headers });
    }
  });

  test("sets up a fill level and uses it up on the item page", async ({ page }) => {
    const cellar = await create(page, `Cellar ${name}`, true, null);
    const id = await create(page, name, false, cellar);

    await page.goto(`/item/${id}/edit`);
    await page.getByLabel("Track stock as").click();
    await page.getByRole("option", { name: "Fill level" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).first().click();
    await expect.poll(async () => (await load(page, id)).stockMode).toBe("level");

    await page.goto(`/item/${id}`);
    const stock = page.getByRole("group", { name: `Stock of ${name}` });
    await stock.getByRole("button", { name: "Increase quantity" }).click();
    await expect(stock.getByText("1 in reserve")).toBeVisible();

    // The reserve is still there, so nothing to buy yet.
    await stock.getByRole("button", { name: "Low", exact: true }).click();
    await expect(stock.getByRole("button", { name: "Low", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(stock.getByText("Restock")).toBeHidden();

    // Empty opens the next one.
    await stock.getByRole("button", { name: "Empty", exact: true }).click();
    await expect(stock.getByRole("button", { name: "Full", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(stock.getByText("0 in reserve")).toBeVisible();

    await stock.getByRole("button", { name: "Low", exact: true }).click();
    await expect(stock.getByText("Restock")).toBeVisible();
    expect(await load(page, id)).toMatchObject({ quantity: 1, stockLevel: 15 });
  });

  test("counts down on the card without opening the item", async ({ page }) => {
    const cellar = await create(page, `Cellar ${name}`, true, null);
    const id = await create(page, name, false, cellar, {
      quantity: 4,
      stockMode: "count",
      stockMin: 3,
      stockTarget: 10,
    });

    await page.goto(`/search?q=${encodeURIComponent(name)}`);
    const stock = page.getByRole("group", { name: `Stock of ${name}` });
    await expect(stock.getByText("4 of 10")).toBeVisible();
    await expect(stock.getByText("Restock")).toBeHidden();

    await stock.getByRole("button", { name: "Decrease quantity" }).click();
    await expect(stock.getByText("3 of 10")).toBeVisible();
    await expect(stock.getByText("Restock")).toBeVisible();
    await expect(page).toHaveURL(/\/search/);
    expect((await load(page, id)).quantity).toBe(3);
  });
});
