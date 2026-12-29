<template>
  <div
    v-if="rows.length > 0"
    class="sticky bottom-20 z-20 mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-secondary py-2 pl-4 pr-2 text-secondary-foreground shadow-lg md:bottom-4"
    role="region"
    :aria-label="$t('global.actions')"
  >
    <Checkbox
      class="size-5 border-secondary-foreground"
      :model-value="table.getIsAllPageRowsSelected() ? true : 'indeterminate'"
      :aria-label="$t('components.item.view.selectable.select_all')"
      @update:model-value="table.toggleAllPageRowsSelected(!!$event)"
    />
    <span class="mr-auto" aria-live="polite">
      {{ $t("components.item.view.selectable.selected", { count: rows.length }) }}
    </span>
    <Button size="sm" variant="ghost" class="bg-secondary-foreground/15" @click="change({ changeLocation: true })">
      {{ $t("components.item.view.selectable.move") }}
    </Button>
    <Button
      size="sm"
      variant="ghost"
      class="bg-secondary-foreground/15"
      @click="change({ addTags: true, removeTags: true })"
    >
      {{ $t("global.tags") }}
    </Button>
    <Button
      size="sm"
      variant="ghost"
      class="bg-secondary-foreground/15"
      @click="openDialog(DialogID.PrintLabelTemplate, { params: { itemIds: rows.map(row => row.original.id) } })"
    >
      {{ $t("components.item.view.selectable.labels") }}
    </Button>
    <DropdownAction
      :multi="{ items: rows, columns: table.getAllColumns() }"
      :view="view === 'table' ? 'table' : 'list'"
      :table="table"
      @expand="table.toggleAllRowsExpanded()"
      @refresh="$emit('refresh')"
    />
    <Button
      size="icon"
      variant="ghost"
      class="size-8"
      :aria-label="$t('components.item.view.selectable.clear')"
      @click="table.resetRowSelection()"
    >
      <MdiClose class="size-5" />
    </Button>
  </div>
</template>

<script setup lang="ts">
  import type { Table as TableType } from "@tanstack/vue-table";
  import { useI18n } from "vue-i18n";
  import type { ViewType } from "~~/composables/use-preferences";
  import type { EntitySummary } from "~/lib/api/types/data-contracts";
  import MdiClose from "~icons/mdi/close";
  import { Button } from "@/components/ui/button";
  import { Checkbox } from "@/components/ui/checkbox";
  import { useDialog } from "@/components/ui/dialog-provider";
  import { DialogID } from "~/components/ui/dialog-provider/utils";
  import { toast } from "~/components/ui/sonner";
  import DropdownAction from "./data-table-dropdown.vue";

  const props = defineProps<{ table: TableType<EntitySummary>; view: ViewType }>();
  const emit = defineEmits<{ refresh: [] }>();

  const { t } = useI18n();
  const { openDialog } = useDialog();
  const rows = computed(() => props.table.getSelectedRowModel().rows);

  function change(what: { changeLocation?: boolean; addTags?: boolean; removeTags?: boolean }) {
    openDialog(DialogID.ItemChangeDetails, {
      params: { items: rows.value.map(row => row.original), ...what },
      onClose: changed => {
        if (!changed) return;
        toast.success(
          t(
            `components.item.view.table.dropdown.${what.changeLocation ? "change_location_success" : "change_tags_success"}`
          )
        );
        props.table.resetRowSelection();
        emit("refresh");
      },
    });
  }
</script>
