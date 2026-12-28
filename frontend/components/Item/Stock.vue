<template>
  <div class="flex flex-col gap-2" role="group" :aria-label="$t('items.stock.title_for', { name: item.name })">
    <div class="flex flex-wrap items-center gap-2 text-sm">
      <span class="font-medium">{{ summary }}</span>
      <Badge v-if="current.needsRestock" variant="destructive" class="ml-auto">{{ $t("items.stock.restock") }}</Badge>
    </div>
    <div v-if="percent !== null" class="h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
      <div
        class="h-full rounded-full transition-[width]"
        :class="current.needsRestock ? 'bg-destructive' : 'bg-primary'"
        :style="{ width: `${percent}%` }"
      />
    </div>
    <div v-if="current.stockMode === 'level'" class="grid grid-cols-2 gap-1" :class="{ 'sm:grid-cols-4': wide }">
      <Button
        v-for="level in STOCK_LEVELS"
        :key="level.id"
        size="sm"
        class="h-9 px-1"
        :variant="activeLevel === level.id ? 'default' : 'outline'"
        :aria-pressed="activeLevel === level.id"
        @click="save(setStockLevel(current, level.value), level.id === 'empty')"
      >
        {{ $t(`items.stock.level.${level.id}`) }}
      </Button>
    </div>
    <div class="flex items-center gap-2">
      <span v-if="current.stockMode === 'level'" class="grow text-sm text-muted-foreground">
        {{ $t("items.stock.reserve", { count: stockReserve(current) }) }}
      </span>
      <Button
        size="icon"
        variant="outline"
        class="size-9"
        :aria-label="$t('items.decrease_quantity')"
        @click="save(changeStock(current, -1))"
      >
        <MdiMinus class="size-4" />
      </Button>
      <Button
        size="icon"
        variant="outline"
        class="size-9"
        :aria-label="$t('items.increase_quantity')"
        @click="save(changeStock(current, 1))"
      >
        <MdiPlus class="size-4" />
      </Button>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import type { EntityOut, EntityPatch, EntitySummary } from "~~/lib/api/types/data-contracts";
  import type { StockChange } from "~~/lib/stock";
  import { STOCK_LEVELS, changeStock, setStockLevel, stockLevelId, stockPercent, stockReserve } from "~~/lib/stock";
  import MdiMinus from "~icons/mdi/minus";
  import MdiPlus from "~icons/mdi/plus";
  import { Badge } from "@/components/ui/badge";
  import { Button } from "@/components/ui/button";
  import { toast } from "@/components/ui/sonner";

  const props = defineProps<{ item: EntityOut | EntitySummary; wide?: boolean }>();
  const emit = defineEmits<{ updated: [item: EntityOut] }>();

  const { t } = useI18n();
  const api = useUserApi();

  // Lists reload on their own a moment later, so show the new values right away.
  const current = ref<EntityOut | EntitySummary>(props.item);
  watch(
    () => props.item,
    item => (current.value = item)
  );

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

  const saving = ref(false);

  async function save(change: StockChange | null, usedUp = false) {
    // Each change builds on the last saved one.
    if (!change || saving.value) {
      return;
    }
    saving.value = true;
    const { data, error } = await api.items.patch(current.value.id, { id: current.value.id, ...change } as EntityPatch);
    saving.value = false;

    if (error) {
      toast.error(t("items.toast.failed_adjust_quantity"));
      return;
    }
    current.value = data;
    emit("updated", data);
    if (usedUp && data.quantity > 0) {
      toast.success(t("items.stock.next_opened", { count: stockReserve(data) }));
    }
  }
</script>
