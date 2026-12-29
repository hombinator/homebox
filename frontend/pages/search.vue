<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import { toast } from "@/components/ui/sonner";
  import { Input } from "~/components/ui/input";
  import type { EntitySummary, EntityTypeSummary, TagSummary } from "~~/lib/api/types/data-contracts";
  import { useTagStore } from "~/stores/tags";
  import { useLocationStore } from "~~/stores/locations";
  import MdiLoading from "~icons/mdi/loading";
  import MdiClose from "~icons/mdi/close";
  import MdiFilter from "~icons/mdi/filter-variant";
  import MdiSort from "~icons/mdi/sort";
  import MdiMagnify from "~icons/mdi/magnify";
  import MdiDelete from "~icons/mdi/delete";
  import { Button } from "@/components/ui/button";
  import { Card } from "@/components/ui/card";
  import {
    DropdownMenu,
    DropdownMenuCheckboxItem,
    DropdownMenuContent,
    DropdownMenuRadioGroup,
    DropdownMenuRadioItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
  } from "@/components/ui/dropdown-menu";
  import { Checkbox } from "@/components/ui/checkbox";
  import { Label } from "@/components/ui/label";
  import { Switch } from "@/components/ui/switch";
  import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
  import BaseContainer from "@/components/Base/Container.vue";
  import SearchFilter from "~/components/Search/Filter.vue";
  import { Badge } from "@/components/ui/badge";
  import BaseSectionHeader from "@/components/Base/SectionHeader.vue";
  import LocationContainerCard from "~/components/Location/ContainerCard.vue";
  import { ServerEvent, onServerEvent } from "@/composables/use-server-events";
  import ItemPreview from "~/components/Item/Preview.vue";
  import ItemViewSelectable from "~/components/Item/View/Selectable.vue";
  import type { ItemGroup, ItemGroups } from "~/components/Item/View/table/groups";
  import type { LocationQueryRaw } from "vue-router";

  const { t } = useI18n();

  definePageMeta({
    middleware: ["auth"],
  });

  useHead({
    title: "HomeBox | " + t("global.items"),
  });

  const searchLocked = ref(false);
  const queryParamsInitialized = ref(false);
  const searched = ref(false);

  const api = useUserApi();
  const loading = useMinLoader(500);
  const items = ref<EntitySummary[]>([]);
  const total = ref(0);

  // Boxes and other locations are listed apart from the items.
  const LOCATIONS_SHOWN = 12;
  const foundLocations = ref<EntitySummary[]>([]);
  const totalLocations = ref(0);
  const showAllLocations = ref(false);
  const locationContents = ref(new Map<string, string[]>());
  const loadContentNames = useContentNames();

  // Using useRouteQuery directly has two downsides
  // 1. It persists the default value in the query string
  // 2. The ref returned by useRouteQuery updates asynchronously after calling the setter.
  //    This can cause unintuitive behaviors.
  // -> We copy query parameters into separate refs on page load and update the query explicitly via `router.push`.
  type QueryParamValue = string | string[] | number | boolean;
  type QueryRef = Ref<boolean | string | string[] | number, boolean | string | string[] | number>;
  const queryParamDefaultValues: Record<string, QueryParamValue> = {};
  function useOptionalRouteQuery(key: string, defaultValue: string): Ref<string>;
  function useOptionalRouteQuery(key: string, defaultValue: string[]): Ref<string[]>;
  function useOptionalRouteQuery(key: string, defaultValue: number): Ref<number>;
  function useOptionalRouteQuery(key: string, defaultValue: boolean): Ref<boolean>;
  function useOptionalRouteQuery(key: string, defaultValue: QueryParamValue): QueryRef {
    queryParamDefaultValues[key] = defaultValue;
    if (typeof defaultValue === "string") {
      const val = useRouteQuery(key, defaultValue);
      return ref(val.value);
    }
    if (Array.isArray(defaultValue)) {
      const val = useRouteQuery(key, defaultValue);
      return ref(val.value);
    }
    if (typeof defaultValue === "number") {
      const val = useRouteQuery(key, defaultValue);
      return ref(val.value);
    }
    if (typeof defaultValue === "boolean") {
      const val = useRouteQuery(key, defaultValue);
      return ref(val.value);
    }

    throw Error(`Invalid query value type ${typeof defaultValue}`);
  }

  const page1 = useOptionalRouteQuery("page", 1);

  const page = computed({
    get: () => page1.value,
    set: value => {
      page1.value = value;
    },
  });

  const query = useOptionalRouteQuery("q", "");
  const includeArchived = useOptionalRouteQuery("archived", false);
  const fieldSelector = useOptionalRouteQuery("fieldSelector", false);
  const negateTags = useOptionalRouteQuery("negateTags", false);
  const matchAllTags = useOptionalRouteQuery("matchAllTags", false);
  const onlyWithoutPhoto = useOptionalRouteQuery("onlyWithoutPhoto", false);
  const onlyWithPhoto = useOptionalRouteQuery("onlyWithPhoto", false);
  const needsRestock = useOptionalRouteQuery("restock", false);
  const orderBy = useOptionalRouteQuery("orderBy", "name");
  const orderDirection = useOptionalRouteQuery("orderDirection", "asc");
  const qLoc = useOptionalRouteQuery("loc", []);
  const qTag = useOptionalRouteQuery("tag", []);
  const qEntityType = useOptionalRouteQuery("entityTypeIds", []);

  const preferences = useViewPreferences();
  const { roomOf } = usePlaces();
  const { active: previewed, close: closePreview, onKeydown } = provideItemPreview();

  const SORT_FIELDS = [
    { id: "name", label: "items.name" },
    { id: "createdAt", label: "items.created_at" },
    { id: "updatedAt", label: "items.updated_at" },
    { id: "assetId", label: "items.asset_id" },
    { id: "purchasePrice", label: "items.purchase_price" },
    { id: "location", label: "items.location" },
    { id: "quantity", label: "items.quantity" },
    { id: "insured", label: "items.insured" },
    { id: "archived", label: "items.archived" },
  ];
  const sortLabel = computed(() => t(SORT_FIELDS.find(field => field.id === orderBy.value)?.label ?? "items.name"));

  // What is newest shows only in one list, not room by room.
  const canGroup = computed(
    () => preferences.value.itemView !== "table" && !["createdAt", "updatedAt"].includes(orderBy.value)
  );
  const grouped = computed(() => preferences.value.groupByLocation && canGroup.value);
  const groups = ref<ItemGroups>();
  const pageSize = computed(() => preferences.value.itemsPerPage);

  const route = useRoute();
  const router = useRouter();

  onMounted(async () => {
    loading.value = true;
    searchLocked.value = true;
    await Promise.all([
      locationsStore.ensureLocationsFetched(),
      tagStore.ensureAllTagsFetched(),
      entityTypeStore.ensureFetched(),
      locationsStore.tree ?? locationsStore.refreshTree(),
    ]);
    if (qLoc) {
      selectedLocations.value = locations.value.filter(l => qLoc.value.includes(l.id));
    }

    if (qTag) {
      selectedTags.value = tags.value.filter(l => qTag.value.includes(l.id));
    }

    if (qEntityType) {
      selectedEntityTypes.value = entityTypes.value.filter(t => qEntityType.value.includes(t.id));
    }

    queryParamsInitialized.value = true;
    searchLocked.value = false;

    const qFields = route.query.fields as string[];
    if (qFields) {
      fieldTuples.value = qFields.map(f => f.split("=") as [string, string]);

      for (const t of fieldTuples.value) {
        if (t[0] && t[1]) {
          await fetchValues(t[0]);
        }
      }
    }

    // trigger search if no changes
    if (!qTag && !qLoc) {
      search();
    }

    loading.value = false;
    window.scroll({
      top: 0,
      left: 0,
      behavior: "smooth",
    });
  });

  const locationsStore = useLocationStore();

  const locationFlatTree = useFlatLocations();

  const locations = computed(() => locationsStore.allLocations);

  const tagStore = useTagStore();
  const tags = computed(() => tagStore.tags);

  const entityTypeStore = useEntityTypeStore();
  const entityTypes = computed(() => entityTypeStore.allTypes);

  const selectedLocations = ref<EntitySummary[]>([]);
  const selectedTags = ref<TagSummary[]>([]);
  const selectedEntityTypes = ref<EntityTypeSummary[]>([]);

  const locIDs = computed(() => selectedLocations.value.map(l => l.id));
  const tagIDs = computed(() => selectedTags.value.map(l => l.id));
  const entityTypeIDs = computed(() => selectedEntityTypes.value.map(t => t.id));

  const selectedItemTypeIDs = computed(() => selectedEntityTypes.value.filter(t => !t.isLocation).map(t => t.id));
  const locationTypeIDs = computed(() => {
    const types = selectedEntityTypes.value.length > 0 ? selectedEntityTypes.value : entityTypes.value;
    return types.filter(t => t.isLocation).map(t => t.id);
  });

  // Only locations were asked for, so there is no point in looking for items.
  const locationsOnly = computed(() => entityTypeIDs.value.length > 0 && selectedItemTypeIDs.value.length === 0);

  // Without any search or filter this page is the list of all items.
  const searchesLocations = computed(
    () =>
      locationTypeIDs.value.length > 0 &&
      (entityTypeIDs.value.length > 0 ||
        !!query.value ||
        tagIDs.value.length > 0 ||
        locIDs.value.length > 0 ||
        fieldTuples.value.some(([name, value]) => name && value))
  );

  function parseAssetIDString(d: string) {
    d = d.replace(/"/g, "").replace(/-/g, "");

    const aidInt = parseInt(d);
    if (isNaN(aidInt)) {
      return [-1, false];
    }

    return [aidInt, true];
  }

  const byAssetId = computed(() => query.value?.startsWith("#") || false);
  const parsedAssetId = computed(() => {
    if (!byAssetId.value) {
      return "";
    } else {
      const [aid, valid] = parseAssetIDString(query.value.replace("#", ""));
      if (!valid) {
        return t("items.invalid_asset_id");
      } else {
        return aid;
      }
    }
  });

  const fieldTuples = ref<[string, string][]>([]);
  const fieldValuesCache = ref<Record<string, string[]>>({});

  const { data: allFields } = useAsyncData(async () => {
    const { data, error } = await api.items.fields.getAll();

    if (error) {
      return [];
    }

    return data;
  });

  watch(includeArchived, (newV, oldV) => {
    if (newV !== oldV) {
      search();
    }
  });

  watch(fieldSelector, (newV, oldV) => {
    if (newV === false && oldV === true) {
      fieldTuples.value = [];
    }
  });

  watch(negateTags, (newV, oldV) => {
    if (newV !== oldV) {
      search();
    }
  });

  watch(matchAllTags, (newV, oldV) => {
    if (newV !== oldV) {
      search();
    }
  });

  watch(onlyWithoutPhoto, (newV, oldV) => {
    if (newV && onlyWithPhoto.value) {
      // this triggers the watch on onlyWithPhoto
      onlyWithPhoto.value = false;
    } else if (newV !== oldV) {
      search();
    }
  });

  watch(onlyWithPhoto, (newV, oldV) => {
    if (newV && onlyWithoutPhoto.value) {
      // this triggers the watch on onlyWithoutPhoto
      onlyWithoutPhoto.value = false;
    } else if (newV !== oldV) {
      search();
    }
  });

  watch(orderBy, (newV, oldV) => {
    if (newV !== oldV) {
      page.value = 1;
      search();
    }
  });

  watch(orderDirection, (newV, oldV) => {
    if (newV !== oldV) {
      search();
    }
  });

  watch(
    () => useRoute().query.q,
    (newV, oldV) => {
      if (newV !== oldV) {
        query.value = (newV as string) || "";
      }
    }
  );

  async function fetchValues(field: string): Promise<string[]> {
    if (fieldValuesCache.value[field]) {
      return fieldValuesCache.value[field];
    }

    const { data, error } = await api.items.fields.getAllValues(field);

    if (error) {
      return [];
    }

    fieldValuesCache.value[field] = data;

    return data;
  }

  /** Sorts items by room, keeping their order within each, and cuts out the current page. */
  function groupItems(all: EntitySummary[]) {
    const byRoom = new Map<string, { group: ItemGroup; items: EntitySummary[] }>();
    for (const item of all) {
      const room = roomOf(item);
      const id = room?.id ?? "";
      const entry = byRoom.get(id) ?? {
        group: { id, name: room?.name ?? t("items.no_location"), count: 0 },
        items: [],
      };
      entry.items.push(item);
      entry.group.count++;
      byRoom.set(id, entry);
    }
    const sorted = [...byRoom.values()].sort(
      (a, b) => Number(!a.group.id) - Number(!b.group.id) || a.group.name.localeCompare(b.group.name)
    );
    const start = (page.value - 1) * pageSize.value;
    return {
      items: sorted.flatMap(entry => entry.items).slice(start, start + pageSize.value),
      groups: new Map(sorted.flatMap(({ group, items }) => items.map(item => [item.id, group] as const))) as ItemGroups,
    };
  }

  // Counts searches, so a slow, older response never replaces a newer one.
  let latestSearch = 0;

  async function search() {
    if (searchLocked.value) {
      return;
    }

    const current = ++latestSearch;

    loading.value = true;

    const fields = [];

    for (const t of fieldTuples.value) {
      if (t[0] && t[1]) {
        fields.push(`${t[0]}=${t[1]}`);
      }
    }

    const push_query: Record<string, string | string[] | number | boolean | undefined> = {
      archived: includeArchived.value,
      fieldSelector: fieldSelector.value,
      negateTags: negateTags.value,
      matchAllTags: matchAllTags.value,
      onlyWithoutPhoto: onlyWithoutPhoto.value,
      onlyWithPhoto: onlyWithPhoto.value,
      restock: needsRestock.value,
      orderBy: orderBy.value,
      orderDirection: orderDirection.value,
      page: page.value,
      q: query.value,
      loc: locIDs.value,
      tag: tagIDs.value,
      entityTypeIds: entityTypeIDs.value,
      fields: fields,
    };

    for (const key in push_query) {
      const val = push_query[key];
      const defaultVal = queryParamDefaultValues[key];
      if (
        (Array.isArray(val) &&
          Array.isArray(defaultVal) &&
          val.length == defaultVal.length &&
          val.every(v => (defaultVal as string[]).includes(v))) ||
        val === queryParamDefaultValues[key]
      ) {
        push_query[key] = undefined;
      }

      // Empirically seen to be unnecessary but according to router.push types,
      // booleans are not supported. This might be more stable.
      if (typeof push_query[key] === "boolean") {
        push_query[key] = String(val);
      }
    }

    await router.push({ query: push_query as LocationQueryRaw });

    const filters = {
      q: query.value || "",
      parentIds: locIDs.value,
      tags: tagIDs.value,
      negateTags: negateTags.value,
      matchAllTags: matchAllTags.value,
      onlyWithoutPhoto: onlyWithoutPhoto.value,
      onlyWithPhoto: onlyWithPhoto.value,
      needsRestock: needsRestock.value,
      includeArchived: includeArchived.value,
      orderBy: orderBy.value,
      orderDirection: orderDirection.value,
      fields,
    };

    const [{ data, error }, locationResult] = await Promise.all([
      locationsOnly.value
        ? { data: { items: [], total: 0 }, error: false }
        : // Without types the server returns everything that is not a location.
          api.items.getAll({
            ...filters,
            entityTypeIds: selectedItemTypeIDs.value,
            // Groups can only be put together from all items.
            ...(grouped.value ? {} : { page: page.value, pageSize: pageSize.value }),
          }),
      searchesLocations.value && !needsRestock.value
        ? api.items.getAll({
            ...filters,
            entityTypeIds: locationTypeIDs.value,
            ...(showAllLocations.value ? {} : { page: 1, pageSize: LOCATIONS_SHOWN }),
          })
        : null,
    ]);
    if (current !== latestSearch) return;

    const locationsFound = locationResult && !locationResult.error ? locationResult.data : { items: [], total: 0 };
    const contents = await loadContentNames(locationsFound.items.map(location => location.id));
    if (current !== latestSearch) return;

    foundLocations.value = locationsFound.items;
    totalLocations.value = locationsFound.total;
    locationContents.value = contents;

    function resetItems() {
      page.value = Math.max(1, page.value - 1);
      loading.value = false;
      searched.value = true;
      total.value = 0;
      items.value = [];
    }

    if (error || locationResult?.error) {
      resetItems();
      toast.error(t("items.toast.failed_search_items"));
      return;
    }

    const found = grouped.value ? groupItems(data.items ?? []) : { items: data.items ?? [], groups: undefined };
    if (found.items.length === 0) {
      resetItems();
      return;
    }

    total.value = grouped.value ? data.items.length : data.total;
    items.value = found.items;
    groups.value = found.groups;

    loading.value = false;
    searched.value = true;
  }

  watch([query, needsRestock, selectedTags, selectedLocations, selectedEntityTypes, grouped], () => {
    if (queryParamsInitialized.value) page.value = 1;
  });
  watchDebounced(
    [page, pageSize, query, needsRestock, grouped, selectedTags, selectedLocations, selectedEntityTypes],
    search,
    {
      debounce: 250,
      maxWait: 1000,
    }
  );

  watch([query, selectedTags, selectedLocations, selectedEntityTypes], () => {
    showAllLocations.value = false;
  });

  function showMoreLocations() {
    showAllLocations.value = true;
    void search();
  }

  // Locations can be moved, copied or deleted right from their cards.
  onServerEvent(ServerEvent.EntityMutation, () => {
    void search();
    void countQuickFilters();
  });

  // Quick filters: one tap for what is asked for most, on top of any other filter.
  type QuickFilter = "restock" | "newest" | "without_photo";
  const QUICK_FILTERS: QuickFilter[] = ["restock", "newest", "without_photo"];
  const isNewestFirst = computed(() => orderBy.value === "createdAt" && orderDirection.value === "desc");
  const quickFilter = computed<QuickFilter | null>(() => {
    if (needsRestock.value) return "restock";
    if (onlyWithoutPhoto.value) return "without_photo";
    return isNewestFirst.value ? "newest" : null;
  });

  function setQuickFilter(filter: QuickFilter | null) {
    const next = quickFilter.value === filter ? null : filter;
    needsRestock.value = next === "restock";
    onlyWithoutPhoto.value = next === "without_photo";
    if (next === "newest") {
      orderBy.value = "createdAt";
      orderDirection.value = "desc";
    } else if (isNewestFirst.value) {
      orderBy.value = "name";
      orderDirection.value = "asc";
    }
    page.value = 1;
  }

  const quickCounts = ref<Partial<Record<QuickFilter, number>>>({});
  async function countQuickFilters() {
    const count = (filter: { needsRestock?: boolean; onlyWithoutPhoto?: boolean }) =>
      api.items
        .getAll({ ...filter, page: 1, pageSize: 1 })
        .then(({ data, error }) => (error ? undefined : data.total))
        .catch(() => undefined);
    const [restock, withoutPhoto] = await Promise.all([
      count({ needsRestock: true }),
      count({ onlyWithoutPhoto: true }),
    ]);
    quickCounts.value = { restock, without_photo: withoutPhoto };
  }
  onMounted(countQuickFilters);

  const filtersOpen = ref(false);

  const filterCount = computed(
    () =>
      [includeArchived, onlyWithPhoto].filter(filter => filter.value).length +
      selectedLocations.value.length +
      selectedTags.value.length +
      selectedEntityTypes.value.length +
      fieldTuples.value.filter(([name, value]) => name && value).length
  );
  const isFiltered = computed(() => filterCount.value > 0 || !!query.value || quickFilter.value !== null);

  function clearFilters() {
    query.value = "";
    for (const filter of [
      includeArchived,
      fieldSelector,
      negateTags,
      matchAllTags,
      onlyWithoutPhoto,
      onlyWithPhoto,
      needsRestock,
    ]) {
      filter.value = false;
    }
    if (isNewestFirst.value) {
      orderBy.value = "name";
      orderDirection.value = "asc";
    }
    fieldTuples.value = [];
    selectedLocations.value = [];
    selectedTags.value = [];
    selectedEntityTypes.value = [];
    page.value = 1;
    void search();
  }

  function toggleType(type: EntityTypeSummary, checked: boolean) {
    const others = selectedEntityTypes.value.filter(selected => selected.id !== type.id);
    selectedEntityTypes.value = checked ? [...others, type] : others;
  }

  const pagination = proxyRefs({
    page,
    pageSize,
    totalSize: total,
    setPage: (newPage: number) => {
      page.value = newPage;
    },
  });

  // saved search

  const savedSearchName = ref("");

  function saveCurrentSearch() {
    const name = savedSearchName.value.trim();
    if (!name) {
      toast.error(t("items.toast.saved_search_name_required")); // TODO: add this translation
      return;
    }

    preferences.value.savedSearches.push({
      name,
      query: JSON.stringify(route.query),
      id: crypto.randomUUID(),
    });

    savedSearchName.value = "";
    toast.success(t("items.toast.saved_search_saved")); // TODO: add this translation
  }

  function deleteSavedSearch(id: string) {
    const index = preferences.value.savedSearches.findIndex(s => s.id === id);
    if (index !== -1) {
      preferences.value.savedSearches.splice(index, 1);
      toast.success(t("items.toast.saved_search_deleted")); // TODO: add this translation
    }
  }

  /** The address of this page tells what is searched for, in any order. */
  const searchKey = (searched: Record<string, unknown>) =>
    JSON.stringify(
      Object.entries(searched)
        .filter(([key, value]) => key !== "page" && value !== undefined)
        .sort(([a], [b]) => a.localeCompare(b))
    );
  const activeSavedSearch = computed(() => {
    const current = searchKey(route.query);
    return preferences.value.savedSearches.find(saved => {
      try {
        return searchKey(JSON.parse(saved.query)) === current;
      } catch {
        return false;
      }
    })?.id;
  });

  async function applySavedSearch(id: string) {
    const savedSearch = preferences.value.savedSearches.find(s => s.id === id);

    const queryObj = JSON.parse(savedSearch!.query);

    await router.push({ query: queryObj });
    window.location.reload();
  }

  const CHIP = "h-8 max-w-full bg-accent text-accent-foreground";
</script>

<template>
  <BaseContainer>
    <div class="grid items-start gap-4" :class="{ 'grid-cols-[minmax(0,1fr)_21rem]': previewed }" @keydown="onKeydown">
      <ItemViewSelectable
        as="h1"
        class="min-w-0"
        :title="$t('global.items')"
        :items="items"
        :location-flat-tree="locationFlatTree"
        :pagination="pagination"
        :groups="groups"
        :hide-items="!searched || (items.length === 0 && foundLocations.length > 0)"
        disable-sort
        @refresh="async () => search()"
      >
        <template #controls>
          <DropdownMenu>
            <DropdownMenuTrigger as-child>
              <Button size="sm" variant="outline" class="h-9 max-sm:w-9 max-sm:px-0">
                <MdiSort aria-hidden="true" />
                <span class="sr-only">{{ $t("items.sorting") }}:</span>
                <span class="max-sm:sr-only">{{ sortLabel }}</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuCheckboxItem v-model="preferences.groupByLocation" :disabled="!canGroup">
                {{ $t("items.group_by_location") }}
              </DropdownMenuCheckboxItem>
              <DropdownMenuSeparator />
              <DropdownMenuRadioGroup v-model="orderBy">
                <DropdownMenuRadioItem v-for="field in SORT_FIELDS" :key="field.id" :value="field.id">
                  {{ $t(field.label) }}
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
              <DropdownMenuSeparator />
              <DropdownMenuRadioGroup v-model="orderDirection">
                <DropdownMenuRadioItem value="asc">{{ $t("items.asc") }}</DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="desc">{{ $t("items.desc") }}</DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
        </template>

        <template #filters>
          <!-- On a phone the row scrolls sideways, up to the edges of the screen. -->
          <div
            class="-mx-4 mb-3 flex items-center gap-2 overflow-x-auto px-4 py-0.5 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0"
            role="group"
            :aria-label="$t('items.filters')"
          >
            <Button
              size="sm"
              class="h-9 shrink-0"
              :variant="isFiltered ? 'outline' : 'secondary'"
              :aria-pressed="!isFiltered"
              @click="clearFilters"
            >
              {{ $t("items.all") }}
            </Button>
            <Button
              v-for="filter in QUICK_FILTERS"
              :key="filter"
              size="sm"
              class="h-9 shrink-0"
              :variant="quickFilter === filter ? 'secondary' : 'outline'"
              :aria-pressed="quickFilter === filter"
              @click="setQuickFilter(filter)"
            >
              {{ $t(`items.quick.${filter}`) }}
              <span v-if="quickCounts[filter]" class="font-normal opacity-70">{{ quickCounts[filter] }}</span>
            </Button>
            <Button
              v-for="saved in preferences.savedSearches"
              :key="saved.id"
              size="sm"
              class="h-9 max-w-48 shrink-0"
              :variant="activeSavedSearch === saved.id ? 'secondary' : 'outline'"
              :aria-pressed="activeSavedSearch === saved.id"
              @click="applySavedSearch(saved.id)"
            >
              <span class="truncate">{{ saved.name }}</span>
            </Button>
            <Button
              size="sm"
              class="h-9 shrink-0"
              :variant="filterCount > 0 ? 'secondary' : 'outline'"
              :aria-expanded="filtersOpen"
              aria-controls="item-filters"
              @click="filtersOpen = !filtersOpen"
            >
              <MdiFilter aria-hidden="true" />
              {{ $t("items.filter") }} {{ filterCount > 0 ? `(${filterCount})` : "" }}
            </Button>
            <MdiLoading v-if="loading" class="size-5 shrink-0 animate-spin text-muted-foreground" aria-hidden="true" />
          </div>

          <div
            v-if="query || selectedLocations.length > 0 || selectedTags.length > 0"
            class="mb-3 flex flex-wrap items-center gap-2"
          >
            <Button v-if="query" size="sm" variant="ghost" :class="CHIP" @click="query = ''">
              <MdiMagnify class="shrink-0" aria-hidden="true" />
              <span class="truncate">{{ query }}</span>
              <MdiClose class="shrink-0" aria-hidden="true" />
              <span class="sr-only">{{ $t("global.remove") }}</span>
            </Button>
            <Button
              v-for="place in selectedLocations"
              :key="place.id"
              size="sm"
              variant="ghost"
              :class="CHIP"
              @click="selectedLocations = selectedLocations.filter(other => other.id !== place.id)"
            >
              <span class="truncate">{{ place.name }}</span>
              <MdiClose class="shrink-0" aria-hidden="true" />
              <span class="sr-only">{{ $t("global.remove") }}</span>
            </Button>
            <Button
              v-for="tag in selectedTags"
              :key="tag.id"
              size="sm"
              variant="ghost"
              :class="CHIP"
              @click="selectedTags = selectedTags.filter(other => other.id !== tag.id)"
            >
              <span class="truncate">{{ tag.name }}</span>
              <MdiClose class="shrink-0" aria-hidden="true" />
              <span class="sr-only">{{ $t("global.remove") }}</span>
            </Button>
          </div>

          <Card v-if="filtersOpen" id="item-filters" class="mb-3 flex flex-col gap-4 p-4 text-sm sm:px-5">
            <div class="flex flex-wrap items-center gap-2">
              <SearchFilter v-model="selectedLocations" :label="$t('global.locations')" :options="locationFlatTree" />
              <SearchFilter v-model="selectedTags" :label="$t('global.tags')" :options="tags" />
              <template v-if="selectedTags.length > 0">
                <Label class="flex min-h-9 cursor-pointer items-center gap-2">
                  <Switch v-model="matchAllTags" />
                  {{ $t("items.match_all_tags") }}
                </Label>
                <Label class="flex min-h-9 cursor-pointer items-center gap-2">
                  <Switch v-model="negateTags" />
                  {{ $t("items.negate_tags") }}
                </Label>
              </template>
            </div>
            <fieldset v-if="entityTypes.length > 1" class="flex flex-wrap items-center gap-x-5 gap-y-1">
              <legend class="sr-only">{{ $t("global.entity_types") }}</legend>
              <Label v-for="type in entityTypes" :key="type.id" class="flex min-h-9 cursor-pointer items-center gap-2">
                <Checkbox
                  :model-value="selectedEntityTypes.some(selected => selected.id === type.id)"
                  @update:model-value="toggleType(type, $event === true)"
                />
                {{ type.name }}
              </Label>
            </fieldset>
            <div class="flex flex-wrap items-center gap-x-5 gap-y-1">
              <Label class="flex min-h-9 cursor-pointer items-center gap-2">
                <Switch v-model="onlyWithPhoto" />
                {{ $t("items.only_with_photo") }}
              </Label>
              <Label class="flex min-h-9 cursor-pointer items-center gap-2">
                <Switch v-model="includeArchived" />
                {{ $t("items.include_archive") }}
              </Label>
              <Label class="flex min-h-9 cursor-pointer items-center gap-2">
                <Switch v-model="fieldSelector" />
                {{ $t("items.field_selector") }}
              </Label>
            </div>
            <div class="flex flex-wrap items-center gap-2 border-t pt-4">
              <Input
                v-model="savedSearchName"
                class="h-9 max-w-60"
                :aria-label="$t('items.saved_search_name')"
                :placeholder="$t('items.saved_search_name')"
                @keydown.enter="saveCurrentSearch"
              />
              <Button size="sm" variant="outline" class="h-9" @click="saveCurrentSearch">{{
                $t("global.save")
              }}</Button>
              <Button
                v-for="saved in preferences.savedSearches"
                :key="saved.id"
                size="sm"
                variant="ghost"
                class="h-9 max-w-60"
                :aria-label="$t('global.delete_named', { name: saved.name })"
                @click="deleteSavedSearch(saved.id)"
              >
                <span class="truncate">{{ saved.name }}</span>
                <MdiDelete class="shrink-0" aria-hidden="true" />
              </Button>
            </div>
            <details>
              <summary class="cursor-pointer font-medium">{{ $t("items.tips") }}</summary>
              <ul class="mt-1 list-disc space-y-1 pl-5">
                <li v-for="tip in 4" :key="tip">{{ $t(`items.tip_${tip}`) }}</li>
              </ul>
            </details>
          </Card>
        </template>

        <template #notice>
          <p v-if="byAssetId" class="pb-3 text-sm">{{ $t("items.query_id", { id: parsedAssetId }) }}</p>
          <div v-if="fieldSelector" class="flex flex-col gap-2 pb-2">
            <p>{{ $t("items.custom_fields") }}</p>
            <div v-for="(f, idx) in fieldTuples" :key="idx" class="flex flex-wrap gap-2">
              <div class="flex w-full flex-col gap-1 md:w-auto md:grow">
                <Label> {{ $t("items.field") }} </Label>
                <Select v-model="fieldTuples[idx]![0]" @update:model-value="fetchValues(f[0])">
                  <SelectTrigger :aria-label="$t('items.field')">
                    <SelectValue :placeholder="$t('items.select_field')" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem v-for="field in allFields" :key="field" :value="field"> {{ field }} </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div class="flex w-full flex-col gap-1 md:w-auto md:grow">
                <Label> {{ $t("items.field_value") }} </Label>
                <Select v-model="fieldTuples[idx]![1]">
                  <SelectTrigger :aria-label="$t('items.field_value')">
                    <SelectValue :placeholder="$t('items.select_value')" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem v-for="value in fieldValuesCache[f[0]]" :key="value" :value="value">
                      {{ value }}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <Button
                variant="destructive"
                type="button"
                size="icon"
                class="my-auto"
                :aria-label="$t('items.remove_field_filter', { name: f[0] || idx + 1 })"
                @click="fieldTuples.splice(idx, 1)"
              >
                <MdiDelete />
              </Button>
            </div>
            <Button type="button" size="sm" class="mt-2" @click="() => fieldTuples.push(['', ''])">
              {{ $t("items.add") }}
            </Button>
          </div>

          <section v-if="foundLocations.length > 0" class="mb-6 mt-2">
            <BaseSectionHeader>
              <span class="flex items-center gap-2">
                {{ $t("items.locations_found") }}
                <Badge>{{ totalLocations }}</Badge>
              </span>
            </BaseSectionHeader>
            <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
              <LocationContainerCard
                v-for="location in foundLocations"
                :key="location.id"
                :container="location"
                :contents="locationContents.get(location.id) ?? []"
                show-parent
              />
            </div>
            <Button
              v-if="totalLocations > foundLocations.length"
              class="mt-2"
              variant="outline"
              @click="showMoreLocations"
            >
              {{ $t("items.show_all_locations", { count: totalLocations }) }}
            </Button>
          </section>
        </template>
      </ItemViewSelectable>
      <aside
        v-if="previewed"
        class="sticky top-[calc(var(--header-height)+1rem)] max-h-[calc(100dvh-var(--header-height)-2rem)] overflow-y-auto"
      >
        <ItemPreview :item="previewed" @close="closePreview" />
      </aside>
    </div>
  </BaseContainer>
</template>
