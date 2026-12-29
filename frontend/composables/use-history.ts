import { useI18n } from "vue-i18n";
import type { EntityEvent, TypesEntityChange, UserSummary } from "~~/lib/api/types/data-contracts";
import type { StockMode } from "~~/lib/stock";
import { stockLevelId, stockReserve } from "~~/lib/stock";
import { daysBetween, stockDirection } from "~~/lib/history";

export type ChangeText = { label?: string; from: string; to: string };

// One look per person. White stands out on all of the fixed colours.
const PERSON_COLORS = [
  "bg-primary text-primary-foreground",
  "bg-[#a86228] text-white",
  "bg-[#3f6aa0] text-white",
  "bg-[#8a4b7d] text-white",
  "bg-[#6f6420] text-white",
];

/** Everyone in the collection, in an order that stays the same. */
export function useMembers() {
  const api = useUserApi();
  const { data } = useAsyncData("history-members", async () => {
    const { data, error } = await api.group.getMembers();
    return error ? [] : data;
  });
  const members = computed<UserSummary[]>(() =>
    [...(data.value ?? [])].sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
  );

  /** People who left the collection are grey. */
  function colorOf(userId: string) {
    const index = members.value.findIndex(member => member.id === userId);
    return index < 0 ? "bg-muted text-muted-foreground" : PERSON_COLORS[index % PERSON_COLORS.length]!;
  }
  return { members, colorOf };
}

const FIELD_LABELS: Record<string, string> = {
  name: "items.name",
  description: "items.description",
  notes: "items.notes",
  serialNumber: "items.serial_number",
  modelNumber: "items.model_number",
  manufacturer: "items.manufacturer",
  assetId: "items.asset_id",
  floor: "locations.floor.label",
  stockMode: "history.field.stock_mode",
  stockMin: "history.field.stock_min",
  stockTarget: "history.field.stock_target",
  insured: "items.insured",
  archived: "items.archived",
  syncChildEntityLocations: "items.sync_child_locations",
  lifetimeWarranty: "items.lifetime_warranty",
  warrantyExpires: "items.warranty_expires",
  warrantyDetails: "items.warranty_details",
  notifyWarrantyExpiration: "history.field.notify_warranty",
  purchaseDate: "items.purchase_date",
  purchaseFrom: "items.purchased_from",
  purchasePrice: "items.purchase_price",
  soldDate: "items.sold_at",
  soldTo: "items.sold_to",
  soldPrice: "items.sold_price",
  soldNotes: "items.sold_notes",
  entityType: "global.entity_type",
  tags: "global.tags",
};
const DATES = ["warrantyExpires", "purchaseDate", "soldDate"];
const PRICES = ["purchasePrice", "soldPrice"];
const FLAGS = ["insured", "archived", "syncChildEntityLocations", "lifetimeWarranty", "notifyWarrantyExpiration"];
const NUMBERS = ["stockMin", "stockTarget"];

/** Puts history entries in words. */
export function useHistoryTexts() {
  const { t } = useI18n();
  const floors = useFloorNames();
  const { byId, pathText } = usePlaces();
  const formatCurrency = shallowRef((value: number | string) => String(value));
  void useFormatCurrency().then(format => (formatCurrency.value = format));

  const formatNumber = (value: number) => value.toLocaleString(getLocaleCode(), { maximumFractionDigits: 6 });

  function valueText({ field }: TypesEntityChange, value: string): string {
    if (value === "") return t("history.empty_value");
    if (FLAGS.includes(field)) return t(value === "true" ? "global.yes" : "global.no");
    if (DATES.includes(field)) return fmtDate(value, "short", "date");
    if (PRICES.includes(field)) return formatCurrency.value(value);
    if (NUMBERS.includes(field)) return formatNumber(Number(value));
    if (field === "floor") return floors.name(Number(value));
    if (field === "stockMode") return t(`items.stock.mode.${value}`);
    return value;
  }

  function stockTexts(event: EntityEvent): ChangeText[] {
    const quantity = event.changes.find(change => change.field === "quantity");
    if (event.stockMode !== "level") {
      return quantity ? [{ from: formatNumber(Number(quantity.from)), to: formatNumber(Number(quantity.to)) }] : [];
    }

    const level = event.changes.find(change => change.field === "stockLevel");
    const stock = (side: "from" | "to") => ({
      stockMode: "level" as StockMode,
      stockTarget: 0,
      quantity: quantity ? Number(quantity[side]) : 1,
      stockLevel: level ? Number(level[side]) : 100,
    });
    const [from, to] = [stock("from"), stock("to")];
    const texts: ChangeText[] = [];
    const levels = [from, to].map(side => t(`items.stock.level.${stockLevelId(side)}`)) as [string, string];
    if (level) {
      // Other clients can change the level within a named step.
      const same = levels[0] === levels[1];
      texts.push({
        from: same ? `${from.stockLevel} %` : levels[0],
        to: same ? `${to.stockLevel} %` : levels[1],
      });
    }
    if (stockReserve(from) !== stockReserve(to)) {
      texts.push({
        label: t("history.field.reserve"),
        from: formatNumber(stockReserve(from)),
        to: formatNumber(stockReserve(to)),
      });
    }
    return texts;
  }

  /** What changed, as old and new values. */
  function changeTexts(event: EntityEvent): ChangeText[] {
    if (event.kind === "stock") return stockTexts(event);
    if (event.kind === "moved") {
      const nowhere = t("history.nowhere");
      return event.changes.map(({ field, from, to }) => ({
        label: event.changes.length > 1 ? t(field === "location" ? "items.location" : "items.parent_item") : undefined,
        from: from || nowhere,
        to: to || nowhere,
      }));
    }
    return event.changes.map(change => ({
      label: change.field === "custom" ? change.name : t(FIELD_LABELS[change.field] ?? change.field),
      from: valueText(change, change.from),
      to: valueText(change, change.to),
    }));
  }

  function actionText(event: EntityEvent): string {
    switch (event.kind) {
      case "stock":
        if (event.stockMode === "none") return t("history.changed");
        return t(stockDirection(event) === "more" ? "history.bought" : "history.used");
      case "updated":
        return t("history.changed");
      default:
        return t(`history.${event.kind}`);
    }
  }

  /** Where it is, or was if that place is gone. */
  function placeText(event: EntityEvent): string {
    if (event.kind === "moved" || !event.placeId) return "";
    return byId.value.has(event.placeId) ? pathText(event.placeId) || event.placeName : event.placeName;
  }

  /** "Today", "Yesterday" or the date, with the year unless it is this one. */
  function dayText(day: Date): string {
    const today = new Date();
    const days = daysBetween(day, today);
    if (days === 0) return t("history.today");
    if (days === 1) return t("history.yesterday");
    return day.toLocaleDateString(getLocaleCode(), {
      day: "numeric",
      month: "long",
      year: day.getFullYear() === today.getFullYear() ? undefined : "numeric",
    });
  }

  return { changeTexts, actionText, placeText, dayText };
}
