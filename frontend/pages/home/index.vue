<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import { toast } from "@/components/ui/sonner";
  import type { MaintenanceEntryWithDetails } from "~~/lib/api/types/data-contracts";
  import { MaintenanceFilterStatus } from "~~/lib/api/types/data-contracts";
  import { toDateOnlyString } from "~/lib/datelib/dateOnly";
  import MdiWrench from "~icons/mdi/wrench-outline";
  import { Button } from "@/components/ui/button";
  import BaseContainer from "@/components/Base/Container.vue";
  import DateTime from "~/components/global/DateTime.vue";
  import HomePanel from "~/components/Home/Panel.vue";
  import HomeShoppingRow from "~/components/Home/ShoppingRow.vue";
  import ItemIcon from "~/components/Item/Icon.vue";
  import LocationHouse from "~/components/Location/House.vue";
  import LocationRoom from "~/components/Location/Room.vue";

  const { t } = useI18n();

  definePageMeta({
    middleware: ["auth"],
  });
  useHead({
    title: "HomeBox | " + t("menu.home"),
  });

  const DUE_WITHIN_DAYS = 30;
  const PLACES_SHOWN = 9;

  const api = useUserApi();
  const { whereIs } = usePlaces();
  const { ready, house } = useHouse();

  const { data, refresh } = useAsyncData("home", async () => {
    const [low, recent, statistics, maintenance] = await Promise.all([
      api.items.getAll({ needsRestock: true, orderBy: "name" }),
      api.items.getAll({ page: 1, pageSize: 6, orderBy: "updatedAt", orderDirection: "desc" }),
      api.stats.group(),
      api.maintenance.getAll({ status: MaintenanceFilterStatus.MaintenanceFilterStatusScheduled }),
    ]);
    return {
      low: low.error ? [] : (low.data.items ?? []),
      recent: recent.error ? [] : (recent.data.items ?? []),
      statistics: statistics.error ? null : statistics.data,
      maintenance: maintenance.error ? [] : (maintenance.data ?? []),
    };
  });
  onServerEvent(ServerEvent.EntityMutation, () => void refresh());

  const low = computed(() => data.value?.low ?? []);
  const recent = computed(() => data.value?.recent ?? []);

  const headline = computed(() =>
    low.value.length > 0 ? t("home.running_low", { count: low.value.length }) : t("home.all_good")
  );

  const formatCurrency = await useFormatCurrency();
  const summary = computed(() => {
    const statistics = data.value?.statistics;
    return statistics
      ? t("home.summary", {
          items: statistics.totalItems,
          locations: statistics.totalLocations,
          value: formatCurrency(statistics.totalItemPrice),
        })
      : "";
  });

  // Dates are plain YYYY-MM-DD, so they compare as text.
  const today = toDateOnlyString(new Date());
  const due = computed(() => {
    const limit = new Date();
    limit.setDate(limit.getDate() + DUE_WITHIN_DAYS);
    const last = toDateOnlyString(limit);
    return (data.value?.maintenance ?? [])
      .map(entry => ({ entry, date: String(entry.scheduledDate).slice(0, 10) }))
      .filter(({ date }) => date && date <= last)
      .sort((a, b) => a.date.localeCompare(b.date));
  });

  async function complete(entry: MaintenanceEntryWithDetails) {
    const { error } = await api.maintenance.update(entry.id, {
      name: entry.name,
      completedDate: today,
      scheduledDate: entry.scheduledDate,
      description: entry.description,
      cost: entry.cost,
    });
    if (error) toast.error(t("maintenance.toast.failed_to_update"));
    await refresh();
  }
</script>

<template>
  <BaseContainer>
    <template v-if="data">
      <h1 class="text-3xl font-bold leading-tight tracking-tight">{{ headline }}</h1>
      <p class="mb-5 mt-1 text-muted-foreground">{{ summary }}</p>

      <div class="grid items-start gap-5 lg:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <div class="flex min-w-0 flex-col gap-5">
          <HomePanel :title="$t('home.shopping')" :to="low.length > 0 ? '/search?restock=true' : undefined">
            <p v-if="low.length === 0" class="py-2 text-muted-foreground">{{ $t("home.nothing_to_buy") }}</p>
            <ul v-else class="divide-y">
              <HomeShoppingRow v-for="item in low" :key="item.id" :item="item" @bought="refresh" />
            </ul>
          </HomePanel>

          <HomePanel :title="$t('home.recently_changed')" to="/search?orderBy=updatedAt&orderDirection=desc">
            <p v-if="recent.length === 0" class="py-2 text-muted-foreground">{{ $t("home.nothing_yet") }}</p>
            <ul v-else class="divide-y">
              <li v-for="item in recent" :key="item.id">
                <NuxtLink
                  :to="`/item/${item.id}`"
                  class="-mx-2 flex items-center gap-3 rounded-lg px-2 py-2.5 hover:bg-accent"
                >
                  <ItemIcon :icon="item.entityType?.icon" :color="item.entityType?.color" :low="item.needsRestock" />
                  <span class="min-w-0 grow">
                    <span class="block truncate font-medium">{{ item.name }}</span>
                    <span class="block truncate text-sm text-muted-foreground">{{ whereIs(item) }}</span>
                  </span>
                  <span class="shrink-0 text-sm text-muted-foreground">
                    <DateTime :date="item.updatedAt" format="ago" />
                  </span>
                </NuxtLink>
              </li>
            </ul>
          </HomePanel>
        </div>

        <div class="flex min-w-0 flex-col gap-5">
          <HomePanel v-if="ready && house.floors.length > 0" :title="$t('home.my_home')" to="/locations" class="!pb-0">
            <LocationHouse
              :floors="house.floors"
              mini
              round-end
              class="mt-2"
              @select="room => navigateTo(`/location/${room.id}`)"
            />
          </HomePanel>
          <HomePanel v-else-if="ready && house.elsewhere.length > 0" :title="$t('menu.locations')" to="/locations">
            <ul class="mb-1 mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              <li
                v-for="place in house.elsewhere.slice(0, PLACES_SHOWN)"
                :key="place.id"
                class="flex min-w-0 overflow-hidden rounded-lg border"
              >
                <LocationRoom :room="place" mini @click="navigateTo(`/location/${place.id}`)" />
              </li>
            </ul>
          </HomePanel>

          <HomePanel :title="$t('menu.maintenance')" to="/maintenance">
            <p v-if="due.length === 0" class="py-2 text-muted-foreground">{{ $t("home.nothing_due") }}</p>
            <ul v-else class="divide-y">
              <li v-for="{ entry, date } in due" :key="entry.id" class="flex items-center gap-3 py-2.5">
                <ItemIcon :fallback="MdiWrench" :low="date < today" />
                <NuxtLink :to="`/item/${entry.itemID}/maintenance`" class="group min-w-0 grow">
                  <span class="block truncate font-medium group-hover:underline">{{ entry.name }}</span>
                  <span class="block truncate text-sm text-muted-foreground">
                    {{ entry.itemName }},
                    {{ $t(date < today ? "home.overdue" : "home.due", { date: fmtDate(date, "short", "date") }) }}
                  </span>
                </NuxtLink>
                <Button
                  variant="outline"
                  class="shrink-0"
                  :aria-label="`${$t('home.done')}: ${entry.name}`"
                  @click="complete(entry)"
                >
                  {{ $t("home.done") }}
                </Button>
              </li>
            </ul>
          </HomePanel>
        </div>
      </div>
    </template>
  </BaseContainer>
</template>
