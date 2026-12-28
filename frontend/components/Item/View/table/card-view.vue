<template>
  <div class="flex flex-col gap-6">
    <section v-for="section in sections" :key="section.group?.id">
      <GroupHeading v-if="section.group" :group="section.group" class="mb-2" />
      <div class="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
        <ItemCard
          v-for="row in section.rows"
          :key="row.id"
          :item="row.original"
          :table-row="selectable ? row : undefined"
          :location-flat-tree="locationFlatTree"
        />
      </div>
    </section>
  </div>
</template>

<script setup lang="ts">
  import type { Table as TableType } from "@tanstack/vue-table";
  import type { EntitySummary } from "~/lib/api/types/data-contracts";
  import ItemCard from "@/components/Item/Card.vue";
  import GroupHeading from "./group-heading.vue";
  import { toSections, type ItemGroups } from "./groups";

  const props = defineProps<{
    table: TableType<EntitySummary>;
    locationFlatTree?: FlatTreeItem[];
    groups?: ItemGroups;
    selectable?: boolean;
  }>();

  const sections = computed(() => toSections(props.table.getRowModel().rows, props.groups));
</script>
