import type { EntityPatch, EntitySummary } from "~~/lib/api/types/data-contracts";

export type StockMode = EntitySummary["stockMode"];
export type StockState = Pick<EntitySummary, "quantity" | "stockLevel" | "stockMode" | "stockTarget">;
/**
 * What to change. Taking or adding some is a difference, so that it gets along
 * with somebody else doing the same at that moment.
 */
export type StockChange = Pick<EntityPatch, "quantity" | "quantityDelta" | "stockLevel">;

export const STOCK_MODES = ["none", "count", "level"] as const satisfies readonly StockMode[];

/** Fill levels to pick from, in percent. Up to 25 counts as low, see needsRestock in the backend. */
export const STOCK_LEVELS = [
  { id: "full", value: 100 },
  { id: "half", value: 50 },
  { id: "low", value: 15 },
  { id: "empty", value: 0 },
] as const;

export type StockLevelId = (typeof STOCK_LEVELS)[number]["id"];

/** The closest named level, as other clients can set any percentage. */
export function stockLevelId(item: StockState): StockLevelId {
  if (item.quantity <= 0 || item.stockLevel <= 0) {
    return "empty";
  }
  if (item.stockLevel <= 25) {
    return "low";
  }
  return item.stockLevel <= 75 ? "half" : "full";
}

/** Unopened units: with a fill level, one of them is the opened one. */
export function stockReserve(item: StockState): number {
  return Math.max(0, item.quantity - 1);
}

/** Picking "empty" uses up the opened unit, so the next one from the reserve takes its place. */
export function setStockLevel(item: StockState, level: number): StockChange {
  if (level > 0) {
    return item.quantity <= 0 ? { quantity: 1, stockLevel: level } : { stockLevel: level };
  }
  // The backend sets the level to 0 if this was the last one.
  return item.quantity <= 0 ? { stockLevel: 0 } : { quantityDelta: -Math.min(1, item.quantity), stockLevel: 100 };
}

/** Adds or removes whole units, returns null if there is nothing to remove. */
export function changeStock(item: StockState, amount: number): StockChange | null {
  if (item.stockMode !== "level") {
    const quantityDelta = Math.max(-item.quantity, amount);
    return quantityDelta === 0 ? null : { quantityDelta };
  }
  if (amount < 0) {
    const reserve = stockReserve(item);
    return reserve === 0 ? null : { quantityDelta: Math.max(-reserve, amount) };
  }
  // The first new unit is a full one.
  return item.quantity <= 0 ? { quantityDelta: amount, stockLevel: 100 } : { quantityDelta: amount };
}

/** How much is left in percent, or null if there is nothing to compare with. */
export function stockPercent(item: StockState): number | null {
  if (item.stockMode === "level") {
    return item.quantity <= 0 ? 0 : item.stockLevel;
  }
  return item.stockTarget > 0 ? Math.min(100, Math.round((item.quantity / item.stockTarget) * 100)) : null;
}

/** One step less or more: single units, or the next fill level. Returns null if there is nothing to change. */
export function stepStock(item: StockState, direction: 1 | -1): StockChange | null {
  if (item.stockMode !== "level" || item.quantity <= 0) {
    return changeStock(item, direction);
  }
  // The levels are sorted from full to empty.
  const next = STOCK_LEVELS.findIndex(level => level.id === stockLevelId(item)) - direction;
  return next < 0
    ? changeStock(item, 1)
    : setStockLevel(item, STOCK_LEVELS[Math.min(next, STOCK_LEVELS.length - 1)]!.value);
}

/** What is there after shopping: the target quantity, or at least enough to be off the list again. */
export function restock(item: StockState & Pick<EntitySummary, "stockMin">): StockChange {
  if (item.stockMode !== "level") {
    return { quantity: Math.max(item.stockTarget, item.stockMin + 1, item.quantity) };
  }
  if (item.quantity <= 0) {
    return { quantity: Math.max(1, item.stockTarget), stockLevel: 100 };
  }
  // The opened unit stays as it is, new ones go to the reserve.
  return { quantity: Math.max(item.stockTarget, item.stockMin + 2, item.quantity) };
}
