import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { useTestEntities } from "./support/entities";
import { login } from "./support/login";

test.describe("finding and overview", () => {
  // SQLite rejects writes from parallel tests.
  test.describe.configure({ mode: "serial" });

  const entities = useTestEntities();
  let name: string;
  let cellar: string;

  test.beforeEach(async ({ page }) => {
    entities.init(page, await login(page));
    name = randomUUID().slice(0, 8);
    cellar = await entities.create(`Cellar ${name}`, true, null);
  });
  test.afterEach(() => entities.cleanUp());

  test("search opens with a shortcut, previews and changes stock, and opens the item", async ({ page }) => {
    const id = await entities.create(`Glue ${name}`, false, cellar, { stockMode: "level", stockLevel: 100 });

    await page.keyboard.press("/");
    const search = page.getByRole("dialog", { name: "Search" });
    const input = search.getByRole("combobox", { name: "Search" });
    await expect(input).toBeFocused();
    await input.fill(name);
    await expect(search.getByRole("option", { name: `Glue ${name}` })).toHaveAttribute("aria-selected", "true");
    await expect(search.getByRole("option", { name: `Cellar ${name}`, exact: true })).toBeVisible();

    await search
      .getByRole("group", { name: `Stock of Glue ${name}` })
      .getByRole("button", { name: "Low" })
      .click();
    await expect.poll(async () => (await entities.load(id)).stockLevel).toBe(15);

    // Arrows still work after clicking in the preview.
    await page.keyboard.press("ArrowDown");
    await expect(search.getByRole("option", { name: `Cellar ${name}`, exact: true })).toHaveAttribute(
      "aria-selected",
      "true"
    );
    await input.press("ArrowUp");
    await input.press("Enter");
    await expect(page).toHaveURL(`/item/${id}`);
    await expect(search).toBeHidden();
  });

  test("shortcut opens and closes the search, and all results open as a list", async ({ page }) => {
    await entities.create(`Lamp ${name}`, false, cellar);
    const search = page.getByRole("dialog", { name: "Search" });
    await page.keyboard.press("ControlOrMeta+k");
    await expect(search).toBeVisible();
    await page.keyboard.press("ControlOrMeta+k");
    await expect(search).toBeHidden();
    await page.keyboard.press("ControlOrMeta+k");
    await search.getByRole("combobox", { name: "Search" }).fill(`Lamp ${name}`);
    await page.keyboard.press("ControlOrMeta+Enter");
    await expect(page).toHaveURL(/\/search\?q=Lamp/);
    await expect(page.getByRole("link", { name: `Lamp ${name}` })).toBeVisible();
  });

  test("shows bulk actions only for a selection, which survives a reload of the list", async ({ page }) => {
    await entities.create(`Pen A ${name}`, false, cellar, { stockMode: "count", quantity: 5 });
    await entities.create(`Pen B ${name}`, false, cellar);
    await page.goto(`/search?q=${name}`);

    await expect(page.getByRole("heading", { name: `Cellar ${name} 2` })).toBeVisible();
    await expect(page.getByRole("button", { name: "Move", exact: true })).toBeHidden();
    await page.getByRole("checkbox", { name: `Select Pen B ${name}` }).click();
    await expect(page.getByText("1 selected")).toBeVisible();
    await expect(page.getByRole("button", { name: "Move", exact: true })).toBeVisible();

    // Changing stock reloads the list.
    const reloaded = page.waitForResponse(response => response.url().includes("/api/v1/entities?q="));
    await page
      .getByRole("group", { name: `Stock of Pen A ${name}` })
      .getByRole("button", { name: "Decrease quantity" })
      .click();
    await reloaded;
    await expect(page.getByText("4 left").first()).toBeVisible();
    await expect(page.getByRole("checkbox", { name: `Select Pen B ${name}` })).toBeChecked();
    await expect(page.getByRole("checkbox", { name: `Select Pen A ${name}` })).not.toBeChecked();
    await page.getByRole("button", { name: "Clear selection" }).click();
    await expect(page.getByRole("button", { name: "Move", exact: true })).toBeHidden();
  });

  test("pages through grouped items without losing any", async ({ page }) => {
    const attic = await entities.create(`Attic ${name}`, true, null);
    for (let i = 0; i < 7; i++) {
      await entities.create(`Nail ${i} ${name}`, false, i % 2 ? attic : cellar);
      await entities.create(`Bolt ${i} ${name}`, false, i % 2 ? attic : cellar);
    }
    // The page size belongs to the user, so later tests would see it too.
    const settings = await entities.settings();
    await page.goto(`/search?q=${name}`);
    await page.getByRole("button", { name: "Table settings" }).click();
    await page.getByRole("combobox", { name: "Rows per page" }).click();
    await page.getByRole("option", { name: "12", exact: true }).click();
    await page.getByRole("dialog", { name: "Table settings" }).getByRole("button", { name: "Close" }).click();

    const links = page.getByRole("main").getByRole("link", { name: /^(Nail|Bolt) \d/ });
    await expect(links).toHaveCount(12);
    const first = await links.allTextContents();
    await page.getByRole("button", { name: "Page 2", exact: true }).click();
    await expect(links).toHaveCount(2);
    await expect(page.getByRole("heading", { name: `Cellar ${name} 8` })).toBeVisible();
    expect(new Set([...first, ...(await links.allTextContents())]).size).toBe(14);
    await entities.saveSettings(settings);
  });

  test("bought things leave the shopping list on the overview", async ({ page }) => {
    const id = await entities.create(`Milk ${name}`, false, cellar, {
      stockMode: "count",
      quantity: 1,
      stockMin: 2,
      stockTarget: 6,
    });
    await page.goto("/home");
    await page.getByRole("button", { name: `Bought: Milk ${name}` }).click();
    await expect(page.getByRole("button", { name: `Bought: Milk ${name}` })).toBeHidden();
    expect((await entities.load(id)).quantity).toBe(6);
  });

  test("puts a room on a floor of the house and takes it off again", async ({ page }) => {
    await entities.create(`Jar ${name}`, false, cellar);
    await page.goto("/locations");
    const house = page.getByTestId("house");
    await house.getByRole("button", { name: new RegExp(`^Cellar ${name}`) }).click();
    await expect(house.getByRole("link", { name: `Jar ${name}` })).toBeVisible();

    await house.getByRole("combobox", { name: "Floor" }).click();
    await page.getByRole("option", { name: "2. basement" }).click();
    await expect(house.getByRole("list", { name: "2. basement" }).getByText(`Cellar ${name}`)).toBeVisible();
    expect((await entities.load(cellar)).floor).toBe(-2);

    // Saving the edit page keeps the floor, and removes it if asked to.
    await page.goto(`/location/${cellar}/edit`);
    await expect(page.getByRole("combobox", { name: "Floor" })).toHaveText("2. basement");
    await page.getByRole("button", { name: "Save", exact: true }).first().click();
    await expect(page).toHaveURL(`/location/${cellar}`);
    expect((await entities.load(cellar)).floor).toBe(-2);

    await page.goto(`/location/${cellar}/edit`);
    await page.getByRole("combobox", { name: "Floor" }).click();
    await page.getByRole("option", { name: "No floor" }).click();
    await page.getByRole("button", { name: "Save", exact: true }).first().click();
    await expect(page).toHaveURL(`/location/${cellar}`);
    expect((await entities.load(cellar)).floor).toBeUndefined();
  });
});
