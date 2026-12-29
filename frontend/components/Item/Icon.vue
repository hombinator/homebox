<template>
  <span
    class="flex size-9 shrink-0 items-center justify-center overflow-hidden rounded-lg"
    :class="low ? 'bg-destructive/10 text-destructive' : 'bg-accent text-accent-foreground'"
    :style="!low && color ? { color, backgroundColor: `color-mix(in srgb, ${color} 14%, transparent)` } : undefined"
    aria-hidden="true"
  >
    <component :is="getIconComponent(icon, fallback)" class="size-5" />
  </span>
</template>

<script setup lang="ts">
  import type { Component } from "vue";
  import MdiTag from "~icons/mdi/tag-outline";
  import { getIconComponent } from "~/lib/icons";

  withDefaults(defineProps<{ icon?: string | null; color?: string | null; fallback?: Component; low?: boolean }>(), {
    icon: undefined,
    color: undefined,
    fallback: () => MdiTag,
  });
</script>
