import type { TreeItem } from "~~/lib/api/types/data-contracts";

export function findNode(nodes: TreeItem[], id: string): TreeItem | null {
  for (const node of nodes) {
    const found = node.id === id ? node : findNode(node.children ?? [], id);
    if (found) return found;
  }
  return null;
}

export function findParent(nodes: TreeItem[], id: string): TreeItem | null {
  for (const node of nodes) {
    const children = node.children ?? [];
    const found = children.some(child => child.id === id) ? node : findParent(children, id);
    if (found) return found;
  }
  return null;
}

/** Everything below a node, each parent before its children. */
export function descendants(node: TreeItem): TreeItem[] {
  return (node.children ?? []).flatMap(child => [child, ...descendants(child)]);
}

/** Items in a location and the locations below it, not counting parts of an item. */
export function countItems(node: TreeItem): number {
  return (node.children ?? []).reduce((sum, child) => sum + (child.type === "location" ? countItems(child) : 1), 0);
}

/** Every location by id, with the way that leads to it, itself included. */
export function locationPaths(nodes: TreeItem[]): Map<string, TreeItem[]> {
  const paths = new Map<string, TreeItem[]>();
  function walk(children: TreeItem[], path: TreeItem[]) {
    for (const node of children) {
      if (node.type !== "location") continue;
      paths.set(node.id, [...path, node]);
      walk(node.children ?? [], [...path, node]);
    }
  }
  walk(nodes, []);
  return paths;
}
