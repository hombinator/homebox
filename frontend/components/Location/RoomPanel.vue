<template>
  <Card class="flex flex-col gap-4 p-5">
    <div>
      <h2 class="break-words text-2xl font-bold leading-tight tracking-tight">{{ room.name }}</h2>
      <p v-if="room.description" class="mt-1 whitespace-pre-line text-muted-foreground">{{ room.description }}</p>
    </div>

    <ul v-if="entries.length > 0" class="divide-y">
      <li v-for="entry in entries" :key="entry.id">
        <NuxtLink :to="entry.to" class="-mx-2 flex min-h-14 items-center gap-3 rounded-lg p-2 hover:bg-accent">
          <ItemIcon :icon="entry.icon" :color="entry.color" :fallback="entry.fallback" :low="entry.low" />
          <span class="min-w-0 grow">
            <span class="block truncate font-medium">{{ entry.name }}</span>
            <span v-if="entry.detail" class="block truncate text-sm text-muted-foreground">{{ entry.detail }}</span>
          </span>
          <span v-if="entry.low" class="rounded-md bg-destructive/10 px-2 py-0.5 text-xs font-medium text-destructive">
            {{ $t("items.stock.restock") }}
          </span>
        </NuxtLink>
      </li>
      <li v-if="loose.length > SHOWN" class="py-3 text-sm text-muted-foreground">
        {{ $t("components.search.dialog.more", { count: loose.length - SHOWN }) }}
      </li>
    </ul>
    <p v-else>{{ $t("locations.nothing_inside") }}</p>

    <div class="flex flex-wrap gap-2">
      <Button as-child>
        <NuxtLink :to="`/location/${room.id}`">{{ $t("locations.open_location") }}</NuxtLink>
      </Button>
      <Button
        variant="outline"
        @click="openDialog(DialogID.CreateEntity, { params: { baseType: 'item', locationId: room.id } })"
      >
        <MdiPlus aria-hidden="true" /> {{ $t("locations.add_item") }}
      </Button>
    </div>

    <div v-if="!isContainer(room.id)" class="flex items-center gap-3 border-t pt-4">
      <Label :for="floorId" class="shrink-0">{{ $t("locations.floor.label") }}</Label>
      <LocationFloorSelect :id="floorId" :model-value="floor" @update:model-value="$emit('floor', $event)" />
    </div>
  </Card>
</template>

<script setup lang="ts">
  import MdiPlus from "~icons/mdi/plus";
  import MdiTag from "~icons/mdi/tag-outline";
  import { Button } from "@/components/ui/button";
  import { Card } from "@/components/ui/card";
  import { Label } from "@/components/ui/label";
  import { useDialog } from "@/components/ui/dialog-provider";
  import { DialogID } from "@/components/ui/dialog-provider/utils";
  import type { Room } from "~~/composables/use-house";
  import type { EntitySummary, TreeItem } from "~~/lib/api/types/data-contracts";
  import ItemIcon from "~/components/Item/Icon.vue";
  import LocationFloorSelect from "./FloorSelect.vue";

  const props = defineProps<{ room: Room; floor: number | null }>();
  defineEmits<{ floor: [floor: number | null] }>();

  const SHOWN = 12;
  const floorId = useId();
  const api = useUserApi();
  const { openDialog } = useDialog();
  const { isContainer, placeIcon } = usePlaces();

  // The tree only has names, stock comes with the items.
  const items = ref(new Map<string, EntitySummary>());
  watch(
    () => props.room,
    async room => {
      const { data, error } = await api.items.getAll({ parentIds: [room.id] });
      if (room.id === props.room.id && !error) items.value = new Map(data.items.map(item => [item.id, item]));
    },
    { immediate: true }
  );

  const names = (node: TreeItem) => (node.children ?? []).map(child => child.name).join(", ");
  const places = computed(() => props.room.node.children.filter(child => child.type === "location"));
  const loose = computed(() => props.room.node.children.filter(child => child.type !== "location"));

  const entries = computed(() => [
    ...places.value.map(place => ({
      id: place.id,
      to: `/location/${place.id}`,
      name: place.name,
      detail: names(place),
      icon: place.icon,
      color: place.color,
      fallback: placeIcon(place.id),
      low: false,
    })),
    ...loose.value.slice(0, SHOWN).map(node => ({
      id: node.id,
      to: `/item/${node.id}`,
      name: node.name,
      detail: names(node),
      icon: node.icon,
      color: node.color,
      fallback: MdiTag,
      low: items.value.get(node.id)?.needsRestock ?? false,
    })),
  ]);
</script>
