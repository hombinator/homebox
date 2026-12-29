<template>
  <div class="flex items-center gap-1">
    <button
      type="button"
      class="-ml-1.5 flex size-8 shrink-0 items-center justify-center rounded-md hover:bg-accent"
      :aria-expanded="!collapsed"
      :aria-label="$t(collapsed ? 'items.expand_group' : 'items.collapse_group', { name: group.name })"
      @click="$emit('toggle')"
    >
      <MdiChevronDown class="size-5 transition-transform" :class="{ '-rotate-90': collapsed }" aria-hidden="true" />
    </button>
    <h3 class="flex items-baseline gap-2 text-lg font-bold tracking-tight">
      <NuxtLink v-if="group.id" :to="`/location/${group.id}`" class="hover:underline">{{ group.name }}</NuxtLink>
      <template v-else>{{ group.name }}</template>
      <span class="text-sm font-normal text-muted-foreground">{{ group.count }}</span>
    </h3>
  </div>
</template>

<script setup lang="ts">
  import MdiChevronDown from "~icons/mdi/chevron-down";
  import type { ItemGroup } from "./groups";

  defineProps<{ group: ItemGroup; collapsed?: boolean }>();
  defineEmits<{ toggle: [] }>();
</script>
