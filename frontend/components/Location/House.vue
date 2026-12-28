<template>
  <div class="isolate">
    <div class="grid grid-cols-[2.75rem_minmax(0,1fr)]">
      <svg
        class="col-start-2 block w-full text-secondary"
        :class="mini ? 'h-8' : 'h-14'"
        viewBox="0 0 100 20"
        preserveAspectRatio="none"
        aria-hidden="true"
      >
        <path d="M0 20 50 1 100 20z" fill="currentColor" />
      </svg>
      <LocationHouseFloor
        v-for="(floor, i) in above"
        :key="floor.floor"
        v-bind="floor"
        :mini="mini"
        :selected="selected"
        :top="i === 0"
        @select="$emit('select', $event)"
      />
    </div>
    <div
      class="-mx-4 border-t-2 border-secondary bg-earth px-4 sm:-mx-5 sm:px-5"
      :class="[mini ? 'pb-4' : 'pb-6', roundEnd && 'rounded-b-xl']"
    >
      <div v-if="below.length > 0" class="grid grid-cols-[2.75rem_minmax(0,1fr)]">
        <LocationHouseFloor
          v-for="floor in below"
          :key="floor.floor"
          v-bind="floor"
          :mini="mini"
          :selected="selected"
          @select="$emit('select', $event)"
        />
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { Room } from "~~/composables/use-house";
  import LocationHouseFloor from "./HouseFloor.vue";

  /** A cross-section of the house, to be put at the edges of a card. */
  const props = defineProps<{
    floors: { floor: number; rooms: Room[] }[];
    selected?: string | null;
    mini?: boolean;
    /** The ground reaches the bottom of the card. */
    roundEnd?: boolean;
  }>();
  defineEmits<{ select: [room: Room] }>();

  const above = computed(() => props.floors.filter(({ floor }) => floor >= 0));
  const below = computed(() => props.floors.filter(({ floor }) => floor < 0));
</script>
