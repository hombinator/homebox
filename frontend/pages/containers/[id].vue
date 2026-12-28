<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import MdiPlus from "~icons/mdi/plus";
  import BaseContainer from "@/components/Base/Container.vue";
  import BaseSectionHeader from "@/components/Base/SectionHeader.vue";
  import { Badge } from "@/components/ui/badge";
  import { Button } from "@/components/ui/button";
  import { useDialog } from "@/components/ui/dialog-provider";
  import { DialogID } from "@/components/ui/dialog-provider/utils";
  import { Input } from "@/components/ui/input";
  import { toast } from "@/components/ui/sonner";
  import LocationContainerCard from "~/components/Location/ContainerCard.vue";
  import { ServerEvent, onServerEvent } from "@/composables/use-server-events";
  import type { EntitySummary } from "~~/lib/api/types/data-contracts";
  import { useEntityTypeStore } from "~~/stores/entityTypes";

  definePageMeta({
    middleware: ["auth"],
  });

  const { t } = useI18n();
  const { openDialog } = useDialog();
  const api = useUserApi();
  const route = useRoute();
  const entityTypeStore = useEntityTypeStore();

  const typeId = computed(() => route.params.id as string);
  const type = computed(() => entityTypeStore.containerTypes.find(candidate => candidate.id === typeId.value) ?? null);

  useHead({ title: computed(() => `HomeBox | ${type.value?.name ?? ""}`) });

  const search = ref("");
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

  const { data, refresh } = useAsyncData(
    () => typeId.value + "_containers",
    async () => {
      const empty = { containers: [] as EntitySummary[], items: [] as EntitySummary[] };
      const containers = await api.items.getAll({ entityTypeIds: [typeId.value] });
      if (containers.error) {
        toast.error(t("locations.toast.failed_load_location"));
        return empty;
      }
      if (containers.data.items.length === 0) return empty;

      const items = await api.items.getAll({ parentIds: containers.data.items.map(container => container.id) });
      return { containers: containers.data.items, items: items.error ? [] : items.data.items };
    },
    { watch: [typeId] }
  );

  onServerEvent(ServerEvent.EntityMutation, () => refresh());

  const contents = computed(() => groupNamesByLocation(data.value?.items ?? []));

  const visible = computed(() => {
    const query = search.value.trim().toLowerCase();
    return (data.value?.containers ?? [])
      .filter(container =>
        [container.name, container.parent?.name ?? "", ...(contents.value.get(container.id) ?? [])].some(text =>
          text.toLowerCase().includes(query)
        )
      )
      .sort((a, b) => collator.compare(a.name, b.name));
  });
</script>

<template>
  <BaseContainer>
    <div class="mb-3 flex flex-wrap items-center justify-between gap-2">
      <BaseSectionHeader as="h1" class="pb-0">
        <span class="flex items-center gap-2">
          {{ type?.name }}
          <Badge>{{ data?.containers.length ?? 0 }}</Badge>
        </span>
      </BaseSectionHeader>
      <Button
        v-if="type"
        @click="openDialog(DialogID.CreateEntity, { params: { baseType: 'location', entityTypeId: type.id } })"
      >
        <MdiPlus /> {{ $t("locations.create_container", { type: type.name }) }}
      </Button>
    </div>

    <Input
      v-model="search"
      type="search"
      class="mb-3"
      :placeholder="$t('locations.filter_containers')"
      :aria-label="$t('locations.filter_containers')"
    />

    <p v-if="data && visible.length === 0" class="py-6 text-center text-sm" role="status">
      {{ $t("locations.no_containers") }}
    </p>
    <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
      <LocationContainerCard
        v-for="container in visible"
        :key="container.id"
        :container="container"
        :contents="contents.get(container.id) ?? []"
        show-parent
      />
    </div>
  </BaseContainer>
</template>
