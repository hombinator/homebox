import { useI18n } from "vue-i18n";
import { toast } from "@/components/ui/sonner";
import type { EntityOut, EntityPatch, EntitySummary } from "~~/lib/api/types/data-contracts";
import type { StockChange, StockState } from "~~/lib/stock";
import { stockLevelId, stockPercent, stockReserve } from "~~/lib/stock";

/** The stock of an item in words and numbers, and a way to change it. */
export function useStock(item: () => EntityOut | EntitySummary, onUpdated: (item: EntityOut) => void) {
  const { t } = useI18n();
  const api = useUserApi();

  // Lists reload on their own a moment later, so show the new values right away.
  const current = ref<EntityOut | EntitySummary>(item());
  watch(item, value => (current.value = value));

  const percent = computed(() => stockPercent(current.value));
  const activeLevel = computed(() => stockLevelId(current.value));

  const summary = computed(() => {
    const { stockMode, quantity, stockTarget } = current.value;
    if (stockMode === "level") {
      return quantity > 0
        ? `${t(`items.stock.level.${activeLevel.value}`)}, ${t("items.stock.about_percent", { percent: percent.value })}`
        : t("items.stock.used_up");
    }
    return stockTarget > 0
      ? t("items.stock.count_of", { count: quantity, target: stockTarget })
      : t("items.stock.count", { count: quantity });
  });

  /** The same in as few words as possible, for lists. */
  const shortSummary = computed(() => {
    const { stockMode, quantity } = current.value;
    if (stockMode === "none") return "";
    if (stockMode !== "level" || quantity <= 0) return summary.value;
    const level = t(`items.stock.level.${activeLevel.value}`);
    const reserve = stockReserve(current.value);
    return reserve > 0 ? `${level}, ${t("items.stock.reserve", { count: reserve })}` : level;
  });

  const saving = ref(false);
  let last: Promise<unknown> = Promise.resolve();

  /**
   * Saves what the function makes of the current stock, one after the other so
   * that quick taps all count. Resolves to true once it is saved.
   */
  function save(change: (item: StockState) => StockChange | null): Promise<boolean> {
    const result = last.then(() => saveNow(change(current.value)));
    last = result;
    return result;
  }

  async function saveNow(change: StockChange | null): Promise<boolean> {
    if (!change) {
      return false;
    }
    saving.value = true;
    const before = current.value;
    const response = await api.items.patch(before.id, { id: before.id, ...change } as EntityPatch).catch(() => null);
    saving.value = false;

    if (!response || response.error) {
      toast.error(t("items.toast.failed_adjust_quantity"));
      return false;
    }
    const { data } = response;
    current.value = data;
    onUpdated(data);
    if (
      before.stockMode === "level" &&
      data.quantity > 0 &&
      data.quantity < before.quantity &&
      data.stockLevel === 100
    ) {
      toast.success(t("items.stock.next_opened", { count: stockReserve(data) }));
    }
    return true;
  }

  return { current, percent, activeLevel, summary, shortSummary, saving, save };
}
