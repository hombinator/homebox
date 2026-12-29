<template>
  <Dialog :dialog-id="DialogID.QuickMenu">
    <DialogContent
      disable-close
      class="top-3 flex max-h-[calc(100dvh-1.5rem)] w-[calc(100vw-1.5rem)] max-w-[860px] translate-y-0 flex-col gap-0 overflow-hidden rounded-xl p-0 data-[state=closed]:slide-out-to-top-2 data-[state=open]:slide-in-from-top-2 md:top-[9vh]"
      @open-auto-focus="focusInput"
    >
      <!-- DialogContent does not pass on key events. -->
      <div class="contents" @keydown="onKeydown">
        <DialogTitle class="sr-only">{{ $t("global.search") }}</DialogTitle>
        <DialogDescription class="sr-only">{{ $t("components.search.dialog.placeholder") }}</DialogDescription>
        <div class="flex shrink-0 items-center gap-3 border-b px-4">
          <MdiMagnify class="size-5 shrink-0 text-muted-foreground" aria-hidden="true" />
          <input
            ref="input"
            v-model="text"
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-autocomplete="list"
            :aria-controls="listId"
            :aria-activedescendant="active ? optionId(active) : undefined"
            :aria-label="$t('global.search')"
            :placeholder="$t('components.search.dialog.placeholder')"
            autocomplete="off"
            autocapitalize="off"
            spellcheck="false"
            enterkeyhint="go"
            class="h-14 min-w-0 grow bg-transparent text-lg outline-none placeholder:text-muted-foreground"
          />
          <MdiLoading v-if="searching" class="size-5 shrink-0 animate-spin text-muted-foreground" aria-hidden="true" />
          <Button variant="ghost" size="sm" class="-mr-2 shrink-0" @click="close">{{ $t("global.close") }}</Button>
        </div>

        <div class="grid h-[60dvh] min-h-0 md:h-[26rem] md:grid-cols-2">
          <div
            :id="listId"
            class="overflow-y-auto overscroll-contain p-2"
            role="listbox"
            :aria-label="$t('global.results')"
          >
            <div v-for="group in groups" :key="group.id" role="group" :aria-labelledby="`${listId}-${group.id}`">
              <div :id="`${listId}-${group.id}`" class="px-2.5 pb-1 pt-2.5 text-sm font-medium text-muted-foreground">
                {{ group.title }}
              </div>
              <div
                v-for="option in group.options"
                :id="optionId(option)"
                :key="option.id"
                role="option"
                :aria-selected="option.id === active?.id"
                class="flex cursor-pointer items-center gap-3 rounded-lg px-2.5 py-1.5 aria-selected:bg-accent aria-selected:text-accent-foreground"
                @click="choose(option)"
                @mouseenter="previewSoon(option)"
                @mouseleave="cancelPreview"
              >
                <ItemIcon
                  :icon="option.typeIcon"
                  :color="option.color"
                  :fallback="option.icon"
                  :low="option.item?.needsRestock"
                />
                <span class="min-w-0 grow">
                  <span class="block truncate font-medium">{{ option.text }}</span>
                  <span v-if="option.where" class="block truncate text-sm text-muted-foreground">{{
                    option.where
                  }}</span>
                </span>
              </div>
            </div>
            <p v-if="notFound" class="px-2.5 py-4 text-muted-foreground">
              {{ $t("components.search.dialog.nothing", { query }) }}
            </p>
          </div>

          <div class="hidden flex-col gap-4 overflow-y-auto border-l p-6 md:flex" aria-live="off">
            <template v-if="active?.item">
              <img v-if="photo" :src="photo" alt="" class="h-32 w-full shrink-0 rounded-lg object-cover" />
              <div>
                <p class="break-words text-2xl font-bold leading-tight tracking-tight">{{ active.text }}</p>
                <p class="mt-1 text-muted-foreground">{{ active.where }}</p>
              </div>
              <ItemStock v-if="active.item.stockMode !== 'none'" :item="active.item" wide @updated="replaceItem" />
              <p v-else class="text-sm">{{ $t("items.stock.pieces", { count: active.item.quantity }) }}</p>
              <p v-if="active.item.description" class="line-clamp-6 whitespace-pre-line text-sm">
                {{ active.item.description }}
              </p>
            </template>
            <template v-else-if="active?.location">
              <div>
                <p class="break-words text-2xl font-bold leading-tight tracking-tight">{{ active.text }}</p>
                <p class="mt-1 text-muted-foreground">{{ active.where }}</p>
              </div>
              <p v-if="active.location.description" class="line-clamp-4 whitespace-pre-line text-sm">
                {{ active.location.description }}
              </p>
              <div v-if="contents">
                <p class="text-sm font-medium text-muted-foreground">{{ $t("components.search.dialog.contents") }}</p>
                <p v-if="contents.length === 0" class="mt-1 text-sm">{{ $t("locations.empty_container") }}</p>
                <ul v-else class="mt-1 text-sm leading-7">
                  <li v-for="(name, i) in contents.slice(0, CONTENTS_SHOWN)" :key="i" class="truncate">{{ name }}</li>
                  <li v-if="contents.length > CONTENTS_SHOWN" class="text-muted-foreground">
                    {{ $t("components.search.dialog.more", { count: contents.length - CONTENTS_SHOWN }) }}
                  </li>
                </ul>
              </div>
            </template>
            <p v-else-if="active" class="text-2xl font-bold tracking-tight">{{ active.text }}</p>
          </div>
        </div>

        <div
          class="hidden shrink-0 gap-5 border-t px-4 py-2.5 text-sm text-muted-foreground md:flex"
          aria-hidden="true"
        >
          <span><Shortcut size="sm" :keys="['↑', '↓']" /> {{ $t("components.search.dialog.key_select") }}</span>
          <span><Shortcut size="sm" :keys="['↵']" /> {{ $t("components.search.dialog.key_open") }}</span>
          <span>
            <Shortcut size="sm" :keys="[isMac ? '⌘' : 'Ctrl', '↵']" /> {{ $t("components.search.dialog.key_list") }}
          </span>
        </div>
      </div>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
  import type { Component } from "vue";
  import { useI18n } from "vue-i18n";
  import type { EntityOut, EntitySummary } from "~~/lib/api/types/data-contracts";
  import MdiFormatListBulleted from "~icons/mdi/format-list-bulleted";
  import MdiLoading from "~icons/mdi/loading";
  import MdiMagnify from "~icons/mdi/magnify";
  import MdiQrcodeScan from "~icons/mdi/qrcode-scan";
  import MdiTag from "~icons/mdi/tag-outline";
  import { Button } from "@/components/ui/button";
  import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
  import { useDialog, useDialogHotkey } from "@/components/ui/dialog-provider";
  import { DialogID } from "@/components/ui/dialog-provider/utils";
  import { Shortcut } from "@/components/ui/shortcut";
  import ItemIcon from "~/components/Item/Icon.vue";
  import ItemStock from "~/components/Item/Stock.vue";
  import { useLocationStore } from "~~/stores/locations";

  type Action = { id: string; text: string; icon: Component; run: () => void };
  type Option = Action & {
    where?: string;
    typeIcon?: string | null;
    color?: string | null;
    item?: EntitySummary;
    location?: EntitySummary;
  };

  const props = defineProps<{ create: Action[]; pages: Action[] }>();

  const CONTENTS_SHOWN = 8;

  const { t } = useI18n();
  const api = useUserApi();
  const { activeDialog, openDialog, closeDialog } = useDialog();
  const locationStore = useLocationStore();
  const { placeIcon, pathText, whereIs } = usePlaces();
  const loadContentNames = useContentNames();

  const listId = useId();
  const optionId = (option: Option) => `${listId}-${option.id}`;
  const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);

  const input = ref<HTMLInputElement | null>(null);
  const text = ref("");
  const query = computed(() => text.value.trim());

  const isOpen = computed(() => activeDialog.value === DialogID.QuickMenu);
  const close = () => closeDialog(DialogID.QuickMenu);

  function focusInput(event: Event) {
    event.preventDefault();
    input.value?.focus();
  }

  // Opening. Other dialogs may hold unsaved input, so they stay.
  useDialogHotkey(DialogID.QuickMenu, { code: "Backquote", ctrl: true });
  useEventListener(document, "keydown", (event: KeyboardEvent) => {
    const typing = (event.target as HTMLElement | null)?.closest?.("input, textarea, select, [contenteditable='true']");
    const commandK =
      (event.metaKey || event.ctrlKey) && !event.altKey && !event.shiftKey && event.key.toLowerCase() === "k";
    const slash = event.key === "/" && !event.metaKey && !event.ctrlKey && !event.altKey && !typing;
    if (!commandK && !slash) return;
    if (commandK && isOpen.value) {
      event.preventDefault();
      close();
    } else if (activeDialog.value === null) {
      event.preventDefault();
      openDialog(DialogID.QuickMenu);
    }
  });

  // Results. Locations are all known already, items come from the server.
  const items = ref<EntitySummary[]>([]);
  const itemsFor = ref<string | null>(null);
  const searching = computed(() => isOpen.value && itemsFor.value !== query.value);
  let openWhenReady = false;

  async function loadItems() {
    const q = query.value;
    const { data, error } = await api.items.getAll(
      q ? { q, page: 1, pageSize: 7 } : { orderBy: "updatedAt", orderDirection: "desc", page: 1, pageSize: 5 }
    );
    if (q !== query.value) return;
    items.value = error ? [] : (data.items ?? []);
    itemsFor.value = q;
    if (openWhenReady) {
      openWhenReady = false;
      await nextTick();
      if (active.value) choose(active.value);
    }
  }

  watch(isOpen, open => {
    if (!open) return;
    text.value = "";
    activeId.value = null;
    itemsFor.value = null;
    openWhenReady = false;
    void loadItems();
  });
  watchDebounced(query, () => isOpen.value && void loadItems(), { debounce: 120, maxWait: 500 });

  function replaceItem(updated: EntityOut) {
    items.value = items.value.map(item => (item.id === updated.id ? { ...item, ...updated } : item));
  }

  const fold = (value: string) => value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const words = computed(() => fold(query.value).split(/\s+/).filter(Boolean));
  const matches = (value: string) => words.value.every(word => fold(value).includes(word));

  const go = (path: string) => () => void navigateTo(path);

  const itemOptions = computed<Option[]>(() =>
    items.value.map(item => ({
      id: `item-${item.id}`,
      text: item.name,
      where: whereIs(item),
      icon: MdiTag,
      typeIcon: item.entityType?.icon,
      color: item.entityType?.color,
      item,
      run: go(`/item/${item.id}`),
    }))
  );

  const locationOptions = computed<Option[]>(() => {
    if (!query.value) return [];
    return locationStore.allLocations
      .filter(location => matches(`${location.name} ${location.description}`))
      .sort((a, b) => Number(matches(b.name)) - Number(matches(a.name)) || a.name.localeCompare(b.name))
      .slice(0, 5)
      .map(location => ({
        id: `location-${location.id}`,
        text: location.name,
        where: pathText(location.parent?.id) || location.description,
        icon: placeIcon(location.id),
        typeIcon: location.entityType?.icon,
        color: location.entityType?.color,
        location,
        run: go(`/location/${location.id}`),
      }));
  });

  const scan = computed<Option>(() => ({
    id: "scan",
    text: t("menu.scanner"),
    icon: MdiQrcodeScan,
    run: () => openDialog(DialogID.Scanner),
  }));

  const actionOptions = computed<Option[]>(() => {
    const create = props.create.map(action => ({
      ...action,
      text: t("components.search.dialog.create", { name: action.text }),
    }));
    if (!query.value) return [...create, scan.value];
    return [...create, scan.value].filter(action => matches(action.text));
  });

  const pageOptions = computed<Option[]>(() => (query.value ? props.pages.filter(page => matches(page.text)) : []));

  const groups = computed<{ id: string; title: string; options: Option[] }[]>(() =>
    [
      {
        id: "items",
        title: query.value ? t("global.items") : t("home.recently_changed"),
        options: itemOptions.value,
      },
      { id: "locations", title: t("items.locations_found"), options: locationOptions.value },
      { id: "pages", title: t("components.search.dialog.pages"), options: pageOptions.value },
      {
        id: "actions",
        title: t("global.actions"),
        options: query.value
          ? [
              ...actionOptions.value,
              {
                id: "all",
                text: t("components.search.dialog.all", { query: query.value }),
                icon: MdiFormatListBulleted,
                run: openList,
              },
            ]
          : actionOptions.value,
      },
    ].filter(group => group.options.length > 0)
  );
  const options = computed<Option[]>(() => groups.value.flatMap(group => group.options));
  // The last action, all results as a list, is always there.
  const notFound = computed(() => query.value !== "" && !searching.value && options.value.length === 1);

  function openList() {
    void navigateTo({ path: "/search", query: query.value ? { q: query.value } : {} });
  }

  // Selection. Without a choice of your own it is always the first result.
  const activeId = ref<string | null>(null);
  const active = computed(() => options.value.find(option => option.id === activeId.value) ?? options.value[0]);
  watch(query, () => (activeId.value = null));

  function choose(option: Option) {
    close();
    option.run();
  }

  async function move(step: number) {
    const all = options.value;
    if (all.length === 0) return;
    const index = all.findIndex(option => option.id === active.value?.id);
    const next = all[(index + step + all.length) % all.length]!;
    activeId.value = next.id;
    await nextTick();
    document.getElementById(optionId(next))?.scrollIntoView({ block: "nearest" });
  }

  function onKeydown(event: KeyboardEvent) {
    if (event.isComposing) return;
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      void move(event.key === "ArrowDown" ? 1 : -1);
    } else if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      close();
      openList();
    } else if (event.key === "Enter" && event.target === input.value) {
      event.preventDefault();
      if (searching.value) openWhenReady = true;
      else if (active.value) choose(active.value);
    }
  }

  // Resting on a result shows it; passing over others on the way to the preview does not.
  let previewTimer: ReturnType<typeof setTimeout> | undefined;
  function cancelPreview() {
    clearTimeout(previewTimer);
  }
  function previewSoon(option: Option) {
    cancelPreview();
    previewTimer = setTimeout(() => (activeId.value = option.id), 120);
  }
  onUnmounted(cancelPreview);

  // Preview
  const photo = computed(() => {
    const item = active.value?.item;
    const id = item?.thumbnailId || item?.imageId;
    return item && id ? api.authURL(`/entities/${item.id}/attachments/${id}`) : null;
  });

  const contents = ref<string[] | null>(null);
  watch(
    () => active.value?.location?.id,
    async id => {
      contents.value = null;
      if (!id) return;
      const names = await loadContentNames([id]);
      if (id === active.value?.location?.id) contents.value = names.get(id) ?? [];
    }
  );
</script>
