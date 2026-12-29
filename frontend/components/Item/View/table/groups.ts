import type { Row } from "@tanstack/vue-table";
import type { EntitySummary } from "~/lib/api/types/data-contracts";

/** The heading an item is listed under, with the total of all pages. */
export type ItemGroup = { id: string; name: string; count: number };
/** Groups by item id. The items have to be sorted by group. */
export type ItemGroups = Map<string, ItemGroup>;

export type RowSection = { group: ItemGroup | null; rows: Row<EntitySummary>[] };

export function toSections(rows: Row<EntitySummary>[], groups?: ItemGroups): RowSection[] {
  const sections: RowSection[] = [];
  for (const row of rows) {
    const group = groups?.get(row.original.id) ?? null;
    const last = sections.at(-1);
    if (last && last.group?.id === group?.id) last.rows.push(row);
    else sections.push({ group, rows: [row] });
  }
  return sections;
}
