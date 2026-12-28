<script setup lang="ts">
  import type { EntityOut } from "~~/lib/api/types/data-contracts";
  import HistoryList from "~/components/History/List.vue";
  import HistoryStockChart from "~/components/History/StockChart.vue";

  defineProps<{ item: EntityOut }>();
  // The page around it shows the item, so it has to load it again.
  defineEmits<{ changed: [] }>();
</script>

<template>
  <div class="flex flex-col gap-5">
    <HistoryStockChart v-if="item.stockMode !== 'none'" :item="item" />
    <HistoryList :entity-id="item.id" @changed="$emit('changed')" />
  </div>
</template>
