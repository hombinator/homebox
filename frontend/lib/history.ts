import type { EntityEvent, EntityOut } from "~~/lib/api/types/data-contracts";
import type { HistoryKind } from "~~/lib/api/classes/history";

export const HISTORY_FILTERS = {
  stock: ["stock"],
  moved: ["moved"],
  lifecycle: ["created", "deleted", "imported", "wiped"],
} as const satisfies Record<string, readonly HistoryKind[]>;

export type HistoryFilter = keyof typeof HISTORY_FILTERS;

const DAY = 24 * 60 * 60 * 1000;

/** Calendar days between two times, 0 is the same day. */
export function daysBetween(from: Date, to: Date): number {
  const midnight = (date: Date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime();
  // Rounded, as days are an hour shorter or longer when the clocks change.
  return Math.round((midnight(to) - midnight(from)) / DAY);
}

/** Puts entries of the same calendar day together and keeps their order. */
export function groupByDay<T extends Pick<EntityEvent, "happenedAt">>(events: T[]): { day: Date; events: T[] }[] {
  const groups: { day: Date; events: T[] }[] = [];
  for (const event of events) {
    const day = new Date(event.happenedAt);
    const last = groups.at(-1);
    if (last && daysBetween(last.day, day) === 0) last.events.push(event);
    else groups.push({ day, events: [event] });
  }
  return groups;
}

type Stock = Pick<EntityOut, "stockMode" | "quantity" | "stockLevel">;
type StockEvent = Pick<EntityEvent, "changes" | "happenedAt" | "userName" | "undoneAt" | "undoOf">;

/** All that is left, with the opened unit counted by its level. */
export function stockAmount({ stockMode, quantity, stockLevel }: Stock): number {
  return stockMode === "level" && quantity > 0 ? quantity - 1 + stockLevel / 100 : quantity;
}

function withChanges(stock: Stock, event: Pick<EntityEvent, "changes">, side: "from" | "to"): Stock {
  const result = { ...stock };
  for (const change of event.changes) {
    if (change.field === "quantity") result.quantity = Number(change[side]);
    if (change.field === "stockLevel") result.stockLevel = Number(change[side]);
  }
  return result;
}

/** Whether there is more or less than before. An unchanged quantity doesn't matter for that. */
export function stockDirection(event: Pick<EntityEvent, "changes" | "stockMode">): "more" | "less" {
  const known = { stockMode: event.stockMode, quantity: 1, stockLevel: 100 };
  const from = stockAmount(withChanges(known, event, "from"));
  return stockAmount(withChanges(known, event, "to")) >= from ? "more" : "less";
}

export type StockStep = { at: number; amount: number };
export type StockPurchase = StockStep & { by: string };

/** Follows the stock back from what it is now. The steps are in order and start at `since`. */
export function stockSteps(item: Stock, events: StockEvent[], since: number, now: number) {
  const steps: StockStep[] = [{ at: now, amount: stockAmount(item) }];
  const purchases: StockPurchase[] = [];
  let after = item;
  const newestFirst = events
    .map(event => ({ event, at: new Date(event.happenedAt).getTime() }))
    .filter(({ at }) => at >= since)
    .sort((a, b) => b.at - a.at);
  for (const { event, at } of newestFirst) {
    after = withChanges(after, event, "to");
    const before = withChanges(after, event, "from");
    const amount = stockAmount(after);
    steps.push({ at, amount });
    if (amount > stockAmount(before) && !event.undoneAt && !event.undoOf) {
      purchases.push({ at, amount, by: event.userName });
    }
    after = before;
  }
  steps.push({ at: since, amount: stockAmount(after) });
  return { steps: steps.reverse(), purchases: purchases.reverse() };
}
