<template>
  <Card class="p-4 sm:px-5">
    <div class="mb-1 flex items-baseline justify-between gap-3">
      <h2 class="text-lg font-bold tracking-tight">{{ title }}</h2>
      <NuxtLink v-if="to" :to="to" class="text-sm text-muted-foreground hover:text-foreground hover:underline">
        {{ $t("home.show_all") }}
        <span class="sr-only">: {{ title }}</span>
      </NuxtLink>
    </div>
    <slot />
  </Card>
</template>

<script setup lang="ts">
  import type { RouteLocationRaw } from "vue-router";
  import { Card } from "@/components/ui/card";

  defineProps<{ title: string; to?: RouteLocationRaw }>();
</script>
