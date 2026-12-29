<template>
  <Card v-if="chart" class="p-4 sm:px-5">
    <h2 class="text-lg font-bold tracking-tight">
      {{ $t("items.stock.title") }}
      <span class="text-sm font-normal text-muted-foreground">{{ $t("history.stock_period") }}</span>
    </h2>
    <div ref="box" class="mt-2">
      <!-- In real pixels, so that the text stays readable on a phone. -->
      <svg
        v-if="width > 0"
        :width="width"
        :height="HEIGHT"
        role="img"
        :aria-label="$t('history.stock_chart', { name: item.name, now: summary })"
        class="block text-xs"
      >
        <g class="stroke-border">
          <line :x1="LEFT" :x2="right" :y1="y(0)" :y2="y(0)" />
          <line :x1="LEFT" :x2="right" :y1="y(chart.top)" :y2="y(chart.top)" />
        </g>
        <g class="fill-muted-foreground" text-anchor="end">
          <text :x="LEFT - 10" :y="y(0) + 4">0</text>
          <text :x="LEFT - 10" :y="y(chart.top) + 4">{{ format(chart.top) }}</text>
        </g>
        <g class="fill-muted-foreground">
          <text :x="LEFT" :y="HEIGHT - 6">{{ dateText(chart.since) }}</text>
          <text :x="(LEFT + right) / 2" :y="HEIGHT - 6" text-anchor="middle">
            {{ dateText((chart.since + chart.now) / 2) }}
          </text>
          <text :x="right" :y="HEIGHT - 6" text-anchor="end">{{ $t("history.today") }}</text>
        </g>

        <line
          v-if="chart.limit > 0"
          :x1="LEFT"
          :x2="right"
          :y1="y(chart.limit)"
          :y2="y(chart.limit)"
          class="stroke-destructive"
          stroke-dasharray="5 5"
        />

        <path :d="path" fill="none" class="stroke-primary" stroke-width="2.5" stroke-linejoin="round" />
        <text
          v-if="chart.limit > 0"
          :x="LEFT + 6"
          :y="y(chart.limit) - 6"
          class="fill-destructive stroke-card stroke-[4px] [paint-order:stroke]"
        >
          {{
            item.stockMode === "level"
              ? $t("history.restock_soon")
              : $t("history.restock_at", { count: format(item.stockMin) })
          }}
        </text>
        <g v-for="purchase in purchases" :key="purchase.at">
          <circle :cx="x(purchase.at)" :cy="y(purchase.amount)" r="5" class="fill-primary">
            <title>{{ purchase.text }}, {{ dateText(purchase.at) }}</title>
          </circle>
          <text
            v-if="purchase.labelled"
            :x="purchase.labelX"
            :y="y(purchase.amount) - 10"
            :text-anchor="purchase.anchor"
            class="fill-foreground stroke-card stroke-[4px] [paint-order:stroke]"
          >
            {{ purchase.text }}
          </text>
        </g>
        <circle
          :cx="right"
          :cy="y(chart.steps.at(-1)!.amount)"
          r="5"
          :class="item.needsRestock ? 'fill-destructive' : 'fill-primary'"
        />
      </svg>
    </div>
  </Card>
</template>

<script setup lang="ts">
  import { useElementSize } from "@vueuse/core";
  import { useI18n } from "vue-i18n";
  import type { EntityEvent, EntityOut } from "~~/lib/api/types/data-contracts";
  import { stockSteps } from "~~/lib/history";
  import { Card } from "@/components/ui/card";

  const props = defineProps<{ item: EntityOut }>();

  const PERIOD = 28 * 24 * 60 * 60 * 1000;
  const HEIGHT = 190;
  const LEFT = 36;
  const TOP = 30;
  const BOTTOM = 30;
  // Roughly, so that labels don't run into each other.
  const labelWidth = (text: string) => 12 + text.length * 6.2;

  const { t } = useI18n();
  const api = useUserApi();
  const { summary } = useStock(
    () => props.item,
    () => {}
  );

  const box = ref<HTMLElement>();
  const { width } = useElementSize(box);
  const right = computed(() => width.value - 8);

  const events = shallowRef<EntityEvent[]>([]);
  async function refresh() {
    try {
      const { data, error } = await api.history.getAll({
        entityId: props.item.id,
        kind: ["stock"],
        includeUndo: true,
        pageSize: 500,
      });
      if (!error) events.value = data.items;
    } catch (error) {
      // The list below says so already.
      console.error("Stock history fetch error:", error);
    }
  }
  // The item is loaded again after every change.
  watch(
    () => props.item,
    () => void refresh(),
    { immediate: true }
  );

  const chart = computed(() => {
    const { item } = props;
    const now = Date.now();
    const since = Math.max(now - PERIOD, new Date(item.createdAt).getTime());
    const { steps, purchases } = stockSteps(item, events.value, since, now);
    if (steps.length < 3) return null;
    // The last unit counts as nearly empty at 25 percent.
    const limit = item.stockMode === "level" ? item.stockMin + 0.25 : item.stockMin;
    const top = Math.ceil(Math.max(1, item.stockTarget, limit, ...steps.map(step => step.amount)));
    return { now, since, steps, purchases, limit, top };
  });

  function x(at: number) {
    const { since, now } = chart.value!;
    return LEFT + ((at - since) / Math.max(1, now - since)) * (right.value - LEFT);
  }
  function y(amount: number) {
    return HEIGHT - BOTTOM - (amount / chart.value!.top) * (HEIGHT - BOTTOM - TOP);
  }

  const path = computed(() =>
    chart
      .value!.steps.map((step, i) =>
        i === 0 ? `M${x(step.at)},${y(step.amount)}` : `H${x(step.at)}V${y(step.amount)}`
      )
      .join("")
  );

  const purchases = computed(() => {
    let free = Infinity;
    // From the newest one, as that is the most interesting one to name.
    return chart
      .value!.purchases.map(purchase => ({ ...purchase, text: t("history.bought_by", { name: purchase.by }) }))
      .reverse()
      .map(purchase => {
        const at = x(purchase.at);
        const size = labelWidth(purchase.text);
        const toLeft = at + size > right.value;
        const start = toLeft ? at - size : at;
        const labelled = start >= LEFT && start + size <= free;
        if (labelled) free = start;
        return { ...purchase, labelled, labelX: toLeft ? at + 5 : at - 5, anchor: toLeft ? "end" : "start" };
      });
  });

  const format = (value: number) => value.toLocaleString(getLocaleCode());
  const dateText = (at: number) => new Date(at).toLocaleDateString(getLocaleCode(), { day: "numeric", month: "short" });
</script>
