<template>
  <button
    type="button"
    class="flex w-full min-w-0 flex-col gap-0.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
    :class="[
      mini ? 'min-h-14 px-2.5 py-2' : 'min-h-24 p-3 md:min-h-28',
      pressed ? 'bg-primary text-primary-foreground' : 'bg-card hover:bg-accent hover:text-accent-foreground',
    ]"
    :aria-pressed="pressed"
  >
    <span class="w-full" :class="mini ? 'truncate text-sm font-medium' : 'break-words font-bold leading-tight'">
      {{ room.name }}
    </span>
    <span v-if="!mini" class="line-clamp-2 grow text-sm" :class="{ 'text-muted-foreground': !pressed }">
      {{ room.description }}
    </span>
    <span class="text-sm" :class="{ 'text-muted-foreground': mini && !pressed }">
      <template v-if="mini">{{ room.items || $t("locations.empty_container").toLowerCase() }}</template>
      <template v-else>{{ content }}</template>
    </span>
  </button>
</template>

<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import type { Room } from "~~/composables/use-house";

  const props = defineProps<{ room: Room; mini?: boolean; pressed?: boolean }>();

  const { t } = useI18n();
  const content = computed(() => {
    const parts = [];
    if (props.room.items > 0) parts.push(t("locations.item_count", { count: props.room.items }));
    if (props.room.boxes > 0) parts.push(t("locations.box_count", { count: props.room.boxes }));
    return parts.join(", ") || t("locations.empty_container");
  });
</script>
