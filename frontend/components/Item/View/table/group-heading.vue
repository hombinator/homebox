<template>
  <h3 class="flex items-baseline gap-2 text-lg font-bold tracking-tight">
    <NuxtLink v-if="group.id" :to="`/location/${group.id}`" class="hover:underline">{{ group.name }}</NuxtLink>
    <template v-else>{{ group.name }}</template>
    <span class="text-sm font-normal text-muted-foreground">{{ group.count }}</span>
  </h3>
</template>

<script setup lang="ts">
  import type { ItemGroup } from "./groups";

  defineProps<{ group: ItemGroup }>();
</script>
