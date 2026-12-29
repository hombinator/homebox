import type { EntityPatch, EntitySummary, TreeItem } from "~~/lib/api/types/data-contracts";
import { descendants, findNode } from "~~/lib/locations/tree";

export type LocationContents = {
  /** Locations directly inside, such as boxes. */
  locations: TreeItem[];
  /** Items stored directly inside, archived ones included. */
  items: EntitySummary[];
  /** Everything below, each parent before its children. */
  all: TreeItem[];
};

/**
 * Empties a location before it is deleted. The server only deletes the location
 * itself, which would leave its contents without one. Every step throws on the
 * first failure, so callers must delete the location last.
 */
export function useLocationContents() {
  const api = useUserApi();

  async function load(id: string): Promise<LocationContents> {
    const [tree, items] = await Promise.all([
      api.items.getTree({ withItems: true }),
      api.items.getAll({ parentIds: [id], includeArchived: true }),
    ]);
    const node = tree.error ? null : findNode(tree.data, id);
    if (!node || items.error) throw new Error("failed to load location contents");

    return {
      locations: node.children.filter(child => child.type === "location"),
      items: items.data.items,
      all: descendants(node),
    };
  }

  async function patch(id: string, change: Omit<EntityPatch, "id">) {
    const { error } = await api.items.patch(id, { id, ...change });
    if (error) throw new Error(`failed to move ${id}`);
  }

  async function remove(id: string) {
    const { error } = await api.items.delete(id);
    if (error) throw new Error(`failed to delete ${id}`);
  }

  // One at a time: SQLite does not like concurrent writes.
  async function moveAll(contents: LocationContents, from: string, to: string) {
    for (const location of contents.locations) await patch(location.id, { parentId: to });
    for (const item of contents.items) {
      // Parts of an item stored elsewhere keep that item and only change place.
      await patch(item.id, item.parent?.id === from ? { parentId: to } : { locationId: to });
    }
  }

  async function removeAll(contents: LocationContents) {
    for (const entity of [...contents.all].reverse()) await remove(entity.id);
  }

  return { load, patch, remove, moveAll, removeAll };
}
