import { describe, expect, test } from "vitest";
import { daysBetween, groupByDay, stockDirection, stockSteps } from "./history";
import type { EntityEvent } from "./api/types/data-contracts";

type Change = [field: string, from: number, to: number];
const changes = (list: Change[]) =>
  list.map(([field, from, to]) => ({ field, from: String(from), to: String(to) })) as EntityEvent["changes"];
const event = (happenedAt: string, list: Change[], rest: Partial<EntityEvent> = {}) => ({
  happenedAt,
  changes: changes(list),
  userName: "Anna",
  ...rest,
});
const at = (text: string) => new Date(text).getTime();

describe("history", () => {
  test("groups by calendar day, not by 24 hours", () => {
    const groups = groupByDay(
      ["2026-12-28T00:10:00", "2026-12-27T23:50:00", "2026-12-27T08:00:00"].map(happenedAt => ({ happenedAt }))
    );
    expect(groups.map(group => group.events.length)).toEqual([1, 2]);
    expect(daysBetween(new Date("2026-03-28T12:00:00"), new Date("2026-03-30T01:00:00"))).toBe(2);
  });

  test("tells using something from buying it", () => {
    const direction = (stockMode: EntityEvent["stockMode"], list: Change[]) =>
      stockDirection({ stockMode, changes: changes(list) });
    expect(direction("count", [["quantity", 6, 3]])).toBe("less");
    expect(direction("count", [["quantity", 2, 10]])).toBe("more");
    expect(direction("level", [["stockLevel", 100, 50]])).toBe("less");
    // The next one is opened: a higher level, but one less.
    expect(
      direction("level", [
        ["quantity", 3, 2],
        ["stockLevel", 15, 100],
      ])
    ).toBe("less");
  });

  test("follows the stock back from now", () => {
    const item = { stockMode: "count" as const, quantity: 9, stockLevel: 100 };
    const { steps, purchases } = stockSteps(
      item,
      [
        event("2026-12-20T10:00:00Z", [["quantity", 10, 9]]),
        event("2026-12-14T10:00:00Z", [["quantity", 2, 10]]),
        event("2026-12-10T10:00:00Z", [["quantity", 4, 2]]),
        event("2026-10-01T10:00:00Z", [["quantity", 8, 4]]),
      ],
      at("2026-11-30T10:00:00Z"),
      at("2026-12-28T10:00:00Z")
    );
    expect(steps.map(step => step.amount)).toEqual([4, 2, 10, 9, 9]);
    expect(purchases).toEqual([{ at: at("2026-12-14T10:00:00Z"), amount: 10, by: "Anna" }]);
  });

  test("counts the opened unit by its level and leaves undone purchases out", () => {
    const { steps, purchases } = stockSteps(
      { stockMode: "level", quantity: 2, stockLevel: 50 },
      [
        event("2026-12-21T10:00:00Z", [["quantity", 3, 2]], { undoOf: "a" }),
        event("2026-12-20T10:00:00Z", [["quantity", 2, 3]], { undoneAt: "2026-12-21T10:00:00Z" }),
        event("2026-12-19T10:00:00Z", [["stockLevel", 100, 50]]),
      ],
      at("2026-12-01T10:00:00Z"),
      at("2026-12-28T10:00:00Z")
    );
    expect(steps.map(step => step.amount)).toEqual([2, 1.5, 2.5, 1.5, 1.5]);
    expect(purchases).toEqual([]);
  });
});
