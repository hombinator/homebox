<template>
  <li class="flex items-center gap-3 py-2.5">
    <ItemIcon :icon="item.entityType?.icon" low />
    <NuxtLink :to="`/item/${item.id}`" class="group min-w-0 grow">
      <span class="block truncate font-medium group-hover:underline">{{ item.name }}</span>
      <span class="block truncate text-sm text-muted-foreground">
        {{ [shortSummary, whereIs(item)].filter(Boolean).join(", ") }}
      </span>
    </NuxtLink>
    <Button
      variant="outline"
      class="shrink-0"
      :disabled="saving"
      :aria-label="`${$t('items.stock.bought')}: ${item.name}`"
      @click="bought"
    >
      {{ $t("items.stock.bought") }}
    </Button>
  </li>
</template>

<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import type { EntitySummary } from "~~/lib/api/types/data-contracts";
  import { restock } from "~~/lib/stock";
  import { Button } from "@/components/ui/button";
  import { toast } from "@/components/ui/sonner";
  import ItemIcon from "~/components/Item/Icon.vue";

  const props = defineProps<{ item: EntitySummary }>();
  const emit = defineEmits<{ bought: [] }>();

  const { t } = useI18n();
  const { whereIs } = usePlaces();
  const { saving, shortSummary, save } = useStock(
    () => props.item,
    () => {}
  );

  async function bought() {
    if (await save(stock => restock({ ...stock, stockMin: props.item.stockMin }))) {
      toast.success(t("home.bought_toast", { name: props.item.name }));
      emit("bought");
    }
  }
</script>
