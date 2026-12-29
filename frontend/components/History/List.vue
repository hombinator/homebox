<template>
  <Card v-if="data" class="p-4 sm:px-5">
    <p v-if="data.items.length === 0" class="py-2 text-muted-foreground">{{ emptyText }}</p>
    <section v-for="group in days" :key="group.day.getTime()" class="mt-5 first:mt-0">
      <h2 class="font-bold">{{ dayText(group.day) }}</h2>
      <ul class="divide-y">
        <HistoryEntry
          v-for="event in group.events"
          :key="event.id"
          :event="event"
          :show-name="!entityId"
          @changed="changed"
        />
      </ul>
    </section>
    <Button v-if="data.items.length < data.total" variant="outline" class="mt-3 w-full" @click="pages++">
      {{ $t("global.show_more") }}
    </Button>
  </Card>
</template>

<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import type { EntityEvent } from "~~/lib/api/types/data-contracts";
  import type { HistoryKind } from "~~/lib/api/classes/history";
  import { groupByDay } from "~~/lib/history";
  import { Button } from "@/components/ui/button";
  import { Card } from "@/components/ui/card";
  import { toast } from "@/components/ui/sonner";
  import HistoryEntry from "~/components/History/Entry.vue";

  const props = defineProps<{ entityId?: string; userId?: string; kind?: readonly HistoryKind[] }>();
  const emit = defineEmits<{ changed: [] }>();

  const PAGE_SIZE = 50;

  const { t } = useI18n();
  const api = useUserApi();
  const { dayText } = useHistoryTexts();

  const query = computed(() => ({ entityId: props.entityId, userId: props.userId, kind: props.kind }));
  const pages = ref(1);
  watch(query, () => (pages.value = 1), { flush: "sync" });

  type Loaded = { items: EntityEvent[]; total: number };
  // If loading fails, rather what was there a moment ago than nothing.
  let shown: Loaded | null = null;

  async function load(): Promise<Loaded> {
    // All shown pages again, as new entries move the others along.
    const loaded = await Promise.all(
      Array.from({ length: pages.value }, (_, i) =>
        api.history.getAll({ ...query.value, page: i + 1, pageSize: PAGE_SIZE })
      )
    );
    const events = new Map<string, EntityEvent>();
    for (const { data, error } of loaded) {
      if (error) throw error;
      for (const event of data.items) events.set(event.id, event);
    }
    return { items: [...events.values()], total: loaded[0]!.data.total };
  }

  const { data, refresh } = useAsyncData(
    `history-${props.entityId ?? "all"}`,
    async () => {
      try {
        shown = await load();
      } catch (error) {
        console.error("History fetch error:", error);
        toast.error(t("history.failed_to_load"));
      }
      return shown;
    },
    { watch: [query, pages] }
  );

  const days = computed(() => groupByDay(data.value?.items ?? []));
  const emptyText = computed(() => t(props.userId || props.kind ? "history.empty_filtered" : "history.empty"));

  function changed() {
    void refresh();
    emit("changed");
  }
  // Also when somebody else changes something.
  onServerEvent(ServerEvent.EntityMutation, changed);
</script>
