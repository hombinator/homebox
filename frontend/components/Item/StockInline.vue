<template>
  <div
    v-if="current.stockMode !== 'none'"
    class="flex items-center gap-1.5"
    role="group"
    :aria-label="$t('items.stock.title_for', { name: item.name })"
  >
    <div class="min-w-0 grow">
      <span class="block truncate text-sm" :title="shortSummary">{{ isWide ? shortSummary : briefSummary }}</span>
      <div v-if="percent !== null" class="mt-1 h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
        <div
          class="h-full rounded-full transition-[width]"
          :class="current.needsRestock ? 'bg-destructive' : 'bg-primary'"
          :style="{ width: `${percent}%` }"
        />
      </div>
    </div>
    <Button
      size="icon"
      variant="outline"
      class="size-9 shrink-0"
      :aria-label="$t(isLevel ? 'items.stock.less' : 'items.decrease_quantity')"
      @click="save(stock => stepStock(stock, -1))"
    >
      <MdiMinus class="size-4" />
    </Button>
    <Button
      size="icon"
      variant="outline"
      class="size-9 shrink-0"
      :aria-label="$t(isLevel ? 'items.stock.more' : 'items.increase_quantity')"
      @click="save(stock => stepStock(stock, 1))"
    >
      <MdiPlus class="size-4" />
    </Button>
  </div>
  <span v-else-if="current.quantity !== 1" class="text-sm text-muted-foreground">
    {{ $t("items.stock.pieces", { count: current.quantity }) }}
  </span>
</template>

<script setup lang="ts">
  import { useMediaQuery } from "@vueuse/core";
  import { useI18n } from "vue-i18n";
  import type { EntityOut, EntitySummary } from "~~/lib/api/types/data-contracts";
  import { stepStock, stockReserve } from "~~/lib/stock";
  import MdiMinus from "~icons/mdi/minus";
  import MdiPlus from "~icons/mdi/plus";
  import { Button } from "@/components/ui/button";

  const props = defineProps<{ item: EntityOut | EntitySummary }>();
  const emit = defineEmits<{ updated: [item: EntityOut] }>();

  const { current, percent, activeLevel, shortSummary, save } = useStock(
    () => props.item,
    item => emit("updated", item)
  );
  const isLevel = computed(() => current.value.stockMode === "level");

  // Little room on a phone: "Half full +2"
  const { t } = useI18n();
  const isWide = useMediaQuery("(min-width: 768px)");
  const briefSummary = computed(() => {
    if (!isLevel.value || current.value.quantity === 0) return shortSummary.value;
    const reserve = stockReserve(current.value);
    return t(`items.stock.level.${activeLevel.value}`) + (reserve > 0 ? ` +${reserve}` : "");
  });
</script>
