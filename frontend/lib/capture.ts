import type { EntityCreate, EntitySummary } from "~~/lib/api/types/data-contracts";
import type { StockMode } from "~~/lib/stock";

/** The stock of a new item, as the form asks for it. An emptied number field holds an empty string. */
export type NewStock = {
  mode: StockMode;
  quantity: number | "";
  /** How full the opened unit is, in percent. */
  level: number;
  /** Unopened units, next to the opened one. */
  reserve: number | "";
  min: number | "";
  target: number | "";
};

export const newStock = (quantity = 1): NewStock => ({
  mode: "none",
  quantity,
  level: 100,
  reserve: Math.max(0, quantity - 1),
  min: 0,
  target: 0,
});

type CreatedStock = Pick<EntityCreate, "quantity" | "stockMode" | "stockLevel" | "stockMin" | "stockTarget">;

export function stockToCreate(stock: NewStock): CreatedStock {
  const quantity = stock.quantity || 0;
  switch (stock.mode) {
    case "count":
      return { quantity, stockMode: "count", stockMin: stock.min || 0, stockTarget: stock.target || 0 };
    case "level":
      // The opened unit counts, too.
      return {
        quantity: 1 + (stock.reserve || 0),
        stockMode: "level",
        stockLevel: stock.level,
        stockMin: stock.min || 0,
      };
    default:
      return { quantity };
  }
}

const fold = (name: string) => name.toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu, "");
const MIN_LENGTH = 3;

export const longestWord = (name: string) =>
  name.split(/[^\p{L}\p{N}]+/u).reduce((longest, word) => (word.length > longest.length ? word : longest), "");

/** Items that are probably the same thing, the ones with exactly this name first. */
export function findSimilar<T extends Pick<EntitySummary, "name">>(name: string, items: readonly T[], max = 2): T[] {
  const wanted = fold(name);
  if (wanted.length < MIN_LENGTH) return [];
  const isSame = (item: T) => fold(item.name) === wanted;
  return items
    .filter(item => fold(item.name).startsWith(wanted))
    .sort((a, b) => Number(isSame(b)) - Number(isSame(a)))
    .slice(0, max);
}
