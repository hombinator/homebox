<script setup lang="ts">
  import type { HTMLAttributes } from "vue";
  import { useI18n } from "vue-i18n";
  import { useSidebar } from "./utils";
  import { cn } from "@/lib/utils";
  import MdiChevronLeft from "~icons/mdi/chevron-left";

  const props = defineProps<{
    class?: HTMLAttributes["class"];
  }>();

  const { t } = useI18n();
  const { isMobile, state, toggleSidebar } = useSidebar();

  const label = computed(() =>
    state.value === "collapsed" ? t("components.app.sidebar.expand") : t("components.app.sidebar.collapse")
  );
</script>

<template>
  <!-- Visible handle on the edge of the desktop sidebar. The mobile sheet closes by itself. -->
  <button
    v-if="!isMobile"
    type="button"
    data-sidebar="rail"
    :aria-label="label"
    :aria-expanded="state === 'expanded'"
    :title="label"
    :class="
      cn(
        'absolute -right-3 top-[calc(var(--header-height)/2-0.625rem)] z-20 flex size-5 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-md outline-none after:absolute after:-inset-1 transition-colors hover:bg-primary/90 focus-visible:ring-2 focus-visible:ring-ring',
        props.class
      )
    "
    @click="toggleSidebar"
  >
    <MdiChevronLeft
      :class="cn('size-4 transition-transform duration-200', state === 'collapsed' && 'rotate-180')"
      aria-hidden="true"
    />
  </button>
</template>
