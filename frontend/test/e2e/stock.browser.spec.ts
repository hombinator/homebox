import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { useTestEntities } from "./support/entities";
import { login } from "./support/login";

test.describe("stock", () => {
  // SQLite rejects writes from parallel tests.
  test.describe.configure({ mode: "serial" });

  const entities = useTestEntities();
  let name: string;

  test.beforeEach(async ({ page }) => {
    entities.init(page, await login(page));
    name = `Glue ${randomUUID().slice(0, 8)}`;
  });
  test.afterEach(() => entities.cleanUp());

  test("sets up a fill level and uses it up on the item page", async ({ page }) => {
    const cellar = await entities.create(`Cellar ${name}`, true, null);
    const id = await entities.create(name, false, cellar);

    await page.goto(`/item/${id}/edit`);
    await page.getByLabel("Track stock as").click();
    await page.getByRole("option", { name: "Fill level" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).first().click();
    await expect.poll(async () => (await entities.load(id)).stockMode).toBe("level");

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
    expect(await entities.load(id)).toMatchObject({ quantity: 1, stockLevel: 15 });
  });

  test("counts down on the card without opening the item", async ({ page }) => {
    const cellar = await entities.create(`Cellar ${name}`, true, null);
    const id = await entities.create(name, false, cellar, {
      quantity: 4,
      stockMode: "count",
      stockMin: 3,
      stockTarget: 10,
    });

    await page.goto(`/search?q=${encodeURIComponent(name)}`);
    const stock = page.getByRole("group", { name: `Stock of ${name}` });
    await expect(stock.getByText("4 of 10")).toBeVisible();
    const row = page.getByRole("main").getByRole("listitem").filter({ hasText: name });
    await expect(row.getByText("Restock")).toBeHidden();

    await stock.getByRole("button", { name: "Decrease quantity" }).click();
    await expect(stock.getByText("3 of 10")).toBeVisible();
    await expect(row.getByText("Restock")).toBeVisible();
    await expect(page).toHaveURL(/\/search/);
    expect((await entities.load(id)).quantity).toBe(3);
  });
});
