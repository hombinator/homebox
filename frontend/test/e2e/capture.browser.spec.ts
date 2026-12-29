import { expect, test } from "@playwright/test";
import { login } from "./support/login";
import { useTestEntities } from "./support/entities";

test.describe("capturing items", () => {
  test.describe.configure({ mode: "serial" });

  const entities = useTestEntities();
  let name = "";
  let cellar = "";

  test.beforeEach(async ({ page }) => {
    entities.init(page, await login(page));
    name = crypto.randomUUID().slice(0, 8);
    cellar = await entities.create(`Cellar ${name}`, true, null);
  });
  test.afterEach(() => entities.cleanUp());

  test("captures one after the other, keeps the place and takes one back", async ({ page }) => {
    await page.goto(`/location/${cellar}`);
    await expect(page.getByRole("heading", { name: `Cellar ${name}`, level: 1 })).toBeVisible();
    await page.keyboard.press("Shift+Digit1");
    const dialog = page.getByRole("dialog", { name: "Add item" });
    const nameField = dialog.getByLabel(/^Name/);
    const place = dialog.getByRole("combobox", { name: "Location", exact: true });
    const next = dialog.getByRole("button", { name: "Save and next" });
    await expect(place).toContainText(`Cellar ${name}`);

    // Nothing is saved without a name.
    await next.click();
    await expect(dialog.getByRole("alert")).toHaveText("Give it a name first.");

    await nameField.fill(`Battery ${name}`);
    await dialog.getByText("Count", { exact: true }).click();
    await dialog.getByLabel("Now").fill("4");
    await dialog.getByLabel("Restock at").fill("2");
    await dialog.getByLabel("Target").fill("10");
    await nameField.press("Enter");
    await expect(dialog.getByRole("link", { name: `Battery ${name}` })).toBeVisible();
    await expect(nameField).toHaveValue("");
    await expect(nameField).toBeFocused();
    await expect(place).toContainText(`Cellar ${name}`);

    await nameField.fill(`Glue ${name}`);
    await dialog.getByText("Fill level", { exact: true }).click();
    await dialog.getByRole("button", { name: "Half full" }).click();
    await dialog.getByLabel("In reserve").fill("2");
    await next.click();
    await expect(dialog.getByText(`Half full, 2 in reserve, Cellar ${name}`)).toBeVisible();

    const captured = await entities.find(name);
    const battery = captured.find(item => item.name.startsWith("Battery"))!;
    expect(battery).toMatchObject({ quantity: 4, stockMode: "count", stockMin: 2, stockTarget: 10 });
    expect(captured.find(item => item.name.startsWith("Glue"))).toMatchObject({
      quantity: 3,
      stockMode: "level",
      stockLevel: 50,
    });

    // What is there already gets more of it instead of a double.
    await nameField.fill(`battery-${name}`);
    await dialog.getByText("Count", { exact: true }).click();
    await dialog.getByLabel("Now").fill("3");
    await dialog.getByRole("button", { name: `Add 3 to Battery ${name}` }).click();
    await expect(dialog.getByText(`3 added, Cellar ${name}`)).toBeVisible();
    expect((await entities.load(battery.id)).quantity).toBe(7);
    await dialog
      .getByRole("button", { name: `Undo Battery ${name}` })
      .first()
      .click();
    await expect(dialog.getByText(`3 added, Cellar ${name}`)).toBeHidden();
    expect((await entities.load(battery.id)).quantity).toBe(4);

    await dialog.getByRole("button", { name: `Undo Glue ${name}` }).click();
    await expect(dialog.getByRole("link", { name: `Glue ${name}` })).toBeHidden();
    await expect.poll(async () => (await entities.find(name)).length).toBe(1);

    // Elsewhere the last place is suggested.
    await dialog.getByRole("button", { name: "Close" }).click();
    await page.goto("/home");
    await expect(page.getByRole("main").getByRole("heading").first()).toBeVisible();
    await page.keyboard.press("Shift+Digit1");
    await expect(place).toContainText(`Cellar ${name}`);
    await expect(dialog.getByText("Same place as last time")).toBeVisible();
  });

  test("previews items next to the list and goes through them with the keyboard", async ({ page }) => {
    await page.setViewportSize({ width: 1400, height: 900 });
    await entities.create(`Pen A ${name}`, false, cellar, { stockMode: "count", quantity: 5 });
    await entities.create(`Pen B ${name}`, false, cellar);
    await page.goto(`/search?q=${name}`);

    const link = page.getByRole("main").getByRole("link", { name: `Pen A ${name}`, exact: true });
    await link.click();
    const preview = page.getByRole("region", { name: `Preview of Pen A ${name}` });
    await expect(preview).toBeVisible();
    await expect(page).toHaveURL(/\/search/);
    await preview.getByRole("button", { name: "Decrease quantity" }).click();
    await expect(preview.getByText("4 left")).toBeVisible();
    await expect(page.getByRole("group", { name: `Stock of Pen A ${name}` }).first()).toContainText("4 left");

    await link.focus();
    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("region", { name: `Preview of Pen B ${name}` })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("region", { name: /^Preview of/ })).toBeHidden();

    // Groups fold up, and stay so.
    await page.getByRole("button", { name: `Hide items in Cellar ${name}` }).click();
    await expect(link).toBeHidden();
    await page.reload();
    await page.getByRole("button", { name: `Show items in Cellar ${name}` }).click();

    // A second click opens the item, and without room for a preview the first one does.
    await link.click();
    await link.click();
    await expect(page).toHaveURL(/\/item\//);
    await page.setViewportSize({ width: 800, height: 900 });
    await page.goto(`/search?q=${name}`);
    await link.click();
    await expect(page).toHaveURL(/\/item\//);
  });

  test("quick filters show what to restock and what is new", async ({ page }) => {
    await entities.create(`Old ${name}`, false, cellar, { stockMode: "count", quantity: 1, stockMin: 2 });
    await entities.create(`New ${name}`, false, cellar);
    await page.goto(`/search?q=${name}`);
    const links = page.getByRole("main").getByRole("link", { name: new RegExp(`^(Old|New) ${name}$`) });
    await expect(links).toHaveText([`New ${name}`, `Old ${name}`]);

    await page.getByRole("button", { name: /^Restock/ }).click();
    await expect(links).toHaveText([`Old ${name}`]);
    await page.getByRole("button", { name: "Newly added" }).click();
    await expect(links).toHaveText([`New ${name}`, `Old ${name}`]);
    await expect(page.getByRole("heading", { name: `Cellar ${name} 2` })).toBeHidden();
    await page.getByRole("button", { name: "All", exact: true }).click();
    await expect(page).toHaveURL(/\/search$/);
  });

  test("folds up what is rarely needed on the edit page and saves it", async ({ page }) => {
    const id = await entities.create(`Drill ${name}`, false, cellar);
    await page.goto(`/item/${id}/edit`);
    await expect(page.getByRole("combobox", { name: "Location", exact: true })).toContainText(`Cellar ${name}`);
    const purchase = page.getByRole("button", { name: "Purchase Details" });
    await expect(purchase).toHaveAttribute("aria-expanded", "false");
    await purchase.click();
    await page.getByLabel("Purchased From").fill("Hardware store");
    await page.getByLabel("Purchase Price").fill("99.5");
    await page.getByLabel("Quantity", { exact: true }).fill("2");
    await page.getByRole("button", { name: "Save", exact: true }).first().click();
    await expect(page).toHaveURL(`/item/${id}`);
    expect(await entities.load(id)).toMatchObject({ purchaseFrom: "Hardware store", purchasePrice: 99.5, quantity: 2 });

    await page.goto(`/item/${id}/edit`);
    await expect(purchase).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("button", { name: "Sold Details" })).toHaveAttribute("aria-expanded", "false");
  });
});
