import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { login } from "./support/login";

type EntityType = { id: string; name: string; isLocation: boolean; createdAt: string };

test.describe("containers in a location", () => {
  const created: string[] = [];
  let headers: { Authorization: string };

  async function post<T>(page: Page, path: string, data: object): Promise<T> {
    const res = await page.request.post(`/api/v1${path}`, { headers, data });
    expect(res.ok()).toBeTruthy();
    return (await res.json()) as T;
  }

  test.afterEach(async ({ page }) => {
    // Newest first, so nothing is deleted before what it contains.
    for (const path of created.reverse()) await page.request.delete(`/api/v1${path}`, { headers });
    created.length = 0;
  });

  test("shows boxes with their contents and creates new ones", async ({ page }) => {
    headers = await login(page);

    const types = (await (await page.request.get("/api/v1/entity-types", { headers })).json()) as EntityType[];
    const oldest = (isLocation: boolean) =>
      types
        .filter(type => type.isLocation === isLocation)
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())[0]!;

    // Sorts before "Location", so it would become the default if order mattered.
    const typeName = `Crate ${Date.now()}`;
    const crateType = await post<{ id: string }>(page, "/entity-types", {
      name: typeName,
      description: "",
      isLocation: true,
    });
    created.push(`/entity-types/${crateType.id}`);

    const entity = async (name: string, entityTypeId: string, parentId: string | null) => {
      const { id } = await post<{ id: string }>(page, "/entities", {
        name,
        entityTypeId,
        parentId,
        quantity: 1,
        description: "",
        tagIds: [],
      });
      created.push(`/entities/${id}`);
      return id;
    };
    const cellar = await entity("E2E Cellar", oldest(true).id, null);
    await entity("E2E Ladder", oldest(false).id, cellar);
    const crate = await entity("E2E Crate", crateType.id, cellar);
    await entity("E2E Cable", oldest(false).id, crate);

    await page.goto(`/location/${cellar}`);
    await expect(page.getByRole("link", { name: /E2E Crate.*E2E Cable/ })).toBeVisible();
    await expect(page.getByText("Items in total: 2")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Loose Items" })).toBeVisible();

    await page.getByRole("button", { name: `Create ${typeName}` }).click();
    const dialog = page.getByRole("dialog");
    await expect(dialog.getByText("E2E Cellar")).toBeVisible();
    await dialog.getByRole("textbox").first().fill("E2E New Crate");
    await dialog.getByRole("button", { name: "Create", exact: true }).click();
    // The card shows up on this page first, so wait for the new crate's own page.
    await expect(page.getByRole("heading", { name: "E2E New Crate", level: 1 })).toBeVisible();
    await expect(page).not.toHaveURL(new RegExp(cellar));
    created.push(`/entities/${new URL(page.url()).pathname.split("/").pop()}`);

    // A plain new location still gets the default type.
    await page.goto(`/location/${cellar}`);
    await expect(page.getByRole("link", { name: /E2E New Crate/ })).toBeVisible();
    await page.keyboard.press("Shift+Digit2");
    await expect(page.getByRole("dialog").getByText(`${oldest(true).name} Name`)).toBeVisible();
  });
});
