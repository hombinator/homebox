<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import { useShowItems, useTreeState } from "~~/components/Location/Tree/tree-state";
  import MdiCollapseAllOutline from "~icons/mdi/collapse-all-outline";
  import MdiExpandAllOutline from "~icons/mdi/expand-all-outline";
  import MdiPlus from "~icons/mdi/plus";
  import MdiPackageVariant from "~icons/mdi/package-variant";

  import { Button, ButtonGroup } from "@/components/ui/button";
  import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
  import { useDialog } from "@/components/ui/dialog-provider";
  import { DialogID } from "@/components/ui/dialog-provider/utils";
  import type { TreeItem } from "~/lib/api/types/data-contracts";
  import type { Room } from "~~/composables/use-house";
  import BaseContainer from "@/components/Base/Container.vue";
  import BaseSectionHeader from "@/components/Base/SectionHeader.vue";
  import LocationTreeRoot from "~/components/Location/Tree/Root.vue";
  import BaseCard from "@/components/Base/Card.vue";
  import { Card } from "@/components/ui/card";
  import { Label } from "@/components/ui/label";
  import LocationFloorSelect from "~/components/Location/FloorSelect.vue";
  import LocationHouse from "~/components/Location/House.vue";
  import LocationRoom from "~/components/Location/Room.vue";
  import LocationRoomPanel from "~/components/Location/RoomPanel.vue";
  import MdiHomeOutline from "~icons/mdi/home-outline";
  import MdiFormatListBulleted from "~icons/mdi/format-list-bulleted";

  const { t } = useI18n();
  const { openDialog } = useDialog();

  // TODO: eventually move to https://reka-ui.com/docs/components/tree#draggable-sortable-tree

  definePageMeta({
    middleware: ["auth"],
  });

  useHead({
    title: "HomeBox | " + t("menu.locations"),
  });

  const preferences = useViewPreferences();
  const asHouse = computed(() => preferences.value.locationView === "house");

  const { ready, tree, house, rooms, floorOf, setFloor } = useHouse();
  const { byId, isContainer } = usePlaces();

  const boxCount = computed(() => [...byId.value.keys()].filter(isContainer).length);
  const roomCount = computed(() => byId.value.size - boxCount.value);

  // The fullest room is the most interesting one to start with.
  const roomId = ref<string | null>(null);
  const room = computed(
    () =>
      rooms.value.find(({ id }) => id === roomId.value) ??
      rooms.value.reduce<Room | null>((most, next) => (most && most.items >= next.items ? most : next), null)
  );

  const panel = ref<HTMLElement | null>(null);
  function select(selected: Room) {
    roomId.value = selected.id;
    // On a phone the details are below the house.
    if (window.matchMedia("(max-width: 1023px)").matches) {
      void nextTick(() => panel.value?.scrollIntoView({ behavior: "smooth", block: "start" }));
    }
  }

  // Without any floors there is no house yet, so start with those.
  const assigning = ref(false);
  const showAssign = computed(() => assigning.value || house.value.floors.length === 0);
  const assignable = computed(() =>
    [...byId.value.values()].filter(({ id }) => !isContainer(id)).sort((a, b) => a.name.localeCompare(b.name))
  );

  const locationTreeId = "locationTree";
  const showItemsKey = "showItems";

  const treeState = useTreeState(locationTreeId);
  const showItems = useShowItems(locationTreeId);

  const route = useRouter();

  onMounted(() => {
    // set tree state from query params
    const query = route.currentRoute.value.query;

    if (query && query[locationTreeId]) {
      console.debug("setting tree state from query params");
      const data = JSON.parse(query[locationTreeId] as string);

      for (const key in data) {
        treeState.value[key] = data[key];
      }
    }

    if (query && query[showItemsKey] !== undefined) {
      showItems.value = query[showItemsKey] === "true";
    }
  });

  watch(
    treeState,
    () => {
      // Push the current state to the URL
      route.replace({
        query: {
          [locationTreeId]: JSON.stringify(treeState.value),
          [showItemsKey]: showItems.value.toString(),
        },
      });
    },
    { deep: true }
  );

  watch(showItems, () => {
    route.replace({
      query: {
        [locationTreeId]: JSON.stringify(treeState.value),
        [showItemsKey]: showItems.value.toString(),
      },
    });
  });

  function closeAll() {
    for (const key in treeState.value) {
      treeState.value[key] = false;
    }
  }

  function openItemChildren(items: TreeItem[]) {
    for (const item of items) {
      if (item.children.length > 0) {
        treeState.value[item.id.replace(/-/g, "").substring(0, 8)] = true;
        openItemChildren(item.children);
      }
    }
  }

  function openAll() {
    if (!tree.value) return;

    openItemChildren(tree.value);
  }
</script>

<template>
  <BaseContainer>
    <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
      <div>
        <BaseSectionHeader as="h1" class="pb-0"> {{ $t("menu.locations") }} </BaseSectionHeader>
        <p v-if="ready" class="mt-1 text-muted-foreground">
          {{ $t("locations.summary", { floors: house.floors.length, rooms: roomCount, boxes: boxCount }) }}
        </p>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <Button
          v-if="asHouse && house.floors.length > 0"
          variant="outline"
          :aria-pressed="assigning"
          @click="assigning = !assigning"
        >
          {{ assigning ? $t("home.done") : $t("locations.assign_floors") }}
        </Button>
        <TooltipProvider v-if="!asHouse" :delay-duration="0">
          <ButtonGroup>
            <Tooltip>
              <TooltipTrigger as-child>
                <Button
                  size="icon"
                  variant="outline"
                  data-pos="start"
                  :aria-label="$t('locations.expand_tree')"
                  @click="openAll"
                >
                  <MdiExpandAllOutline />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>{{ $t("locations.expand_tree") }}</p>
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger as-child>
                <Button
                  size="icon"
                  variant="outline"
                  data-pos="middle"
                  :aria-label="$t('locations.collapse_tree')"
                  @click="closeAll"
                >
                  <MdiCollapseAllOutline />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>{{ $t("locations.collapse_tree") }}</p>
              </TooltipContent>
            </Tooltip>
            <Tooltip>
              <TooltipTrigger as-child>
                <Button
                  size="icon"
                  :variant="showItems ? 'default' : 'outline'"
                  data-pos="end"
                  :aria-label="$t('locations.show_items')"
                  :aria-pressed="showItems"
                  @click="showItems = !showItems"
                >
                  <MdiPackageVariant />
                </Button>
              </TooltipTrigger>
              <TooltipContent>
                <p>{{ showItems ? $t("locations.hide_items") : $t("locations.show_items") }}</p>
              </TooltipContent>
            </Tooltip>
          </ButtonGroup>
        </TooltipProvider>
        <Button variant="outline" @click="preferences.locationView = asHouse ? 'tree' : 'house'">
          <component :is="asHouse ? MdiFormatListBulleted : MdiHomeOutline" aria-hidden="true" />
          {{ asHouse ? $t("locations.as_list") : $t("locations.as_house") }}
        </Button>
        <Button @click="openDialog(DialogID.CreateEntity, { params: { baseType: 'location' } })">
          <MdiPlus /> {{ $t("locations.new_location") }}
        </Button>
      </div>
    </div>
    <BaseCard v-if="!asHouse">
      <div class="p-2">
        <LocationTreeRoot
          v-if="tree && Array.isArray(tree)"
          :locs="tree"
          :tree-id="locationTreeId"
          :show-items="showItems"
        />
      </div>
    </BaseCard>

    <p v-else-if="ready && rooms.length === 0">{{ $t("locations.no_results") }}</p>
    <div
      v-else-if="ready"
      class="grid items-start gap-5 lg:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]"
      data-testid="house"
    >
      <div class="flex min-w-0 flex-col gap-5">
        <Card v-if="house.floors.length > 0" class="px-4 pt-5 sm:px-5">
          <LocationHouse :floors="house.floors" :selected="room?.id" round-end @select="select" />
        </Card>
        <section v-if="house.elsewhere.length > 0">
          <h2 v-if="house.floors.length > 0" class="mb-2 text-lg font-bold tracking-tight">
            {{ $t("locations.elsewhere") }}
          </h2>
          <ul class="grid grid-cols-2 gap-2 md:grid-cols-3">
            <li v-for="place in house.elsewhere" :key="place.id" class="flex min-w-0 overflow-hidden rounded-lg border">
              <LocationRoom :room="place" :pressed="place.id === room?.id" @click="select(place)" />
            </li>
          </ul>
        </section>
      </div>

      <div
        ref="panel"
        class="flex min-w-0 scroll-mt-20 flex-col gap-5 lg:sticky lg:top-[calc(var(--header-height)+0.5rem)] lg:max-h-[calc(100dvh-var(--header-height)-1rem)] lg:overflow-y-auto"
        :class="{ 'order-first lg:order-none': showAssign }"
      >
        <Card v-if="showAssign" class="p-5">
          <h2 class="text-lg font-bold tracking-tight">{{ $t("locations.assign_floors") }}</h2>
          <p class="mb-3 mt-1 text-sm text-muted-foreground">{{ $t("locations.assign_hint") }}</p>
          <ul class="divide-y">
            <li v-for="place in assignable" :key="place.id" class="grid grid-cols-2 items-center gap-3 py-2">
              <Label :for="`floor-${place.id}`" class="min-w-0 break-words">{{ place.name }}</Label>
              <LocationFloorSelect
                :id="`floor-${place.id}`"
                :model-value="floorOf(place.id)"
                @update:model-value="setFloor(place.id, $event)"
              />
            </li>
          </ul>
        </Card>
        <LocationRoomPanel
          v-if="room && !assigning"
          :room="room"
          :floor="floorOf(room.id)"
          @floor="setFloor(room.id, $event)"
        />
      </div>
    </div>
  </BaseContainer>
</template>
