<template>
  <div id="app">
    <!-- Bypass the sidebar and header (WCAG 2.4.1); visible only when focused. -->
    <!-- Handled in script: with the <base href> used for sub-path serving, a plain
         "#main-content" link would load the start page instead. -->
    <a
      href="#main-content"
      class="sr-only focus:not-sr-only focus:fixed focus:left-2 focus:top-2 focus:z-50 focus:rounded-md focus:bg-background focus:px-4 focus:py-2 focus:text-foreground focus:shadow-lg focus:ring-2 focus:ring-ring"
      @click.prevent="skipToContent"
    >
      {{ $t("components.app.skip_to_content") }}
    </a>
    <!--
    Confirmation Modal is a singleton used by all components so we render
    it here to ensure it's always available. Possibly could move this further
    up the tree
    -->
    <ModalConfirm />
    <OutdatedModal v-if="status" :status="status" />
    <EntityCreateModal />
    <LocationMoveDialog />
    <LocationDeleteDialog />
    <WipeInventoryDialog />
    <TagCreateModal />
    <LabelTemplatePrintDialog />
    <ItemBarcodeModal />
    <AppSearchDialog :create="createActions" :pages="pageLinks" />
    <AppScannerModal />
    <CollectionCreateModal />
    <CollectionJoinModal />
    <CollectionInviteCreateModal />
    <SidebarProvider :default-open="sidebarState">
      <Sidebar class="z-[25]" collapsible="icon" :mobile-title="$t('global.main_navigation')">
        <!--
          The whole navigation scrolls as one. Only the menu used to scroll, so on
          short screens (phones in landscape) the header took almost all the
          height and the menu shrank to a sliver.
        -->
        <nav
          :aria-label="$t('global.main_navigation')"
          class="flex size-full min-h-0 flex-col overflow-y-auto overscroll-contain [scrollbar-width:thin]"
        >
          <SidebarHeader>
            <NuxtLink
              class="flex h-12 items-center gap-2 rounded-md px-2 text-xl font-bold tracking-tight group-data-[collapsible=icon]:justify-center group-data-[collapsible=icon]:px-0"
              to="/home"
              :aria-label="$t('menu.home')"
            >
              <AppLogo class="size-7 shrink-0" aria-hidden="true" />
              <span class="group-data-[collapsible=icon]:hidden">HomeBox</span>
            </NuxtLink>

            <CollectionSelector />
          </SidebarHeader>

          <SidebarContent class="flex-none overflow-visible">
            <SidebarGroup v-for="(group, i) in navGroups" :key="i" class="py-1">
              <SidebarGroupLabel v-if="group.label">{{ group.label }}</SidebarGroupLabel>
              <SidebarMenu>
                <template v-for="n in group.items" :key="n.id">
                  <SidebarMenuItem v-if="!n.collapsible" :key="n.id">
                    <SidebarMenuLink
                      :href="n.to"
                      :class="{
                        [ACTIVE_LINK]: n.active,
                        'text-nowrap': typeof locale === 'string' && locale.startsWith('zh-'),
                      }"
                      :tooltip="n.name"
                    >
                      <component :is="n.icon" />
                      <span>{{ n.name }}</span>
                    </SidebarMenuLink>
                  </SidebarMenuItem>

                  <Collapsible v-else as-child :default-open="n.active" class="group/collapsible">
                    <SidebarMenuItem>
                      <div data-sidebar="menu-item" class="group/menu-item relative flex gap-1">
                        <SidebarMenuLink
                          :href="n.to"
                          :class="{
                            [ACTIVE_LINK]: n.active,
                            'text-nowrap': typeof locale === 'string' && locale.startsWith('zh-'),
                          }"
                          :tooltip="n.name"
                        >
                          <component :is="n.icon" />
                          <span>{{ n.name }}</span>
                        </SidebarMenuLink>
                        <!-- Icon-only sidebar: no room for the toggle, and the sub-menu is
                             already hidden there, so it would have no effect. -->
                        <CollapsibleTrigger as-child>
                          <SidebarMenuButton
                            class="flex size-11 shrink-0 items-center justify-center group-data-[collapsible=icon]:hidden md:size-9"
                            :aria-label="$t('components.app.sidebar.toggle_section', { name: n.name })"
                          >
                            <MdiChevronRight
                              class="transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90"
                              aria-hidden="true"
                            />
                          </SidebarMenuButton>
                        </CollapsibleTrigger>
                      </div>
                      <CollapsibleContent>
                        <SidebarMenuSub>
                          <SidebarMenuSubItem v-for="c in n.collapsible" :key="c.id">
                            <SidebarMenuLink
                              :href="c.to"
                              :class="{
                                [ACTIVE_LINK]: c.active,
                                'text-nowrap': typeof locale === 'string' && locale.startsWith('zh-'),
                                'h-10 md:h-8': true,
                              }"
                              :tooltip="c.name"
                            >
                              <span>{{ c.name }}</span>
                            </SidebarMenuLink>
                          </SidebarMenuSubItem>
                        </SidebarMenuSub>
                      </CollapsibleContent>
                    </SidebarMenuItem>
                  </Collapsible>
                </template>
              </SidebarMenu>
            </SidebarGroup>
          </SidebarContent>

          <SidebarFooter class="mt-auto">
            <SidebarMenuButton :tooltip="$t('global.sign_out')" data-testid="logout-button" @click="logout">
              <MdiLogout />
              <span>
                {{ $t("global.sign_out") }}
                <span class="text-muted-foreground">({{ username }})</span>
              </span>
            </SidebarMenuButton>
          </SidebarFooter>
        </nav>

        <SidebarRail />
      </Sidebar>
      <!-- overflow-clip, not hidden: hidden would make this a scroll container and the
           sticky header, with the menu button, would scroll away. -->
      <SidebarInset class="min-h-dvh max-w-full overflow-clip bg-background-accent">
        <div class="relative flex h-full flex-col justify-center">
          <AppHeaderDecor v-if="preferences.displayLegacyHeader" class="-mt-10 hidden lg:block" aria-hidden="true" />
          <!-- The edit pages stick their save button below this, see --header-height. -->
          <header class="sticky top-0 z-20 bg-background-accent/90 backdrop-blur print:hidden">
            <div class="container mx-auto flex h-[var(--header-height)] max-w-7xl items-center gap-2 px-4">
              <button
                type="button"
                class="flex h-11 min-w-0 grow items-center gap-2.5 rounded-lg border bg-card px-3 text-left text-muted-foreground transition-colors hover:border-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring md:max-w-xl"
                aria-haspopup="dialog"
                :aria-keyshortcuts="isMac ? 'Meta+K' : 'Control+K'"
                @click="openDialog(DialogID.QuickMenu)"
              >
                <MdiMagnify class="size-5 shrink-0" aria-hidden="true" />
                <span class="grow truncate">{{ $t("components.search.dialog.open") }}</span>
                <Shortcut
                  class="hidden md:flex"
                  size="sm"
                  :keys="isMac ? ['⌘', 'K'] : ['Ctrl', 'K']"
                  aria-hidden="true"
                />
              </button>
              <div class="hidden grow md:block" />
              <Button
                variant="outline"
                class="hidden h-11 bg-card md:inline-flex"
                :aria-label="$t('menu.scanner')"
                @click="openDialog(DialogID.Scanner)"
              >
                <MdiQrcodeScan aria-hidden="true" />
                <span class="hidden lg:inline">{{ $t("menu.scan") }}</span>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger as-child>
                  <Button class="h-11 px-3 md:px-4" :aria-label="$t('global.create')">
                    <MdiPlus aria-hidden="true" />
                    <span class="hidden md:inline">{{ $t("global.create") }}</span>
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent class="z-40 min-w-48" align="end">
                  <DropdownMenuItem
                    v-for="action in createActions"
                    :key="action.id"
                    class="min-h-10 cursor-pointer text-base"
                    @click="action.run"
                  >
                    <component :is="action.icon" class="mr-2 size-5" aria-hidden="true" />
                    {{ action.text }}
                    <Shortcut class="ml-auto hidden md:flex" size="sm" :keys="action.shortcut" aria-hidden="true" />
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>

          <!-- SidebarInset already is the <main> landmark. -->
          <div id="main-content" class="flex flex-col outline-none" tabindex="-1">
            <slot />
          </div>
          <div class="grow" />

          <footer v-if="status" class="w-full pb-24 text-center md:pb-4">
            <p class="text-center text-sm text-muted-foreground">
              <span
                v-html="
                  DOMPurify.sanitize(
                    $t('global.footer.version_link', {
                      version: status.build.version.replace(/^v/, ''),
                      build: status.build.commit,
                    })
                  )
                "
              />
              ~
              <span v-html="DOMPurify.sanitize($t('global.footer.api_link'))" />
            </p>
          </footer>
        </div>
      </SidebarInset>
      <AppBottomNav />
    </SidebarProvider>
  </div>
</template>

<script lang="ts" setup>
  import { useI18n } from "vue-i18n";
  import DOMPurify from "dompurify";
  import { useTagStore } from "~/stores/tags";
  import { useLocationStore } from "~~/stores/locations";
  import { useEntityTypeStore } from "~~/stores/entityTypes";

  import MdiHome from "~icons/mdi/home-outline";
  import MdiHistory from "~icons/mdi/history";
  import MdiMapMarker from "~icons/mdi/map-marker-outline";
  import MdiPackageVariant from "~icons/mdi/package-variant";
  import MdiPrinter from "~icons/mdi/printer-outline";
  import MdiTag from "~icons/mdi/tag-outline";
  import MdiTagMultiple from "~icons/mdi/tag-multiple-outline";
  import MdiMagnify from "~icons/mdi/magnify";
  import MdiQrcodeScan from "~icons/mdi/qrcode-scan";
  import MdiCog from "~icons/mdi/cog-outline";
  import MdiWrench from "~icons/mdi/wrench-outline";
  import MdiPlus from "~icons/mdi/plus";
  import MdiLogout from "~icons/mdi/logout";
  import MdiFileDocumentMultiple from "~icons/mdi/file-document-multiple-outline";
  import MdiChevronRight from "~icons/mdi/chevron-right";

  import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarGroup,
    SidebarGroupLabel,
    SidebarHeader,
    SidebarInset,
    SidebarMenu,
    SidebarMenuSub,
    SidebarMenuSubItem,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuLink,
    SidebarProvider,
    SidebarRail,
  } from "@/components/ui/sidebar";
  import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
  } from "@/components/ui/dropdown-menu";
  import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
  import { Shortcut } from "~/components/ui/shortcut";
  import { useDialog } from "~/components/ui/dialog-provider";
  import { getIconComponent } from "~/lib/icons";
  import LocationMoveDialog from "~/components/Location/MoveDialog.vue";
  import LocationDeleteDialog from "~/components/Location/DeleteDialog.vue";
  import { Button } from "~/components/ui/button";
  import { DialogID } from "~/components/ui/dialog-provider/utils";
  import ModalConfirm from "~/components/ModalConfirm.vue";
  import OutdatedModal from "~/components/App/OutdatedModal.vue";
  import EntityCreateModal from "~/components/Entity/CreateModal.vue";
  import WipeInventoryDialog from "~/components/WipeInventoryDialog.vue";
  import TagCreateModal from "~/components/Tag/CreateModal.vue";
  import LabelTemplatePrintDialog from "~/components/LabelTemplate/PrintDialog.vue";
  import ItemBarcodeModal from "~/components/Item/BarcodeModal.vue";
  import AppBottomNav from "~/components/App/BottomNav.vue";
  import AppSearchDialog from "~/components/App/SearchDialog.vue";
  import AppScannerModal from "~/components/App/ScannerModal.vue";
  import AppLogo from "~/components/App/Logo.vue";
  import AppHeaderDecor from "~/components/App/HeaderDecor.vue";
  import CollectionSelector from "~/components/Collection/Selector.vue";
  import CollectionCreateModal from "~/components/Collection/CreateModal.vue";
  import CollectionJoinModal from "~/components/Collection/JoinModal.vue";
  import CollectionInviteCreateModal from "~/components/Collection/InviteCreateModal.vue";

  function skipToContent() {
    const main = document.getElementById("main-content");
    main?.focus();
    main?.scrollIntoView();
  }
  const { t, locale } = useI18n();
  const username = computed(() => authCtx.user?.name || "User");

  const { openDialog } = useDialog();

  const preferences = useViewPreferences();

  // get sidebar state from cookies
  const sidebarState = useCookie("sidebar:state", {
    readonly: true,
    decode: value => value !== "false",
  });

  const pubApi = usePublicApi();
  const { data: status } = useAsyncData(async () => {
    const { data } = await pubApi.status();

    return data;
  });

  const isMac = /Mac|iPhone|iPad/.test(navigator.userAgent);

  // Preload currency format
  useFormatCurrency();

  const createActions = computed(() => [
    {
      id: "create-item",
      shortcut: ["⇧", "1"],
      text: t("menu.create_item"),
      icon: MdiTag,
      run: () => openDialog(DialogID.CreateEntity, { params: { baseType: "item" } }),
    },
    {
      id: "create-location",
      shortcut: ["⇧", "2"],
      text: t("menu.create_location"),
      icon: MdiMapMarker,
      run: () => openDialog(DialogID.CreateEntity, { params: { baseType: "location" } }),
    },
    {
      id: "create-tag",
      shortcut: ["⇧", "3"],
      text: t("menu.create_tag"),
      icon: MdiTagMultiple,
      run: () => openDialog(DialogID.CreateTag),
    },
  ]);

  const route = useRoute();
  const router = useRouter();

  const ACTIVE_LINK =
    "bg-secondary text-secondary-foreground hover:bg-secondary hover:text-secondary-foreground active:bg-secondary active:text-secondary-foreground";

  type NavLink = { name: string; to: string; active: boolean };
  type NavItem = NavLink & { id: string; icon: Component; collapsible?: (NavLink & { id: string })[] };

  function navItem(id: string, icon: Component, name: string, to: string): NavItem {
    return { id, icon, name, to, active: route.path === to };
  }

  const settingsLinks = computed(() =>
    [
      { id: "profile", name: t("profile.user_profile"), to: "/profile" },
      { id: "collection", name: t("menu.collection"), to: "/collection/settings" },
      { id: "entity-types", name: t("collection.tabs.entity_types"), to: "/collection/entity-types" },
      { id: "members", name: t("collection.tabs.members"), to: "/collection/members" },
      { id: "invites", name: t("collection.tabs.invites"), to: "/collection/invites" },
      { id: "notifiers", name: t("collection.tabs.notifiers"), to: "/collection/notifiers" },
      { id: "tools", name: t("collection.tabs.tools"), to: "/collection/tools" },
    ].map(link => ({ ...link, active: route.path === link.to }))
  );

  const navGroups = computed<{ label?: string; items: NavItem[] }[]>(() => [
    { items: [navItem("home", MdiHome, t("menu.home"), "/home")] },
    {
      label: t("menu.group_inventory"),
      items: [
        navItem("items", MdiTag, t("global.items"), "/search"),
        // One entry per location type of your own, such as boxes.
        ...entityTypeStore.containerTypes.map(type =>
          navItem(type.id, getIconComponent(type.icon, MdiPackageVariant), type.name, `/containers/${type.id}`)
        ),
        navItem("locations", MdiMapMarker, t("menu.locations"), "/locations"),
        navItem("history", MdiHistory, t("menu.history"), "/history"),
      ],
    },
    {
      label: t("menu.group_organization"),
      items: [
        navItem("tags", MdiTagMultiple, t("global.tags"), "/tags"),
        navItem("maintenance", MdiWrench, t("menu.maintenance"), "/maintenance"),
      ],
    },
    {
      label: t("menu.group_administration"),
      items: [
        navItem("templates", MdiFileDocumentMultiple, t("menu.templates"), "/templates"),
        {
          ...navItem("label-templates", MdiPrinter, t("menu.label_templates"), "/label-templates"),
          active: route.path.startsWith("/label-templates"),
        },
        {
          ...navItem("settings", MdiCog, t("menu.settings"), "/profile"),
          active: settingsLinks.value.some(link => link.active),
          collapsible: settingsLinks.value,
        },
      ],
    },
  ]);

  const pageLinks = computed(() =>
    navGroups.value
      .flatMap(group =>
        group.items.flatMap(item => (item.collapsible ?? [item]).map(link => ({ ...link, icon: item.icon })))
      )
      .map(link => ({ id: `page-${link.id}`, text: link.name, icon: link.icon, run: () => void navigateTo(link.to) }))
  );

  const tagStore = useTagStore();
  tagStore.ensureAllTagsFetched();

  const locationStore = useLocationStore();
  locationStore.ensureLocationsFetched();

  const entityTypeStore = useEntityTypeStore();
  entityTypeStore.ensureFetched();

  onMounted(() => {
    locationStore.refreshParents();
    locationStore.refreshTree();

    // Auto-open JoinModal when invitation token is in URL
    const token = route.query.token;
    if (typeof token === "string" && token.length > 0) {
      // Remove token from browser URL
      const url = new URL(window.location.href);
      url.searchParams.delete("token");
      window.history.replaceState(history.state, "", url.toString());

      // Sync router's state to clear route.query.token
      const { token: _, ...cleanQuery } = route.query;
      router.replace({ query: cleanQuery });

      openDialog(DialogID.JoinCollection, {
        params: { inviteCode: token },
      });
    }
  });

  onServerEvent(ServerEvent.TagMutation, () => {
    tagStore.refresh();
  });

  onServerEvent(ServerEvent.EntityMutation, () => {
    locationStore.refreshChildren();
    locationStore.refreshParents();
    locationStore.refreshTree();
  });

  const authCtx = useAuthContext();
  const api = useUserApi();

  async function logout() {
    await authCtx.logout(api);
    navigateTo("/");
  }
</script>
