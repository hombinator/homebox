import type { TreeItem } from "~~/lib/api/types/data-contracts";
import { descendants } from "./tree";

export const ATTIC = 100;
/** Floors to pick from, top to bottom. */
export const FLOORS = [ATTIC, 4, 3, 2, 1, 0, -1, -2] as const;

export type House = {
  /** Floors with rooms, top to bottom. */
  floors: { floor: number; rooms: TreeItem[] }[];
  /** Places without a floor, such as a garden shed. */
  elsewhere: TreeItem[];
};

/** Sorts the locations into floors. Boxes are contents, so they only show up if they are not in any room. */
export function buildHouse(
  tree: TreeItem[],
  floorOf: (id: string) => number | null | undefined,
  isContainer: (id: string) => boolean
): House {
  const floors = new Map<number, TreeItem[]>();
  const elsewhere: TreeItem[] = [];
  const isRoom = (node: TreeItem) => node.type === "location" && !isContainer(node.id) && floorOf(node.id) != null;

  function add(nodes: TreeItem[], insideRoom: boolean) {
    for (const node of nodes) {
      if (node.type !== "location") continue;
      if (isRoom(node)) {
        const floor = floorOf(node.id)!;
        floors.set(floor, [...(floors.get(floor) ?? []), node]);
        add(node.children ?? [], true);
      } else if (descendants(node).some(isRoom)) {
        // Only holds the rooms together, such as the house itself.
        add(node.children ?? [], insideRoom);
      } else if (!insideRoom) {
        elsewhere.push(node);
      }
    }
  }
  add(tree, false);

  return {
    floors: [...floors].sort(([a], [b]) => b - a).map(([floor, rooms]) => ({ floor, rooms })),
    elsewhere,
  };
}
