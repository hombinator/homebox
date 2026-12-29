<template>
  <Card class="flex flex-col gap-4 p-4" role="region" :aria-label="$t('items.preview_of', { name: item.name })">
    <div class="flex items-start gap-3">
      <ItemIcon
        v-if="!photo"
        :icon="item.entityType?.icon"
        :color="item.entityType?.color"
        :low="current.needsRestock"
      />
      <div class="min-w-0 grow">
        <h2 class="break-words text-lg font-bold leading-snug tracking-tight">{{ item.name }}</h2>
        <NuxtLink v-if="placeId" :to="`/location/${placeId}`" class="text-sm text-muted-foreground hover:underline">
          {{ whereIs(current) }}
        </NuxtLink>
      </div>
      <Button
        size="icon"
        variant="ghost"
        class="-mr-2 -mt-1 size-8 shrink-0"
        :aria-label="$t('items.close_preview')"
        @click="$emit('close')"
      >
        <MdiClose class="size-5" aria-hidden="true" />
      </Button>
    </div>

    <img v-if="photo" :src="photo" :alt="item.name" class="max-h-56 w-full rounded-lg bg-muted object-contain" />

    <ItemStock v-if="current.stockMode !== 'none'" :item="current" @updated="details = $event" />
    <p v-else-if="current.quantity !== 1" class="text-sm">
      {{ $t("items.stock.pieces", { count: current.quantity }) }}
    </p>

    <ItemTagList :tags="current.tags" :max="12" />
    <Markdown v-if="current.description" class="line-clamp-6 text-sm" :source="current.description" />

    <section v-if="events.length > 0" class="border-t pt-3">
      <h3 class="text-sm font-bold">{{ $t("menu.history") }}</h3>
      <ul class="divide-y">
        <HistoryEntry v-for="event in events" :key="event.id" :event="event" :show-name="false" compact />
      </ul>
    </section>

    <div class="flex flex-wrap gap-2 border-t pt-4">
      <Button size="sm" class="h-9 grow" as-child>
        <NuxtLink :to="`/item/${item.id}`">{{ $t("items.open") }}</NuxtLink>
      </Button>
      <Button size="sm" variant="outline" class="h-9" @click="move">
        {{ $t("components.item.view.selectable.move") }}
      </Button>
      <Button
        size="sm"
        variant="outline"
        class="h-9"
        @click="openDialog(DialogID.PrintLabelTemplate, { params: { itemIds: [item.id] } })"
      >
        {{ $t("items.label") }}
      </Button>
    </div>
  </Card>
</template>

<script setup lang="ts">
  import type { EntityEvent, EntityOut, EntitySummary } from "~~/lib/api/types/data-contracts";
  import MdiClose from "~icons/mdi/close";
  import { Button } from "@/components/ui/button";
  import { Card } from "@/components/ui/card";
  import { useDialog } from "@/components/ui/dialog-provider";
  import { DialogID } from "~/components/ui/dialog-provider/utils";
  import Markdown from "~/components/global/Markdown.vue";
  import HistoryEntry from "~/components/History/Entry.vue";
  import ItemIcon from "~/components/Item/Icon.vue";
  import ItemStock from "~/components/Item/Stock.vue";
  import ItemTagList from "~/components/Item/TagList.vue";

  const EVENTS_SHOWN = 3;

  const props = defineProps<{ item: EntitySummary }>();
  const emit = defineEmits<{ close: [] }>();

  const api = useUserApi();
  const { openDialog } = useDialog();
  const { whereIs, byId } = usePlaces();

  // What the list knows shows right away, the rest follows.
  const details = shallowRef<EntityOut | null>(null);
  const events = shallowRef<EntityEvent[]>([]);
  const current = computed(() => (details.value?.id === props.item.id ? details.value : props.item));

  let latest = 0;
  async function load() {
    const request = ++latest;
    const { id } = props.item;
    const [item, history] = await Promise.all([
      api.items.get(id).catch(() => null),
      api.history.getAll({ entityId: id, pageSize: EVENTS_SHOWN }).catch(() => null),
    ]);
    if (request !== latest) return;
    if (item?.status === 404) {
      emit("close");
      return;
    }
    if (item && !item.error) details.value = item.data;
    if (history && !history.error) events.value = history.data.items;
  }
  watch(
    () => props.item.id,
    () => {
      events.value = [];
      void load();
    },
    { immediate: true }
  );
  onServerEvent(ServerEvent.EntityMutation, () => void load());

  const photo = computed(() => {
    const id = current.value.imageId;
    return id ? api.authURL(`/entities/${props.item.id}/attachments/${id}`) : null;
  });
  const placeId = computed(() => {
    const id = current.value.location?.id ?? current.value.parent?.id;
    return id && byId.value.has(id) ? id : undefined;
  });

  function move() {
    openDialog(DialogID.ItemChangeDetails, { params: { items: [current.value], changeLocation: true } });
  }
</script>
