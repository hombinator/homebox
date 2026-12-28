<script setup lang="ts">
  import type { ViewType } from "~~/composables/use-preferences";
  import type { EntitySummary } from "~~/lib/api/types/data-contracts";
  import MdiCardTextOutline from "~icons/mdi/card-text-outline";
  import MdiCog from "~icons/mdi/cog-outline";
  import MdiTable from "~icons/mdi/table";
  import { useDialog } from "@/components/ui/dialog-provider";
  import { DialogID } from "~/components/ui/dialog-provider/utils";
  import MdiFormatListBulleted from "~icons/mdi/format-list-bulleted";
  import type { ItemGroups } from "./table/groups";
  import { Button, ButtonGroup } from "@/components/ui/button";
  import BaseSectionHeader from "@/components/Base/SectionHeader.vue";
  import DataTable from "./table/data-table.vue";
  import { makeColumns } from "./table/columns";
  import { useI18n } from "vue-i18n";
  import type { Pagination } from "./pagination";
  import MaintenanceEditModal from "@/components/Maintenance/EditModal.vue";
  import ItemChangeDetails from "./ItemChangeDetails.vue";

  const props = defineProps<{
    view?: ViewType;
    items: EntitySummary[];
    locationFlatTree?: FlatTreeItem[];
    pagination?: Pagination;
    disableSort?: boolean;
    title?: string;
    /** Heading element, "h1" when the list is the whole page. */
    as?: "h1" | "h2";
    groups?: ItemGroups;
    /** Leaves out the list, such as before the first results are there. */
    hideItems?: boolean;
  }>();

  const emit = defineEmits<{
    (e: "refresh"): void;
  }>();

  const { openDialog } = useDialog();
  const preferences = useViewPreferences();
  const { t } = useI18n();
  const columns = computed(() =>
    makeColumns({
      t,
      refresh: () => emit("refresh"),
      disableSort: props.disableSort,
    })
  );

  const itemView = computed(() => props.view ?? preferences.value.itemView);

  const views = [
    { id: "list", icon: MdiFormatListBulleted },
    { id: "card", icon: MdiCardTextOutline },
    { id: "table", icon: MdiTable },
  ] as const;

  const total = computed(() => props.pagination?.totalSize ?? props.items.length);
</script>

<template>
  <section>
    <MaintenanceEditModal />
    <ItemChangeDetails />

    <div class="mb-3 flex flex-wrap items-center gap-2" :class="{ 'mt-4': as !== 'h1' }">
      <BaseSectionHeader :as="as" class="pb-0" :class="$slots.filters ? 'w-full pb-2' : 'mr-auto'">
        <span class="flex items-baseline gap-2">
          {{ title ?? $t("components.item.view.selectable.items") }}
          <span class="text-base font-normal tracking-normal text-muted-foreground">{{ total }}</span>
        </span>
      </BaseSectionHeader>
      <slot name="filters" />
      <div class="ml-auto flex items-center gap-2">
        <slot name="controls" :view="itemView" />
        <ButtonGroup v-if="!props.view" role="group" :aria-label="$t('components.item.view.selectable.view')">
          <Button
            v-for="option in views"
            :key="option.id"
            size="icon"
            class="size-9"
            :variant="itemView === option.id ? 'secondary' : 'outline'"
            :aria-label="$t(`components.item.view.selectable.${option.id}`)"
            :title="$t(`components.item.view.selectable.${option.id}`)"
            :aria-pressed="itemView === option.id"
            @click="preferences.itemView = option.id"
          >
            <component :is="option.icon" class="size-5" aria-hidden="true" />
          </Button>
        </ButtonGroup>
        <Button
          size="icon"
          variant="outline"
          class="size-9"
          :aria-label="$t('components.item.view.table.table_settings')"
          :title="$t('components.item.view.table.table_settings')"
          @click="openDialog(DialogID.ItemTableSettings)"
        >
          <MdiCog class="size-5" aria-hidden="true" />
        </Button>
      </div>
    </div>
    <slot name="notice" />

    <DataTable
      v-if="!hideItems"
      :view="itemView"
      :columns="preferences.quickActions.enabled ? columns : columns.filter(c => c.enableHiding !== false)"
      :data="items"
      :location-flat-tree="locationFlatTree"
      :external-pagination="pagination"
      :groups="itemView === 'table' ? undefined : groups"
      @refresh="$emit('refresh')"
    />
  </section>
</template>
