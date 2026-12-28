<template>
  <Card class="flex items-center pr-2 transition-colors hover:bg-accent hover:text-accent-foreground">
    <NuxtLink :to="`/location/${container.id}`" class="flex min-w-0 grow items-start gap-3 p-4">
      <div
        class="flex size-9 shrink-0 items-center justify-center rounded-full"
        :style="
          container.entityType?.color
            ? {
                backgroundColor: container.entityType.color,
                color: getContrastTextColor(container.entityType.color),
              }
            : { backgroundColor: 'hsl(var(--secondary))', color: 'hsl(var(--secondary-foreground))' }
        "
      >
        <component :is="getIconComponent(container.entityType?.icon, fallbackIcon)" class="size-5" />
      </div>
      <div class="min-w-0 grow">
        <h3 class="font-medium">{{ container.name }}</h3>
        <p v-if="showParent && container.parent" class="flex items-center gap-1 text-sm">
          <MdiMapMarker class="size-4 shrink-0" aria-hidden="true" /> {{ container.parent.name }}
        </p>
        <p class="line-clamp-2 text-sm opacity-70">
          {{ contents.length > 0 ? contents.join(", ") : $t("locations.empty_container") }}
        </p>
      </div>
    </NuxtLink>
    <LocationActionsMenu :location="container" />
  </Card>
</template>

<script lang="ts" setup>
  import type { EntitySummary } from "~~/lib/api/types/data-contracts";
  import MdiMapMarker from "~icons/mdi/map-marker";
  import MdiPackageVariant from "~icons/mdi/package-variant";
  import { Card } from "@/components/ui/card";
  import LocationActionsMenu from "~/components/Location/ActionsMenu.vue";
  import { getIconComponent } from "~/lib/icons";
  import { getContrastTextColor } from "~/lib/utils";
  import { useEntityTypeStore } from "~~/stores/entityTypes";

  const props = defineProps<{
    container: EntitySummary;
    /** Names of what is directly inside. */
    contents: string[];
    /** Also show where the container is. */
    showParent?: boolean;
  }>();

  // Plain locations look the same here as in the menu and the tree.
  const entityTypeStore = useEntityTypeStore();
  const fallbackIcon = computed(() =>
    props.container.entityType?.id === entityTypeStore.defaultLocationType?.id ? MdiMapMarker : MdiPackageVariant
  );
</script>
