<template>
  <ul v-if="similar.length > 0" class="divide-y rounded-lg bg-accent text-sm text-accent-foreground">
    <li v-for="item in similar" :key="item.id" class="flex items-center gap-2 py-1.5 pl-3 pr-1.5">
      <p class="min-w-0 grow">
        <span class="font-medium">{{ $t("capture.exists", { name: item.name }) }}</span>
        <span class="block truncate text-xs">
          {{ [$t("items.stock.pieces", { count: item.quantity }), whereIs(item)].filter(Boolean).join(", ") }}
        </span>
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        class="h-9 shrink-0"
        :disabled="saving"
        :aria-label="$t('capture.add_to', { count: amount, name: item.name })"
        @click="addTo(item)"
      >
        {{ $t("capture.add_there", { count: amount }) }}
      </Button>
    </li>
  </ul>
</template>

<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import type { EntityPatch, EntitySummary } from "~~/lib/api/types/data-contracts";
  import { findSimilar, longestWord } from "~~/lib/capture";
  import { changeStock } from "~~/lib/stock";
  import { Button } from "~/components/ui/button";
  import { toast } from "@/components/ui/sonner";

  const props = defineProps<{ name: string; amount: number }>();
  const emit = defineEmits<{ added: [item: EntitySummary] }>();

  const { t } = useI18n();
  const api = useUserApi();
  const { whereIs } = usePlaces();
  const { add } = useRecentCaptures();

  const similar = shallowRef<EntitySummary[]>([]);
  let latest = 0;
  async function look() {
    const request = ++latest;
    // The server looks for the exact text, so ask for one word and compare the rest here.
    const q = longestWord(props.name);
    const found = q.length < 3 ? null : await api.items.getAll({ q, page: 1, pageSize: 100 }).catch(() => null);
    if (request !== latest) return;
    similar.value = found && !found.error ? findSimilar(props.name, found.data.items) : [];
  }
  watchDebounced(() => props.name, look, { debounce: 300, immediate: true });
  // An emptied field after saving should not keep the hint for a moment.
  watch(
    () => props.name,
    name => {
      if (name) return;
      latest++;
      similar.value = [];
    }
  );

  const saving = ref(false);
  async function addTo(item: EntitySummary) {
    saving.value = true;
    const change = { id: item.id, ...changeStock(item, props.amount) } as EntityPatch;
    const result = await api.items.patch(item.id, change).catch(() => null);
    saving.value = false;
    if (!result || result.error) {
      toast.error(t("items.toast.failed_adjust_quantity"));
      return;
    }
    add({
      itemId: item.id,
      name: item.name,
      text: [t("capture.added", { count: props.amount }), whereIs(item)].filter(Boolean).join(", "),
      added: props.amount,
    });
    emit("added", item);
  }
</script>
