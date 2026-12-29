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
        @click="save(stock => setStockLevel(stock, level.value))"
      >
        {{ $t(`items.stock.level.${level.id}`) }}
      </Button>
    </div>
    <div class="flex items-center justify-end gap-2">
      <span v-if="current.stockMode === 'level'" class="grow text-sm text-muted-foreground">
        {{ $t("items.stock.reserve", { count: stockReserve(current) }) }}
      </span>
      <Button
        size="icon"
        variant="outline"
        class="size-9"
        :aria-label="$t('items.decrease_quantity')"
        @click="save(stock => changeStock(stock, -1))"
      >
        <MdiMinus class="size-4" />
      </Button>
      <Button
        size="icon"
        variant="outline"
        class="size-9"
        :aria-label="$t('items.increase_quantity')"
        @click="save(stock => changeStock(stock, 1))"
      >
        <MdiPlus class="size-4" />
      </Button>
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { EntityOut, EntitySummary } from "~~/lib/api/types/data-contracts";
  import { STOCK_LEVELS, changeStock, setStockLevel, stockReserve } from "~~/lib/stock";
  import MdiMinus from "~icons/mdi/minus";
  import MdiPlus from "~icons/mdi/plus";
  import { Badge } from "@/components/ui/badge";
  import { Button } from "@/components/ui/button";

  const props = defineProps<{ item: EntityOut | EntitySummary; wide?: boolean }>();
  const emit = defineEmits<{ updated: [item: EntityOut] }>();

  const { current, percent, activeLevel, summary, save } = useStock(
    () => props.item,
    item => emit("updated", item)
  );
</script>
