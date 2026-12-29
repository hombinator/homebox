import type { Page } from "@playwright/test";
import { expect } from "@playwright/test";

type EntityType = { id: string; isLocation: boolean; createdAt: string };
export type Entity = {
  id: string;
  name: string;
  quantity: number;
  stockMode: string;
  stockLevel: number;
  stockMin: number;
  stockTarget: number;
  floor?: number;
};

/** Creates test data through the API and removes it again. */
export function useTestEntities() {
  let page: Page;
  let headers: { Authorization: string };
  let ids: string[] = [];

  return {
    init(newPage: Page, newHeaders: { Authorization: string }) {
      page = newPage;
      headers = newHeaders;
      ids = [];
    },
    async create(
      name: string,
      isLocation: boolean,
      parentId: string | null,
      change?: { quantity?: number; [field: string]: unknown }
    ) {
      const types = (await (await page.request.get("/api/v1/entity-types", { headers })).json()) as EntityType[];
      const type = types
        .filter(entityType => entityType.isLocation === isLocation)
        .sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime())[0]!;
      const created = await page.request.post("/api/v1/entities", {
        headers,
        data: { name, entityTypeId: type.id, parentId, quantity: change?.quantity ?? 1, description: "", tagIds: [] },
      });
      expect(created.ok()).toBeTruthy();
      const { id } = (await created.json()) as Entity;
      ids.push(id);
      if (change) {
        const patched = await page.request.patch(`/api/v1/entities/${id}`, { headers, data: { id, ...change } });
        expect(patched.ok()).toBeTruthy();
      }
      return id;
    },
    async load(id: string) {
      return (await (await page.request.get(`/api/v1/entities/${id}`, { headers })).json()) as Entity;
    },
    /** Items by name, including those made in the browser. They are removed as well. */
    async find(q: string) {
      const response = await page.request.get(`/api/v1/entities?q=${encodeURIComponent(q)}`, { headers });
      const { items } = (await response.json()) as { items: Entity[] };
      for (const { id } of items) if (!ids.includes(id)) ids.push(id);
      return items;
    },
    async settings() {
      const response = await page.request.get("/api/v1/users/self/settings", { headers });
      return ((await response.json()) as { item: Record<string, unknown> }).item;
    },
    async saveSettings(settings: Record<string, unknown>) {
      await page.request.put("/api/v1/users/self/settings", { headers, data: settings });
    },
    async cleanUp() {
      for (const id of ids.reverse()) await page.request.delete(`/api/v1/entities/${id}`, { headers });
    },
  };
}
