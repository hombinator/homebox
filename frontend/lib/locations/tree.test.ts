import { describe, expect, test } from "vitest";
import type { TreeItem } from "~~/lib/api/types/data-contracts";
import { countItems, descendants, findNode, findParent } from "./tree";

const node = (id: string, type: string, children: TreeItem[] = []): TreeItem => ({ id, name: id, type, children });

const tree = [
  node("attic", "location"),
  node("cellar", "location", [
    node("box", "location", [node("cable", "item", [node("adapter", "item")])]),
    node("ladder", "item"),
  ]),
];

describe("location tree", () => {
  test("finds nodes and their parents", () => {
    expect(findNode(tree, "cable")?.id).toBe("cable");
    expect(findNode(tree, "missing")).toBeNull();
    expect(findParent(tree, "box")?.id).toBe("cellar");
    expect(findParent(tree, "cellar")).toBeNull();
  });

  test("lists parents before children, so the reverse is safe to delete", () => {
    expect(descendants(tree[1]!).map(n => n.id)).toEqual(["box", "cable", "adapter", "ladder"]);
  });

  test("counts items in nested locations but not parts of items", () => {
    expect(countItems(tree[1]!)).toBe(2);
    expect(countItems(tree[0]!)).toBe(0);
  });
});
