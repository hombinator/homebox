import type { EntitySummary } from "~~/lib/api/types/data-contracts";
import { findNode } from "~~/lib/locations/tree";

/** Item names by the location the item is stored in. */
export function groupNamesByLocation(items: EntitySummary[]): Map<string, string[]> {
  const names = new Map<string, string[]>();
  for (const item of items) {
    const id = item.location?.id ?? item.parent?.id;
    if (id) names.set(id, [...(names.get(id) ?? []), item.name]);
  }
  return names;
}

/** Loads the names of what is directly inside the given locations: locations first, then items. */
export function useContentNames() {
  const api = useUserApi();

  return async function load(ids: string[]): Promise<Map<string, string[]>> {
    if (ids.length === 0) return new Map();

    const [tree, items] = await Promise.all([api.items.getTree(), api.items.getAll({ parentIds: ids })]);
    const itemNames = groupNamesByLocation(items.error ? [] : items.data.items);
    return new Map(
      ids.map(id => {
        const node = tree.error ? null : findNode(tree.data, id);
        return [id, [...(node?.children ?? []).map(child => child.name), ...(itemNames.get(id) ?? [])]];
      })
    );
  };
}
