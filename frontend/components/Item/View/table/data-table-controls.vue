<script setup lang="ts">
  import type { Table as TableType } from "@tanstack/vue-table";
  import type { EntitySummary } from "~/lib/api/types/data-contracts";

  import Button from "~/components/ui/button/Button.vue";
  import {
    Pagination,
    PaginationEllipsis,
    PaginationFirst,
    PaginationLast,
    PaginationList,
    PaginationListItem,
  } from "@/components/ui/pagination";
  import type { Pagination as PaginationType } from "../pagination";

  const props = defineProps<{
    table: TableType<EntitySummary>;
    dataLength: number;
    externalPagination?: PaginationType;
  }>();

  const pages = computed(() =>
    props.externalPagination
      ? Math.ceil(props.externalPagination.totalSize / props.externalPagination.pageSize)
      : props.table.getPageCount()
  );

  const setPage = (page: number) => {
    if (props.externalPagination) {
      if (page !== props.externalPagination.page) {
        // clear selection and expanded
        props.table.resetRowSelection();
        props.table.resetExpanded();
      }
      props.externalPagination.setPage(page);
    } else {
      props.table.setPageIndex(page - 1);
    }
  };
</script>

<template>
  <div v-if="pages > 1" class="flex justify-center">
    <Pagination
      v-slot="{ page }"
      :aria-label="$t('components.item.view.table.pagination_bottom')"
      :items-per-page="externalPagination ? externalPagination.pageSize : table.getState().pagination.pageSize"
      :total="externalPagination ? externalPagination.totalSize : dataLength"
      :sibling-count="2"
      :page="externalPagination ? externalPagination.page : table.getState().pagination.pageIndex + 1"
      @update:page="val => setPage(val)"
    >
      <PaginationList v-slot="{ items: pageItems }" class="flex items-center gap-1">
        <PaginationFirst @click="() => setPage(1)" />
        <template v-for="(item, index) in pageItems">
          <PaginationListItem v-if="item.type === 'page'" :key="index" :value="item.value" as-child>
            <Button
              class="size-10 p-0"
              :variant="item.value === page ? 'default' : 'outline'"
              @click="() => setPage(item.value)"
            >
              {{ item.value }}
            </Button>
          </PaginationListItem>
          <PaginationEllipsis v-else :key="item.type" :index="index" />
        </template>
        <PaginationLast
          @click="
            () =>
              setPage(
                externalPagination
                  ? Math.ceil(externalPagination.totalSize / externalPagination.pageSize)
                  : table.getPageCount()
              )
          "
        />
      </PaginationList>
    </Pagination>
  </div>
</template>
