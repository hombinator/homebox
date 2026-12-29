<template>
  <section class="rounded-lg bg-muted/60 p-4" aria-live="polite">
    <h3 class="flex items-baseline gap-2 font-bold">
      {{ $t("capture.recent") }}
      <span class="text-sm font-normal text-muted-foreground">{{ captures.length }}</span>
    </h3>
    <p class="text-sm text-muted-foreground">{{ $t("capture.recent_hint") }}</p>
    <ul class="mt-2 divide-y md:max-h-96 md:overflow-y-auto">
      <li v-for="capture in captures" :key="capture.key" class="flex items-center gap-2 py-1.5">
        <div class="min-w-0 grow">
          <NuxtLink
            :to="`/item/${capture.itemId}`"
            class="block truncate text-sm font-medium hover:underline"
            @click="$emit('leave')"
          >
            {{ capture.name }}
          </NuxtLink>
          <p class="truncate text-xs text-muted-foreground">{{ capture.text }}</p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          class="h-9 shrink-0 px-2 text-primary hover:text-primary"
          :disabled="undoing === capture.key"
          :aria-label="$t('capture.undo_named', { name: capture.name })"
          @click="takeBack(capture)"
        >
          {{ $t("history.undo") }}
        </Button>
      </li>
    </ul>
    <Button type="button" variant="outline" size="sm" class="mt-3 h-9 w-full" @click="print">
      <MdiPrinter aria-hidden="true" />
      {{ $t("capture.print_labels", { count: itemIds.length }) }}
    </Button>
  </section>
</template>

<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import MdiPrinter from "~icons/mdi/printer-outline";
  import { Button } from "~/components/ui/button";
  import { useDialog } from "~/components/ui/dialog-provider";
  import { DialogID } from "~/components/ui/dialog-provider/utils";
  import { toast } from "@/components/ui/sonner";
  import type { Capture } from "~/composables/use-recent-captures";

  defineEmits<{ leave: [] }>();

  const { t } = useI18n();
  const { openDialog } = useDialog();
  const { captures, undo } = useRecentCaptures();
  const itemIds = computed(() => [...new Set(captures.value.map(capture => capture.itemId))]);

  const undoing = ref<string | null>(null);
  async function takeBack(capture: Capture) {
    undoing.value = capture.key;
    if (!(await undo(capture))) toast.error(t("history.undo_failed"));
    undoing.value = null;
  }

  const print = () => openDialog(DialogID.PrintLabelTemplate, { params: { itemIds: itemIds.value } });
</script>
