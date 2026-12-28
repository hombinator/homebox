<template>
  <li
    class="grid items-center gap-x-3 py-3"
    :class="
      compact
        ? 'grid-cols-[2rem_minmax(0,1fr)_auto]'
        : 'grid-cols-[2rem_minmax(0,1fr)_auto] sm:grid-cols-[3.25rem_2rem_minmax(0,1fr)_auto]'
    "
  >
    <time
      v-if="!compact"
      :datetime="event.happenedAt"
      class="hidden text-sm tabular-nums text-muted-foreground sm:block"
    >
      {{ time }}
    </time>
    <span
      class="flex size-8 items-center justify-center rounded-full text-sm font-bold"
      :class="colorOf(event.userId)"
      aria-hidden="true"
    >
      {{ [...event.userName.trim()][0]?.toLocaleUpperCase() }}
    </span>

    <div class="min-w-0">
      <p class="text-pretty [overflow-wrap:anywhere]" :class="{ 'text-muted-foreground': event.undoneAt }">
        <template v-if="showName && event.entityName">
          <NuxtLink v-if="link" :to="link" class="font-bold hover:underline">{{ event.entityName }}</NuxtLink>
          <span v-else class="font-bold">{{ event.entityName }}</span>
          {{ " " }}
        </template>
        <template v-if="texts.length === 0">
          {{ showName ? action : sentence }}
          <template v-if="isBulk"> {{ $t("history.about_items", { count: event.count }) }}</template>
        </template>
        <component :is="event.undoneAt ? 's' : 'span'" v-else>
          <span v-for="(text, i) in shown" :key="i" :class="{ block: shown.length > 1 }">
            <template v-if="text.label">{{ text.label }}{{ " " }}</template>
            <s class="text-muted-foreground decoration-1" :title="text.from">{{ clip(text.from) }}</s>
            <span aria-hidden="true"> → </span>
            <span :title="text.to">{{ clip(text.to) }}</span>
          </span>
        </component>
        <span v-if="shown.length < texts.length" class="block text-sm text-muted-foreground">
          {{ $t("history.more_changes", { count: texts.length - shown.length }) }}
        </span>
      </p>
      <p class="hyphens-manual text-sm text-muted-foreground">
        <time v-if="!compact" :datetime="event.happenedAt" class="sm:hidden">{{ time }}, </time>{{ details
        }}<span v-if="compact" class="sm:hidden">, <DateTime :date="event.happenedAt" format="ago" /></span>
      </p>
    </div>

    <span v-if="compact" class="hidden shrink-0 text-right text-sm text-muted-foreground sm:block">
      <DateTime :date="event.happenedAt" format="ago" />
    </span>
    <Button
      v-else-if="event.canUndo"
      variant="ghost"
      class="px-2 text-primary hover:text-primary"
      :disabled="undoing"
      :aria-label="$t('history.undo_change', { name: event.entityName })"
      @click="undo"
    >
      {{ $t("history.undo") }}
    </Button>
  </li>
</template>

<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import type { EntityEvent } from "~~/lib/api/types/data-contracts";
  import { Button } from "@/components/ui/button";
  import { toast } from "@/components/ui/sonner";
  import DateTime from "~/components/global/DateTime.vue";

  const props = withDefaults(
    defineProps<{
      event: EntityEvent;
      /** Off where all entries are about the same item. */
      showName?: boolean;
      /** For the overview: without undo and with only the first change. */
      compact?: boolean;
    }>(),
    { showName: true }
  );
  const emit = defineEmits<{ changed: [] }>();

  const { t } = useI18n();
  const api = useUserApi();
  const { colorOf } = useMembers();
  const { changeTexts, actionText, placeText } = useHistoryTexts();

  const time = computed(() => fmtDate(props.event.happenedAt, "human", "time"));
  const isBulk = computed(() => props.event.kind === "imported" || props.event.kind === "wiped");
  const texts = computed(() => changeTexts(props.event));
  const shown = computed(() => (props.compact ? texts.value.slice(0, 1) : texts.value));
  const action = computed(() => actionText(props.event));
  // On its own it is the start of a sentence.
  const sentence = computed(() => action.value.charAt(0).toLocaleUpperCase() + action.value.slice(1));
  const link = computed(() =>
    props.event.entityExists ? `/${props.event.isLocation ? "location" : "item"}/${props.event.entityId}` : undefined
  );

  const details = computed(() => {
    const { event } = props;
    if (event.undoneAt) return [event.userName, t("history.undone", { name: event.undoneBy })].join(", ");
    return [
      event.userName,
      texts.value.length > 0 && action.value,
      event.kind === "stock" && event.count > 1 && t("history.times", { count: event.count }),
      placeText(event),
    ]
      .filter(Boolean)
      .join(", ");
  });

  const MAX_LENGTH = 80;
  const clip = (text: string) => (text.length > MAX_LENGTH ? `${text.slice(0, MAX_LENGTH).trimEnd()}…` : text);

  const undoing = ref(false);
  async function undo() {
    undoing.value = true;
    try {
      const { error, status } = await api.history.undo(props.event.id);
      if (error) toast.error(t(status === 409 ? "history.undo_outdated" : "history.undo_failed"));
      else toast.success(t("history.undone_toast", { name: props.event.entityName }));
    } catch {
      toast.error(t("history.undo_failed"));
    }
    undoing.value = false;
    emit("changed");
  }
</script>
