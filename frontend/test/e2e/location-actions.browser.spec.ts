import { randomUUID } from "node:crypto";
import type { Page } from "@playwright/test";
import { expect, test } from "@playwright/test";
import { login } from "./support/login";

type EntityType = { id: string; isLocation: boolean; createdAt: string };
type Entity = { id: string; name: string; parent?: { id: string } | null };

test.describe("location actions", () => {
  // Each test writes several times in a row, which SQLite rejects in parallel.
  test.describe.configure({ mode: "serial" });

  let headers: { Authorization: string };
  let run: string;
  let typeId: string;
  let ids: Record<"cellar" | "attic" | "crate" | "cable" | "adapter", string>;

  // By name, because the Nuxt DevTools add a dialog of their own in dev mode.
  const dialog = (page: Page) => page.getByRole("dialog", { name: new RegExp(run) });

  const name = (label: string) => `${label} ${run}`;

  async function post<T>(page: Page, path: string, data: object): Promise<T> {
    const res = await page.request.post(`/api/v1${path}`, { headers, data });
    expect(res.ok()).toBeTruthy();
    return (await res.json()) as T;
  }

  const status = async (page: Page, id: string) =>
    (await page.request.get(`/api/v1/entities/${id}`, { headers })).status();

  const parentOf = async (page: Page, id: string) =>
    ((await (await page.request.get(`/api/v1/entities/${id}`, { headers })).json()) as Entity).parent?.id;

  async function choose(page: Page, location: string, action: string) {
    await page.getByRole("button", { name: `Actions for ${location}`, exact: true }).click();
    await page.getByRole("menuitem", { name: action }).click();
  }

  test.beforeEach(async ({ page }) => {
    run = randomUUID().slice(0, 8);
    headers = await login(page);

    const types = (await (await page.request.get("/api/v1/entity-types", { headers })).json()) as EntityType[];
    const oldest = (isLocation: boolean) =>
      types
        .filter(type => type.isLocation === isLocation)
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())[0]!.id;
    typeId = (await post<Entity>(page, "/entity-types", { name: name("Crates"), description: "", isLocation: true }))
      .id;

    const entity = async (label: string, entityTypeId: string, parentId: string | null) =>
      (
        await post<Entity>(page, "/entities", {
          name: name(label),
          entityTypeId,
          parentId,
          quantity: 1,
          description: "",
          tagIds: [],
        })
      ).id;
    const cellar = await entity("Cellar", oldest(true), null);
    const attic = await entity("Attic", oldest(true), null);
    const crate = await entity("Crate", typeId, cellar);
    const cable = await entity("Cable", oldest(false), crate);
    const adapter = await entity("Adapter", oldest(false), cable);
    ids = { cellar, attic, crate, cable, adapter };

    await page.goto(`/containers/${typeId}`);
    await expect(page.getByRole("link", { name: new RegExp(name("Crate")) })).toBeVisible();
  });

  test.afterEach(async ({ page }) => {
    const copies = (await (await page.request.get(`/api/v1/entities?entityTypeIds=${typeId}`, { headers })).json()) as {
      items: Entity[];
    };
    for (const id of [ids.adapter, ids.cable, ...copies.items.map(item => item.id), ids.attic, ids.cellar]) {
      await page.request.delete(`/api/v1/entities/${id}`, { headers });
    }
    await page.request.delete(`/api/v1/entity-types/${typeId}`, { headers });
  });

  test("lists the containers of a type and moves one, never into itself", async ({ page }) => {
    await expect(page.getByRole("link", { name: name("Crates"), exact: true })).toBeVisible();
    await page.getByRole("searchbox", { name: "Filter by name" }).fill(name("Cable"));
    await expect(page.getByRole("heading", { name: name("Crate"), exact: true })).toBeVisible();

    await choose(page, name("Crate"), "Move");
    await dialog(page).getByRole("combobox").click();
    await page.getByPlaceholder("Search Locations").fill(name("Crate"));
    await expect(page.getByRole("option", { name: name("Crate"), exact: true })).toHaveCount(0);
    await page.getByPlaceholder("Search Locations").fill(name("Attic"));
    await page.getByRole("option", { name: name("Attic") }).click();
    await page.getByRole("button", { name: "Move", exact: true }).click();
    await expect(page.getByRole("link", { name: new RegExp(`${name("Crate")}.*${name("Attic")}`) })).toBeVisible();
    expect(await parentOf(page, ids.crate)).toBe(ids.attic);
    expect(await parentOf(page, ids.cable)).toBe(ids.crate);
  });

  test("duplicates only the container", async ({ page }) => {
    await choose(page, name("Crate"), "Duplicate");
    await expect(page.getByRole("heading", { name: new RegExp(`.+${name("Crate")}$`) })).toBeVisible();
    await expect(page.getByText("Empty", { exact: true })).toBeVisible();
    expect(await parentOf(page, ids.cable)).toBe(ids.crate);
  });

  test("moves the contents to the parent before deleting", async ({ page }) => {
    await choose(page, name("Crate"), "Delete");
    await expect(dialog(page)).toContainText("Items inside: 2, locations inside: 0");
    await expect(dialog(page).getByRole("combobox")).toContainText(name("Cellar"));
    await page.getByRole("button", { name: "Move contents and delete" }).click();
    await expect(page.getByText("Nothing found")).toBeVisible();
    expect(await status(page, ids.crate)).toBe(404);
    expect(await parentOf(page, ids.cable)).toBe(ids.cellar);
    expect(await parentOf(page, ids.adapter)).toBe(ids.cable);
  });

  test("deletes everything inside only when asked to", async ({ page }) => {
    await page.goto(`/location/${ids.cellar}`);
    await choose(page, name("Crate"), "Delete");
    await page.getByText("Delete everything inside as well").click();
    await dialog(page).getByRole("button", { name: "Delete", exact: true }).click();
    await expect(dialog(page)).toHaveCount(0);
    for (const id of [ids.crate, ids.cable, ids.adapter]) expect(await status(page, id)).toBe(404);
    expect(await status(page, ids.cellar)).toBe(200);
  });

  test("search lists locations apart from items and deletes them safely", async ({ page }) => {
    const found = page.getByRole("heading", { name: /Boxes and Locations/ });
    const items = page.getByRole("checkbox", { name: /^Select / });
    const crate = page.getByRole("link", { name: new RegExp(`${name("Crate")}.*${name("Cable")}`) });

    await page.goto(`/search?q=${run}`);
    await expect(found).toContainText("3");
    await expect(crate).toBeVisible();
    // The cellar holds no loose items, but it is not empty.
    await expect(page.getByRole("link", { name: new RegExp(`${name("Cellar")} ${name("Crate")}`) })).toBeVisible();
    await expect(items).toHaveCount(2);
    await expect(page.getByRole("heading", { name: "Items 2", exact: true })).toBeVisible();

    await page.goto(`/search?q=${run}&entityTypeIds=${typeId}`);
    await expect(crate).toBeVisible();
    await expect(found).toContainText("1");
    await expect(items).toHaveCount(0);

    await page.goto(`/search?q=${encodeURIComponent(name("Crate"))}`);
    await expect(crate).toBeVisible();
    await choose(page, name("Crate"), "Delete");
    await page.getByRole("button", { name: "Move contents and delete" }).click();
    // The open dialog hides the page behind it from the accessibility tree.
    await expect(dialog(page)).toHaveCount(0);
    await expect(found).toHaveCount(0);
    expect(await status(page, ids.crate)).toBe(404);
    expect(await parentOf(page, ids.cable)).toBe(ids.cellar);
  });

  test("lists only items without a search", async ({ page }) => {
    await page.goto("/search");
    const { total } = (await (await page.request.get("/api/v1/entities", { headers })).json()) as { total: number };
    await expect(page.getByRole("heading", { name: `Items ${total}`, exact: true })).toBeVisible();
    await expect(page.getByRole("heading", { name: /Boxes and Locations/ })).toHaveCount(0);
  });
});
