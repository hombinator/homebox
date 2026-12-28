<template>
  <BaseCard>
    <template #title> {{ $t("items.stock.title") }} </template>
    <div class="grid items-end gap-4 border-t px-5 py-4 md:grid-cols-3">
      <div class="flex flex-col gap-1.5">
        <Label for="stock-mode" class="px-1">{{ $t("items.stock.mode.label") }}</Label>
        <Select v-model="item.stockMode">
          <SelectTrigger id="stock-mode" aria-describedby="stock-mode-hint">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem v-for="mode in STOCK_MODES" :key="mode" :value="mode">
              {{ $t(`items.stock.mode.${mode}`) }}
            </SelectItem>
          </SelectContent>
        </Select>
      </div>
      <template v-if="item.stockMode !== 'none'">
        <FormTextField
          v-model.number="item.stockMin"
          type="number"
          step="any"
          :min="0"
          :label="$t(item.stockMode === 'level' ? 'items.stock.min_reserve' : 'items.stock.min')"
        />
        <FormTextField
          v-model.number="item.stockTarget"
          type="number"
          step="any"
          :min="0"
          :label="$t('items.stock.target')"
        />
      </template>
      <p id="stock-mode-hint" class="px-1 text-sm text-muted-foreground md:col-span-3">
        {{ $t(`items.stock.mode.${item.stockMode}_hint`) }}
      </p>
    </div>
  </BaseCard>
</template>

<script setup lang="ts">
  import type { EntityOut } from "~~/lib/api/types/data-contracts";
  import { STOCK_MODES } from "~~/lib/stock";
  import BaseCard from "@/components/Base/Card.vue";
  import FormTextField from "~/components/Form/TextField.vue";
  import { Label } from "@/components/ui/label";
  import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

  const item = defineModel<EntityOut>({ required: true });
</script>
