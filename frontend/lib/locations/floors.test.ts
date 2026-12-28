import { describe, expect, test } from "vitest";
import type { TreeItem } from "~~/lib/api/types/data-contracts";
import { ATTIC, buildHouse } from "./floors";

const node = (id: string, children: TreeItem[] = [], type = "location") =>
  ({ id, name: id, type, children }) as unknown as TreeItem;

describe("buildHouse", () => {
  const build = (tree: TreeItem[], floors: Record<string, number>) => {
    const house = buildHouse(
      tree,
      id => floors[id],
      id => id.startsWith("box")
    );
    return {
      floors: house.floors.map(({ floor, rooms }) => [floor, rooms.map(room => room.id)]),
      elsewhere: house.elsewhere.map(place => place.id),
    };
  };

  test("sorts floors from top to bottom and keeps the ground floor", () => {
    const tree = [node("cellar"), node("kitchen"), node("loft"), node("hall")];
    expect(build(tree, { cellar: -1, kitchen: 0, loft: ATTIC, hall: 0 })).toEqual({
      floors: [
        [ATTIC, ["loft"]],
        [0, ["kitchen", "hall"]],
        [-1, ["cellar"]],
      ],
      elsewhere: [],
    });
  });

  test("looks through a location that only holds rooms, without losing the others", () => {
    const tree = [node("home", [node("kitchen", [node("shelf"), node("box1")]), node("shed"), node("box2")])];
    expect(build(tree, { kitchen: 0 })).toEqual({ floors: [[0, ["kitchen"]]], elsewhere: ["shed", "box2"] });
  });

  test("lists everything elsewhere until floors are set, and never items", () => {
    const tree = [node("garage", [node("shelf")]), node("drill", [], "item")];
    expect(build(tree, {})).toEqual({ floors: [], elsewhere: ["garage"] });
  });
});
