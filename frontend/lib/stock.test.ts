import { describe, expect, test } from "vitest";
import type { StockState } from "./stock";
import { changeStock, restock, setStockLevel, stepStock, stockLevelId, stockPercent } from "./stock";

const level = (quantity: number, stockLevel = 50): StockState => ({
  quantity,
  stockLevel,
  stockMode: "level",
  stockTarget: 0,
});
const count = (quantity: number, stockTarget = 0): StockState => ({
  quantity,
  stockLevel: 100,
  stockMode: "count",
  stockTarget,
});

describe("stock", () => {
  test("opens the next unit when the current one is empty", () => {
    expect(setStockLevel(level(3), 0)).toEqual({ quantityDelta: -1, stockLevel: 100 });
    expect(setStockLevel(level(1), 0)).toEqual({ quantityDelta: -1, stockLevel: 100 });
    expect(setStockLevel(level(0, 0), 0)).toEqual({ stockLevel: 0 });
  });

  test("changes the level without touching the reserve", () => {
    expect(setStockLevel(level(3), 15)).toEqual({ stockLevel: 15 });
    expect(setStockLevel(level(0, 0), 50)).toEqual({ quantity: 1, stockLevel: 50 });
  });

  test("never removes the opened unit from the reserve", () => {
    expect(changeStock(level(2), -1)).toEqual({ quantityDelta: -1 });
    expect(changeStock(level(1), -1)).toBeNull();
    expect(changeStock(level(0, 0), 1)).toEqual({ quantityDelta: 1, stockLevel: 100 });
  });

  test("counts down to zero", () => {
    expect(changeStock(count(1), -1)).toEqual({ quantityDelta: -1 });
    expect(changeStock(count(0.5), -1)).toEqual({ quantityDelta: -0.5 });
    expect(changeStock(count(0), -1)).toBeNull();
  });

  test("names any percentage", () => {
    expect([100, 76, 75, 26, 25, 1, 0].map(value => stockLevelId(level(1, value)))).toEqual([
      "full",
      "full",
      "half",
      "half",
      "low",
      "low",
      "empty",
    ]);
  });

  test("compares with the target only if there is one", () => {
    expect(stockPercent(count(3, 10))).toBe(30);
    expect(stockPercent(count(12, 10))).toBe(100);
    expect(stockPercent(count(3))).toBeNull();
    expect(stockPercent(level(0, 100))).toBe(0);
  });

  test("steps through the levels and opens or adds a unit at the ends", () => {
    expect(stepStock(level(1, 100), -1)).toEqual({ stockLevel: 50 });
    expect(stepStock(level(1, 15), -1)).toEqual({ quantityDelta: -1, stockLevel: 100 });
    expect(stepStock(level(2, 15), -1)).toEqual({ quantityDelta: -1, stockLevel: 100 });
    expect(stepStock(level(0, 0), -1)).toBeNull();
    expect(stepStock(level(0, 0), 1)).toEqual({ quantityDelta: 1, stockLevel: 100 });
    expect(stepStock(level(1, 15), 1)).toEqual({ stockLevel: 50 });
    expect(stepStock(level(1, 100), 1)).toEqual({ quantityDelta: 1 });
    expect(stepStock(count(3), -1)).toEqual({ quantityDelta: -1 });
  });

  test("shopping always takes an item off the list", () => {
    expect(restock({ ...count(3, 10), stockMin: 3 })).toEqual({ quantity: 10 });
    expect(restock({ ...count(3), stockMin: 3 })).toEqual({ quantity: 4 });
    expect(restock({ ...level(1, 15), stockMin: 0 })).toEqual({ quantity: 2 });
    expect(restock({ ...level(1, 15), stockMin: 1 })).toEqual({ quantity: 3 });
    expect(restock({ ...level(0, 0), stockMin: 0 })).toEqual({ quantity: 1, stockLevel: 100 });
  });
});
