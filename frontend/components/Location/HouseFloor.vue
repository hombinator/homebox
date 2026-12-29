<template>
  <span class="self-center text-sm font-bold text-muted-foreground" :title="name(floor)">
    <span aria-hidden="true">{{ name(floor, true) }}</span>
    <span class="sr-only">{{ name(floor) }}</span>
  </span>
  <ul
    class="flex flex-wrap gap-px overflow-hidden border-2 border-t-0 border-secondary bg-border"
    :class="{ 'border-t-2': top }"
    :aria-label="name(floor)"
  >
    <li
      v-for="room in rooms"
      :key="room.id"
      class="flex min-w-0 grow"
      :class="mini ? 'basis-[22%]' : 'basis-[42%] md:basis-[20%]'"
    >
      <LocationRoom
        :room="room"
        :mini="mini"
        :pressed="mini ? undefined : room.id === selected"
        @click="$emit('select', room)"
      />
    </li>
  </ul>
</template>

<script setup lang="ts">
  import type { Room } from "~~/composables/use-house";
  import LocationRoom from "./Room.vue";

  defineProps<{ floor: number; rooms: Room[]; selected?: string | null; mini?: boolean; top?: boolean }>();
  defineEmits<{ select: [room: Room] }>();

  const { name } = useFloorNames();
</script>
