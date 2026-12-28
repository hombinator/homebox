<template>
  <Card class="px-3 py-2 sm:px-5">
    <section v-for="section in sections" :key="section.group?.id" class="group/section">
      <GroupHeading v-if="section.group" :group="section.group" class="pb-1.5 pt-4 group-first/section:pt-2" />
      <ul class="divide-y">
        <li
          v-for="row in section.rows"
          :key="row.id"
          class="grid min-h-14 items-center gap-x-3 py-2"
          :class="
            selectable
              ? 'grid-cols-[auto_minmax(0,1fr)_auto] md:grid-cols-[auto_auto_minmax(0,1.6fr)_minmax(0,1fr)_16rem_auto]'
              : 'grid-cols-[minmax(0,1fr)_auto] md:grid-cols-[auto_minmax(0,1.6fr)_minmax(0,1fr)_16rem]'
          "
        >
          <Checkbox
            v-if="selectable"
            class="size-5"
            :model-value="row.getIsSelected()"
            :aria-label="$t('components.item.view.selectable.select_named', { name: row.original.name })"
            @update:model-value="row.toggleSelected(!!$event)"
          />
          <img
            v-if="photoOf(row.original)"
            :src="photoOf(row.original)!"
            alt=""
            loading="lazy"
            class="hidden size-9 rounded-lg object-cover md:block"
          />
          <ItemIcon
            v-else
            class="hidden md:flex"
            :icon="row.original.entityType?.icon"
            :color="row.original.entityType?.color"
            :low="row.original.needsRestock"
          />
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-x-2">
              <NuxtLink :to="linkTo(row.original)" class="min-w-0 break-words font-medium hover:underline">
                {{ row.original.name }}
              </NuxtLink>
              <span
                v-if="row.original.needsRestock"
                class="rounded-md bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive"
              >
                {{ $t("items.stock.restock") }}
              </span>
              <span v-if="row.original.archived" class="rounded-md bg-muted px-2 py-0.5 text-xs">
                {{ $t("global.archived") }}
              </span>
            </div>
            <p class="truncate text-sm text-muted-foreground md:hidden">
              {{ whereIs(row.original, section.group?.id) }}
            </p>
          </div>
          <span class="hidden truncate text-sm text-muted-foreground md:block">
            {{ whereIs(row.original, section.group?.id) }}
          </span>
          <!-- The cell stays, even without any stock to show. -->
          <div class="justify-self-end md:w-full md:justify-self-start">
            <ItemStockInline :item="row.original" class="max-md:w-40" />
          </div>
          <DropdownAction
            v-if="selectable"
            class="hidden md:inline-flex"
            :item="row.original"
            view="list"
            :table="table"
            @refresh="$emit('refresh')"
          />
        </li>
      </ul>
    </section>
  </Card>
</template>

<script setup lang="ts">
  import type { Table as TableType } from "@tanstack/vue-table";
  import type { EntitySummary } from "~/lib/api/types/data-contracts";
  import { Card } from "@/components/ui/card";
  import { Checkbox } from "@/components/ui/checkbox";
  import ItemIcon from "~/components/Item/Icon.vue";
  import ItemStockInline from "~/components/Item/StockInline.vue";
  import DropdownAction from "./data-table-dropdown.vue";
  import GroupHeading from "./group-heading.vue";
  import { toSections, type ItemGroups } from "./groups";

  const props = defineProps<{ table: TableType<EntitySummary>; groups?: ItemGroups; selectable?: boolean }>();
  defineEmits<{ refresh: [] }>();

  const api = useUserApi();
  const { whereIs } = usePlaces();

  const sections = computed(() => toSections(props.table.getRowModel().rows, props.groups));

  const linkTo = (item: EntitySummary) => `/${item.entityType?.isLocation ? "location" : "item"}/${item.id}`;
  function photoOf(item: EntitySummary) {
    const id = item.thumbnailId || item.imageId;
    return id ? api.authURL(`/entities/${item.id}/attachments/${id}`) : null;
  }
</script>
