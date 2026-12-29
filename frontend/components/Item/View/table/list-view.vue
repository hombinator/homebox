<template>
  <Card class="px-3 py-2 sm:px-5">
    <section v-for="section in sections" :key="section.group?.id" class="group/section">
      <GroupHeading
        v-if="section.group"
        :group="section.group"
        :collapsed="isCollapsed(section.group.id)"
        class="pb-1 pt-3 group-first/section:pt-1"
        @toggle="toggle(section.group.id)"
      />
      <ul v-if="!section.group || !isCollapsed(section.group.id)" class="divide-y">
        <li
          v-for="row in section.rows"
          :key="row.id"
          class="-mx-2 grid min-h-14 items-center gap-x-3 rounded-lg p-2"
          :class="[
            columns,
            { 'cursor-pointer': preview, 'rounded-lg bg-accent': preview?.active.value?.id === row.id },
          ]"
          @click="preview?.onRowClick($event, row.original)"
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
            class="size-9 rounded-lg object-cover"
          />
          <ItemIcon
            v-else
            :icon="row.original.entityType?.icon"
            :color="row.original.entityType?.color"
            :low="row.original.needsRestock"
          />
          <div class="min-w-0">
            <div class="flex flex-wrap items-center gap-x-2">
              <NuxtLink
                :to="linkTo(row.original)"
                class="min-w-0 break-words font-medium hover:underline"
                :data-preview-link="row.id"
                @click.capture="preview?.onLinkClick($event, row.original)"
              >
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
            <p class="truncate text-sm text-muted-foreground" :class="{ 'md:hidden': !narrow }">
              {{ whereIs(row.original, section.group?.id) }}
            </p>
            <ItemTagList :tags="row.original.tags" class="mt-0.5" />
          </div>
          <span v-if="!narrow" class="hidden truncate text-sm text-muted-foreground md:block">
            {{ whereIs(row.original, section.group?.id) }}
          </span>
          <!-- The cell stays, even without any stock to show. -->
          <div class="md:w-full" :class="selectable ? 'max-md:col-start-3' : 'max-md:col-start-2'">
            <ItemStockInline :item="row.original" class="max-md:mt-1" />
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
  import ItemTagList from "~/components/Item/TagList.vue";
  import DropdownAction from "./data-table-dropdown.vue";
  import GroupHeading from "./group-heading.vue";
  import { toSections, type ItemGroups } from "./groups";

  const props = defineProps<{ table: TableType<EntitySummary>; groups?: ItemGroups; selectable?: boolean }>();
  defineEmits<{ refresh: [] }>();

  const api = useUserApi();
  const { whereIs } = usePlaces();
  const { isCollapsed, toggle } = useCollapsedGroups();

  // Next to the preview there is less room, so the place moves below the name.
  const preview = useItemPreview();
  const narrow = computed(() => !!preview?.active.value);
  const columns = computed(() => {
    if (!props.selectable)
      return "grid-cols-[auto_minmax(0,1fr)] md:grid-cols-[auto_minmax(0,1.6fr)_minmax(0,1fr)_16rem]";
    return narrow.value
      ? "grid-cols-[auto_auto_minmax(0,1fr)_12rem_auto]"
      : "grid-cols-[auto_auto_minmax(0,1fr)] md:grid-cols-[auto_auto_minmax(0,1.6fr)_minmax(0,1fr)_16rem_auto]";
  });

  const sections = computed(() => toSections(props.table.getRowModel().rows, props.groups));

  const linkTo = (item: EntitySummary) => `/${item.entityType?.isLocation ? "location" : "item"}/${item.id}`;
  function photoOf(item: EntitySummary) {
    const id = item.thumbnailId || item.imageId;
    return id ? api.authURL(`/entities/${item.id}/attachments/${id}`) : null;
  }
</script>
