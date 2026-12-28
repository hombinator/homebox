import type { EntitySummary } from "~~/lib/api/types/data-contracts";

/** Item names by the location the item is stored in. */
export function groupNamesByLocation(items: EntitySummary[]): Map<string, string[]> {
  const names = new Map<string, string[]>();
  for (const item of items) {
    const id = item.location?.id ?? item.parent?.id;
    if (id) names.set(id, [...(names.get(id) ?? []), item.name]);
  }
  return names;
}
