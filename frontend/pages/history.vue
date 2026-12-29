<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import type { HistoryFilter } from "~~/lib/history";
  import { HISTORY_FILTERS } from "~~/lib/history";
  import BaseContainer from "@/components/Base/Container.vue";
  import { Button } from "@/components/ui/button";
  import HistoryList from "~/components/History/List.vue";

  const { t } = useI18n();

  definePageMeta({
    middleware: ["auth"],
  });
  useHead({
    title: "HomeBox | " + t("menu.history"),
  });

  const { members } = useMembers();
  const userId = ref<string>();
  const filter = ref<HistoryFilter>();
</script>

<template>
  <BaseContainer>
    <h1 class="text-3xl font-bold leading-tight tracking-tight">{{ $t("menu.history") }}</h1>
    <p class="mb-5 mt-1 text-muted-foreground">{{ $t("history.subtitle") }}</p>

    <div class="mb-4 flex flex-wrap justify-between gap-x-6 gap-y-2">
      <!-- Alone there is nobody to choose from. -->
      <div
        v-if="members.length > 1"
        class="flex flex-wrap gap-2"
        role="group"
        :aria-label="$t('history.filter_person')"
      >
        <Button
          v-for="person in [{ id: undefined, name: $t('history.everyone') }, ...members]"
          :key="person.id ?? 'everyone'"
          :variant="userId === person.id ? 'secondary' : 'outline'"
          :aria-pressed="userId === person.id"
          @click="userId = person.id"
        >
          {{ person.name }}
        </Button>
      </div>
      <div class="flex flex-wrap gap-2" role="group" :aria-label="$t('history.filter_kind')">
        <Button
          v-for="(_, kind) in HISTORY_FILTERS"
          :key="kind"
          :variant="filter === kind ? 'secondary' : 'outline'"
          :aria-pressed="filter === kind"
          @click="filter = filter === kind ? undefined : kind"
        >
          {{ $t(`history.kind.${kind}`) }}
        </Button>
      </div>
    </div>

    <HistoryList :user-id="userId" :kind="filter && HISTORY_FILTERS[filter]" />
  </BaseContainer>
</template>
