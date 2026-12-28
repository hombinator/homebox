<template>
  <nav
    class="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-card px-1 pb-[calc(0.375rem+env(safe-area-inset-bottom))] pt-1.5 text-card-foreground md:hidden print:hidden"
    :aria-label="$t('components.app.bottom_nav')"
  >
    <template v-for="entry in entries" :key="entry.name">
      <NuxtLink
        v-if="entry.to"
        :to="entry.to"
        class="flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg text-xs text-muted-foreground"
        active-class=""
        exact-active-class="!text-primary font-bold"
      >
        <component :is="entry.icon" class="size-6" aria-hidden="true" />
        <span class="max-w-full truncate">{{ entry.name }}</span>
      </NuxtLink>
      <button
        v-else
        type="button"
        class="flex min-h-12 min-w-0 flex-col items-center justify-center gap-0.5 rounded-lg text-xs"
        :class="entry.main ? 'mx-1 bg-primary text-primary-foreground' : 'text-muted-foreground'"
        :data-sidebar="entry.main ? undefined : 'more'"
        @click="entry.run"
      >
        <component :is="entry.icon" class="size-6" aria-hidden="true" />
        <span class="max-w-full truncate">{{ entry.name }}</span>
      </button>
    </template>
  </nav>
</template>

<script setup lang="ts">
  import type { Component } from "vue";
  import { useI18n } from "vue-i18n";
  import MdiHome from "~icons/mdi/home-outline";
  import MdiTag from "~icons/mdi/tag-outline";
  import MdiQrcodeScan from "~icons/mdi/qrcode-scan";
  import MdiMapMarker from "~icons/mdi/map-marker-outline";
  import MdiMenu from "~icons/mdi/menu";
  import { useSidebar } from "@/components/ui/sidebar";
  import { useDialog } from "@/components/ui/dialog-provider";
  import { DialogID } from "@/components/ui/dialog-provider/utils";

  const { t } = useI18n();
  const { toggleSidebar } = useSidebar();
  const { openDialog } = useDialog();

  type Entry = { name: string; icon: Component; to?: string; run?: () => void; main?: boolean };
  const entries = computed<Entry[]>(() => [
    { name: t("menu.home"), icon: MdiHome, to: "/home" },
    { name: t("global.items"), icon: MdiTag, to: "/search" },
    { name: t("menu.scan"), icon: MdiQrcodeScan, run: () => openDialog(DialogID.Scanner), main: true },
    { name: t("menu.locations"), icon: MdiMapMarker, to: "/locations" },
    { name: t("menu.more"), icon: MdiMenu, run: toggleSidebar },
  ]);
</script>
