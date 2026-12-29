<template>
  <ul v-if="tags.length > 0" class="flex flex-wrap gap-1" :aria-label="$t('global.tags')">
    <li
      v-for="tag in shown"
      :key="tag.id"
      class="flex max-w-40 items-center gap-1.5 rounded-md bg-muted px-1.5 py-0.5 text-xs text-muted-foreground"
    >
      <span
        v-if="tag.color"
        class="size-2 shrink-0 rounded-full"
        :style="{ backgroundColor: tag.color }"
        aria-hidden="true"
      />
      <span class="truncate">{{ tag.name }}</span>
    </li>
    <li v-if="tags.length > shown.length" class="px-1 py-0.5 text-xs text-muted-foreground">
      +{{ tags.length - shown.length }}
    </li>
  </ul>
</template>

<script setup lang="ts">
  import type { TagSummary } from "~~/lib/api/types/data-contracts";

  const props = withDefaults(defineProps<{ tags: TagSummary[]; max?: number }>(), { max: 3 });
  const shown = computed(() => props.tags.slice(0, props.max));
</script>
