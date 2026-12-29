<template>
  <fieldset class="flex min-w-0 flex-col gap-2">
    <legend class="mb-1.5 px-1 text-sm font-medium">{{ $t("capture.kind.label") }}</legend>
    <div
      class="grid grid-cols-3 gap-1 rounded-lg bg-muted p-1"
      role="radiogroup"
      :aria-label="$t('capture.kind.label')"
    >
      <label
        v-for="mode in STOCK_MODES"
        :key="mode"
        class="flex min-h-9 cursor-pointer items-center justify-center rounded-md px-2 text-center text-sm font-medium has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
        :class="stock.mode === mode ? 'bg-background shadow-sm' : 'text-muted-foreground hover:text-foreground'"
      >
        <input v-model="stock.mode" type="radio" class="sr-only" :name="name" :value="mode" />
        {{ $t(`capture.kind.${mode}`) }}
      </label>
    </div>
    <p class="px-1 text-sm text-muted-foreground">{{ $t(`capture.kind.${stock.mode}_hint`) }}</p>

    <div v-if="stock.mode === 'level'" class="grid grid-cols-3 gap-1" role="group" :aria-label="$t('capture.level')">
      <Button
        v-for="level in STARTING_LEVELS"
        :key="level.id"
        type="button"
        size="sm"
        class="h-9 px-1"
        :variant="stock.level === level.value ? 'default' : 'outline'"
        :aria-pressed="stock.level === level.value"
        @click="stock.level = level.value"
      >
        {{ $t(`items.stock.level.${level.id}`) }}
      </Button>
    </div>
    <div v-if="fields.length > 0" class="grid grid-cols-3 items-end gap-2">
      <FormTextField
        v-for="field in fields"
        :key="field.key"
        v-model.number="stock[field.key]"
        type="number"
        inputmode="decimal"
        step="any"
        :min="0"
        :label="$t(field.label)"
      />
    </div>
  </fieldset>
</template>

<script setup lang="ts">
  import type { NewStock } from "~~/lib/capture";
  import { STOCK_LEVELS, STOCK_MODES } from "~~/lib/stock";
  import FormTextField from "~/components/Form/TextField.vue";
  import { Button } from "~/components/ui/button";

  const stock = defineModel<NewStock>({ required: true });

  const name = useId();
  // Nobody captures what is used up already.
  const STARTING_LEVELS = STOCK_LEVELS.filter(level => level.value > 0);

  type Field = { key: "quantity" | "reserve" | "min" | "target"; label: string };
  const fields = computed<Field[]>(() => {
    if (stock.value.mode === "count") {
      return [
        { key: "quantity", label: "capture.now" },
        { key: "min", label: "capture.restock_at" },
        { key: "target", label: "capture.target" },
      ];
    }
    if (stock.value.mode === "level") {
      return [
        { key: "reserve", label: "capture.reserve" },
        { key: "min", label: "capture.restock_at_reserve" },
      ];
    }
    // Such as from a template. It has to show, as it is saved.
    return stock.value.quantity === 1 ? [] : [{ key: "quantity", label: "items.quantity" }];
  });
</script>
