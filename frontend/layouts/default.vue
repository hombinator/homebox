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
    <AppQuickMenuModal :actions="quickMenuActions" />
    <AppScannerModal />
    <CollectionCreateModal />
    <CollectionJoinModal />
    <CollectionInviteCreateModal />
    <SidebarProvider :default-open="sidebarState">
      <Sidebar collapsible="icon" :mobile-title="$t('global.main_navigation')">
        <!--
          The whole navigation scrolls as one. Only the menu used to scroll, so on
          short screens (phones in landscape) the header took almost all the
          height and the menu shrank to a sliver.
        -->
        <nav
          :aria-label="$t('global.main_navigation')"
          class="flex size-full min-h-0 flex-col overflow-y-auto overscroll-contain [scrollbar-width:thin]"
        >
          <SidebarHeader class="items-center">
            <SidebarGroupLabel class="text-sm group-data-[collapsible=icon]:hidden">{{
              $t("global.welcome", { username: username })
            }}</SidebarGroupLabel>
            <!-- The logo is decoration; skip it where height is scarce. -->
            <NuxtLink
              class="group-data-[collapsible=icon]:hidden [@media(max-height:560px)]:hidden"
              to="/home"
              :aria-label="$t('menu.home')"
            >
              <div class="flex size-16 items-center justify-center rounded-full bg-background-accent p-3">
                <AppLogo aria-hidden="true" />
              </div>
            </NuxtLink>

            <CollectionSelector />

            <DropdownMenu>
              <DropdownMenuTrigger as-child>
                <SidebarMenuButton
                  class="flex justify-center bg-primary text-primary-foreground drop-shadow-md hover:bg-primary/90 active:bg-primary/90 active:text-primary-foreground group-data-[collapsible=icon]:justify-start"
                  :tooltip="$t('global.create')"
                  hotkey="Shortcut: Ctrl+`"
                >
                  <MdiPlus />
                  <span>
                    {{ $t("global.create") }}
                  </span>
                </SidebarMenuButton>
              </DropdownMenuTrigger>
              <DropdownMenuContent class="z-40 min-w-[var(--reka-dropdown-menu-trigger-width)]">
                <DropdownMenuItem
                  v-for="btn in dropdown"
                  :key="btn.id"
                  class="group cursor-pointer text-lg"
                  @click="
                    () => {
                      if (btn.dialogId === DialogID.CreateEntity) {
                        if (btn.id == 0)
                          // create item
                          openDialog(btn.dialogId, { params: { baseType: 'item' } });
                        else if (btn.id == 1)
                          // create location
                          openDialog(btn.dialogId, { params: { baseType: 'location' } });
                      } else {
                        openDialog(btn.dialogId as NoParamDialogIDs);
                      }
                    }
                  "
                >
                  {{ btn.name.value }}
                  <Shortcut
                    v-if="btn.shortcut"
                    class="invisible ml-auto group-hover:visible"
                    :keys="btn.shortcut.replace('Shift', '⇧').split('+')"
                  />
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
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
                        'bg-accent text-accent-foreground': n.active,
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
                            'bg-accent text-accent-foreground': n.active,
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
                                'bg-accent text-accent-foreground': c.active,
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

                <!-- makes scanner accessible easily if using legacy header -->
                <SidebarMenuItem v-if="i === 0 && preferences.displayLegacyHeader">
                  <SidebarMenuButton
                    :class="{
                      'text-nowrap': typeof locale === 'string' && locale.startsWith('zh-'),
                    }"
                    :tooltip="$t('menu.scanner')"
                    @click.prevent="openDialog(DialogID.Scanner)"
                  >
                    <MdiQrcodeScan />
                    <span>{{ $t("menu.scanner") }}</span>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroup>
          </SidebarContent>

          <SidebarFooter class="mt-auto">
            <SidebarMenuButton
              class="flex justify-center group-data-[collapsible=icon]:justify-start group-data-[collapsible=icon]:bg-destructive group-data-[collapsible=icon]:text-destructive-foreground group-data-[collapsible=icon]:shadow-sm group-data-[collapsible=icon]:hover:bg-destructive/90"
              :tooltip="$t('global.sign_out')"
              data-testid="logout-button"
              @click="logout"
            >
              <MdiLogout />
              <span>
                {{ $t("global.sign_out") }}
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
          <div v-if="preferences.displayLegacyHeader">
            <AppHeaderDecor class="-mt-10 hidden lg:block" aria-hidden="true" />
            <SidebarTrigger class="absolute left-2 top-2 hidden lg:flex" variant="default" />
          </div>
          <!-- IMPORTANT: if you change the height of this div, alter the top value in the item edit page-->
          <header
            class="sticky top-0 z-20 flex h-[var(--header-height-mobile)] translate-y-[-0.5px] flex-col bg-secondary p-2 shadow-md sm:h-[var(--header-height)] sm:flex-row"
            :class="{
              'lg:hidden': preferences.displayLegacyHeader,
            }"
          >
            <div class="flex h-1/2 items-center gap-2 sm:h-auto">
              <SidebarTrigger variant="default" />
              <NuxtLink to="/home" :aria-label="$t('menu.home')">
                <AppHeaderText class="h-6" aria-hidden="true" />
              </NuxtLink>
            </div>
            <div class="sm:grow" />
            <div class="flex h-1/2 grow items-center justify-end gap-2 sm:h-auto">
              <Input
                v-model:model-value="search"
                class="h-9 grow sm:max-w-sm"
                :placeholder="$t('global.search')"
                :aria-label="$t('global.search')"
                type="search"
                @keyup.enter="triggerSearch"
              />
              <div>
                <Button size="icon" :aria-label="$t('global.search')" @click="triggerSearch">
                  <MdiMagnify aria-hidden="true" />
                </Button>
              </div>
              <div>
                <Button size="icon" :aria-label="$t('menu.scanner')" @click="openDialog(DialogID.Scanner)">
                  <MdiQrcodeScan aria-hidden="true" />
                </Button>
              </div>
            </div>
          </header>

          <!-- SidebarInset already is the <main> landmark. -->
          <div id="main-content" class="flex flex-col outline-none" tabindex="-1">
            <slot />
          </div>
          <div class="grow" />

          <footer v-if="status" class="bottom-0 w-full pb-4 text-center">
            <p class="text-center text-sm">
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
    </SidebarProvider>
  </div>
</template>

<script lang="ts" setup>
  import { useI18n } from "vue-i18n";
  import DOMPurify from "dompurify";
  import { useTagStore } from "~/stores/tags";
  import { useLocationStore } from "~~/stores/locations";
  import { useEntityTypeStore } from "~~/stores/entityTypes";

  import MdiHome from "~icons/mdi/home";
  import MdiMapMarker from "~icons/mdi/map-marker";
  import MdiPackageVariant from "~icons/mdi/package-variant";
  import MdiPrinter from "~icons/mdi/printer";
  import MdiTag from "~icons/mdi/tag";
  import MdiTagMultiple from "~icons/mdi/tag-multiple";
  import MdiMagnify from "~icons/mdi/magnify";
  import MdiQrcodeScan from "~icons/mdi/qrcode-scan";
  import MdiCog from "~icons/mdi/cog";
  import MdiWrench from "~icons/mdi/wrench";
  import MdiPlus from "~icons/mdi/plus";
  import MdiLogout from "~icons/mdi/logout";
  import MdiFileDocumentMultiple from "~icons/mdi/file-document-multiple";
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
    SidebarTrigger,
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
  import { Input } from "~/components/ui/input";
  import { Button } from "~/components/ui/button";
  import { DialogID, type NoParamDialogIDs } from "~/components/ui/dialog-provider/utils";
  import ModalConfirm from "~/components/ModalConfirm.vue";
  import OutdatedModal from "~/components/App/OutdatedModal.vue";
  import EntityCreateModal from "~/components/Entity/CreateModal.vue";
  import WipeInventoryDialog from "~/components/WipeInventoryDialog.vue";
  import TagCreateModal from "~/components/Tag/CreateModal.vue";
  import LabelTemplatePrintDialog from "~/components/LabelTemplate/PrintDialog.vue";
  import ItemBarcodeModal from "~/components/Item/BarcodeModal.vue";
  import AppQuickMenuModal from "~/components/App/QuickMenuModal.vue";
  import AppScannerModal from "~/components/App/ScannerModal.vue";
  import AppLogo from "~/components/App/Logo.vue";
  import AppHeaderDecor from "~/components/App/HeaderDecor.vue";
  import AppHeaderText from "~/components/App/HeaderText.vue";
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

  const search = ref("");

  const triggerSearch = () => {
    if (search.value) {
      navigateTo({
        path: "/search",
        query: { q: search.value },
      });
      search.value = "";
      // remove focus from input
      if (document.activeElement && "blur" in document.activeElement) {
        (document.activeElement as HTMLElement).blur();
      }
    }
  };

  // Preload currency format
  useFormatCurrency();

  type DropdownItem = {
    id: number;
    name: ComputedRef<string>;
    shortcut: string;
    dialogId: DialogID;
  };

  const dropdown: DropdownItem[] = [
    {
      id: 0,
      name: computed(() => t("menu.create_item")),
      shortcut: "Shift+1",
      dialogId: DialogID.CreateEntity,
    },
    {
      id: 1,
      name: computed(() => t("menu.create_location")),
      shortcut: "Shift+2",
      dialogId: DialogID.CreateEntity,
    },
    {
      id: 2,
      name: computed(() => t("menu.create_tag")),
      shortcut: "Shift+3",
      dialogId: DialogID.CreateTag,
    },
  ];

  const route = useRoute();
  const router = useRouter();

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

  const quickMenuActions = computed(() => [
    ...dropdown.map(v => ({
      text: v.name.value,
      dialogId: v.dialogId,
      shortcut: v.shortcut.split("+")[1] as string,
      id: v.id,
      type: "create" as const,
    })),
    ...navGroups.value
      .flatMap(group => group.items.flatMap(item => item.collapsible ?? [item]))
      .map(link => ({
        text: link.name,
        href: link.to,
        type: "navigate" as const,
      })),
  ]);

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
