<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import { toast } from "@/components/ui/sonner";
  import type { AnyDetail, Details } from "~~/components/global/DetailsSection/types";
  import { filterZeroValues } from "~~/components/global/DetailsSection/types";
  import type { EntitySummary, EntityTypeSummary, ItemAttachment, TreeItem } from "~~/lib/api/types/data-contracts";
  import { descendants, findNode } from "~~/lib/locations/tree";
  import { useEntityTypeStore } from "~~/stores/entityTypes";
  import MdiMapMarker from "~icons/mdi/map-marker";
  import MdiPackageVariant from "~icons/mdi/package-variant";
  import MdiPlus from "~icons/mdi/plus";
  import MdiPencil from "~icons/mdi/pencil";
  import MdiDelete from "~icons/mdi/delete";
  import { useDialog } from "@/components/ui/dialog-provider";
  import { Card } from "@/components/ui/card";
  import {
    Breadcrumb,
    BreadcrumbItem,
    BreadcrumbLink,
    BreadcrumbList,
    BreadcrumbSeparator,
  } from "@/components/ui/breadcrumb";
  import { Button } from "@/components/ui/button";
  import { Badge } from "@/components/ui/badge";
  import { Separator } from "@/components/ui/separator";
  import { DialogID } from "~/components/ui/dialog-provider/utils";
  import { ServerEvent, onServerEvent } from "@/composables/use-server-events";
  import BaseCard from "@/components/Base/Card.vue";
  import Currency from "~/components/global/Currency.vue";
  import DateTime from "~/components/global/DateTime.vue";
  import PageQRCode from "~/components/global/PageQRCode.vue";
  import LabelTemplatePrintButton from "~/components/LabelTemplate/PrintButton.vue";
  import Markdown from "~/components/global/Markdown.vue";
  import DetailsSection from "~/components/global/DetailsSection/DetailsSection.vue";
  import BaseSectionHeader from "@/components/Base/SectionHeader.vue";
  import ItemViewSelectable from "~/components/Item/View/Selectable.vue";
  import ItemAttachmentsList from "~/components/Item/AttachmentsList.vue";
  import ItemImageDialog from "~/components/Item/ImageDialog.vue";
  import LocationCard from "~/components/Location/Card.vue";
  import LocationContainerCard from "~/components/Location/ContainerCard.vue";
  import TagChip from "~/components/Tag/Chip.vue";
  import { getContrastTextColor } from "~/lib/utils";
  import { getIconComponent } from "~/lib/icons";

  definePageMeta({
    middleware: ["auth"],
  });

  const { t } = useI18n();

  const { openDialog } = useDialog();

  const route = useRoute();
  const api = useUserApi();
  const preferences = useViewPreferences();

  const locationId = computed<string>(() => route.params.id as string);

  const { data: location, refresh: refreshLocation } = useAsyncData(locationId.value, async () => {
    const { data, error } = await api.items.getLocation(locationId.value);
    if (error) {
      toast.error(t("locations.toast.failed_load_location"));
      navigateTo("/home");
      return;
    }

    return data;
  });

  function confirmDelete() {
    if (!location.value) return;
    const parentId = location.value.parent?.id;
    openDialog(DialogID.DeleteLocation, {
      params: { id: location.value.id, name: location.value.name },
      onClose: deleted => {
        if (deleted) navigateTo(parentId ? `/location/${parentId}` : "/locations");
      },
    });
  }

  function openCreateItem() {
    openDialog(DialogID.CreateEntity, {
      params: {
        baseType: "item",
      },
    });
  }

  function openCreateContainer(type: EntityTypeSummary) {
    openDialog(DialogID.CreateEntity, {
      params: {
        baseType: "location",
        entityTypeId: type.id,
      },
    });
  }

  function goToEdit() {
    navigateTo(`/location/${locationId.value}/edit`);
  }

  // Photos
  type Photo = {
    thumbnailSrc?: string;
    originalSrc: string;
    attachmentId: string;
    originalType?: string;
  };

  const photos = computed<Photo[]>(() => {
    if (!location.value?.attachments) {
      return [];
    }
    return location.value.attachments.reduce((acc, cur) => {
      if (cur.type === "photo") {
        const photo: Photo = {
          originalSrc: api.authURL(`/entities/${location.value!.id}/attachments/${cur.id}`),
          originalType: cur.mimeType,
          attachmentId: cur.id,
        };
        if (cur.thumbnail) {
          photo.thumbnailSrc = api.authURL(`/entities/${location.value!.id}/attachments/${cur.thumbnail.id}`);
        } else {
          photo.thumbnailSrc = photo.originalSrc;
        }
        acc.push(photo);
      }
      return acc;
    }, [] as Photo[]);
  });

  function openImageDialog(img: Photo, entityId: string) {
    openDialog(DialogID.ItemImage, {
      params: {
        type: "preloaded",
        originalSrc: img.originalSrc,
        originalType: img.originalType,
        thumbnailSrc: img.thumbnailSrc,
        attachmentId: img.attachmentId,
        itemId: entityId,
      },
      onClose: result => {
        if (result?.action === "delete") {
          location.value!.attachments = location.value!.attachments.filter(a => a.id !== result.id);
        }
      },
    });
  }

  // Attachments (non-photo)
  const nonPhotoAttachments = computed(() => {
    if (!location.value?.attachments) {
      return { attachments: [], warranty: [], manuals: [], receipts: [] };
    }
    return location.value.attachments.reduce(
      (acc, attachment) => {
        if (attachment.type === "photo") return acc;
        if (attachment.type === "warranty") acc.warranty.push(attachment);
        else if (attachment.type === "manual") acc.manuals.push(attachment);
        else if (attachment.type === "receipt") acc.receipts.push(attachment);
        else acc.attachments.push(attachment);
        return acc;
      },
      {
        attachments: [] as ItemAttachment[],
        warranty: [] as ItemAttachment[],
        manuals: [] as ItemAttachment[],
        receipts: [] as ItemAttachment[],
      }
    );
  });

  const hasNonPhotoAttachments = computed(() => {
    const a = nonPhotoAttachments.value;
    return a.attachments.length > 0 || a.warranty.length > 0 || a.manuals.length > 0 || a.receipts.length > 0;
  });

  // Details
  const locationDetails = computed<Details>(() => {
    if (!location.value) {
      return [];
    }

    const ret: Details = [
      {
        name: "items.notes",
        type: "markdown",
        text: location.value.notes,
      },
      ...(location.value.fields || []).map(field => {
        return {
          name: field.name,
          text: field.textValue,
        } as AnyDetail;
      }),
    ];

    if (!preferences.value.showEmpty) {
      return filterZeroValues(ret);
    }

    return ret;
  });

  const { data: items, refresh: refreshItemList } = useAsyncData(
    () => locationId.value + "_item_list",
    async () => {
      if (!locationId.value) {
        return [];
      }

      const resp = await api.items.getAll({
        parentIds: [locationId.value],
      });

      if (resp.error) {
        toast.error(t("items.toast.failed_load_items"));
        return [];
      }

      return resp.data.items;
    },
    {
      watch: [locationId],
    }
  );

  // Boxes and other containers: every location type besides the default one.
  const entityTypeStore = useEntityTypeStore();
  onMounted(() => {
    entityTypeStore.ensureFetched().catch(error => console.error("Entity types fetch error:", error));
  });

  const containerGroups = computed(() =>
    entityTypeStore.containerTypes
      .map(type => ({
        type,
        containers: (location.value?.children ?? []).filter(child => child.entityType?.id === type.id),
      }))
      .filter(group => group.containers.length > 0)
  );

  const childLocations = computed(() => {
    const containerTypeIds = new Set(entityTypeStore.containerTypes.map(type => type.id));
    return (location.value?.children ?? []).filter(child => !containerTypeIds.has(child.entityType?.id ?? ""));
  });

  // Everything stored in the locations below this one, for previews and the total.
  const { data: nested, refresh: refreshNested } = useAsyncData(
    () => locationId.value + "_nested",
    async () => {
      const empty = { node: null as TreeItem | null, items: [] as EntitySummary[] };
      const tree = await api.items.getTree();
      const node = tree.error ? null : findNode(tree.data, locationId.value);
      const below = node ? descendants(node) : [];
      if (!node || below.length === 0) return empty;

      const resp = await api.items.getAll({ parentIds: below.map(child => child.id) });
      return resp.error ? empty : { node, items: resp.data.items };
    },
    {
      watch: [locationId],
    }
  );

  const nestedNames = computed(() => groupNamesByLocation(nested.value?.items ?? []));

  function contentsOf(id: string): string[] {
    const node = nested.value?.node ? findNode([nested.value.node], id) : null;
    return [...(node?.children ?? []).map(child => child.name), ...(nestedNames.value.get(id) ?? [])];
  }

  const totalItems = computed(() => (items.value?.length ?? 0) + (nested.value?.items.length ?? 0));

  function refreshContents() {
    return Promise.all([refreshItemList(), refreshNested()]);
  }

  // Boxes can be moved, copied or deleted right from their cards.
  onServerEvent(ServerEvent.EntityMutation, () => {
    void Promise.all([refreshLocation(), refreshContents()]);
  });
</script>

<template>
  <div>
    <ItemImageDialog />

    <div v-if="location">
      <!-- set page title -->
      <Title>{{ location.name }}</Title>

      <!-- Photo gallery -->
      <section v-if="photos.length > 0" class="mb-4">
        <div class="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
          <button
            v-for="(photo, i) in photos"
            :key="i"
            class="group relative aspect-1 h-32 overflow-hidden rounded-lg border bg-muted"
            @click="openImageDialog(photo, location.id)"
          >
            <img
              :src="photo.thumbnailSrc || photo.originalSrc"
              :alt="location.name"
              class="size-full object-cover transition-transform duration-200 group-hover:scale-105"
            />
          </button>
        </div>
      </section>

      <Card class="p-3">
        <header :class="{ 'mb-2': location?.description }">
          <div class="flex flex-wrap items-end gap-2">
            <div
              class="mb-auto flex size-12 items-center justify-center rounded-full"
              :style="
                location.entityType?.color
                  ? {
                      backgroundColor: location.entityType.color,
                      color: getContrastTextColor(location.entityType.color),
                    }
                  : { backgroundColor: 'hsl(var(--secondary))', color: 'hsl(var(--secondary-foreground))' }
              "
            >
              <component :is="getIconComponent(location.entityType?.icon, MdiMapMarker)" class="size-7" />
            </div>
            <div>
              <Breadcrumb v-if="location?.parent">
                <BreadcrumbList>
                  <BreadcrumbItem>
                    <BreadcrumbLink as-child class="text-foreground/70 hover:underline">
                      <NuxtLink :to="`/location/${location.parent.id}`">
                        {{ location.parent.name }}
                      </NuxtLink>
                    </BreadcrumbLink>
                  </BreadcrumbItem>
                  <BreadcrumbSeparator />
                  <BreadcrumbItem> {{ location.name }} </BreadcrumbItem>
                </BreadcrumbList>
              </Breadcrumb>
              <h1 class="flex items-center gap-3 pb-1 text-2xl">
                {{ location ? location.name : "" }}

                <Badge v-if="location && location.totalPrice" variant="secondary">
                  <Currency :amount="location.totalPrice" />
                </Badge>
              </h1>
              <div class="flex flex-wrap gap-1 text-xs">
                <div>
                  {{ $t("global.created") }}
                  <DateTime :date="location?.createdAt" />
                </div>
                <div v-if="nested?.node">· {{ $t("locations.total_items", { count: totalItems }) }}</div>
              </div>
              <div v-if="location.tags && location.tags.length > 0" class="mt-2 flex flex-wrap gap-1">
                <TagChip v-for="tag in location.tags" :key="tag.id" :tag="tag" size="sm" />
              </div>
            </div>
            <div class="ml-auto mt-2 flex flex-wrap items-center justify-between gap-2">
              <LabelTemplatePrintButton :id="location.id" type="location" variant="outline" />
              <PageQRCode />
              <Button
                v-for="type in entityTypeStore.containerTypes"
                :key="type.id"
                variant="outline"
                class="w-9 md:w-auto"
                :aria-label="$t('locations.create_container', { type: type.name })"
                @click="openCreateContainer(type)"
              >
                <component :is="getIconComponent(type.icon, MdiPackageVariant)" />
                <span class="hidden md:inline">
                  {{ $t("locations.create_container", { type: type.name }) }}
                </span>
              </Button>
              <Button class="w-9 md:w-auto" :aria-label="$t('components.location.create_item')" @click="openCreateItem">
                <MdiPlus name="mdi-plus" />
                <span class="hidden md:inline">
                  {{ $t("components.location.create_item") }}
                </span>
              </Button>
              <Button class="w-9 md:w-auto" :aria-label="$t('global.edit')" @click="goToEdit">
                <MdiPencil name="mdi-pencil" />
                <span class="hidden md:inline">
                  {{ $t("global.edit") }}
                </span>
              </Button>
              <Button
                variant="destructive"
                class="w-9 md:w-auto"
                :aria-label="$t('global.delete')"
                @click="confirmDelete()"
              >
                <MdiDelete name="mdi-delete" />
                <span class="hidden md:inline">
                  {{ $t("global.delete") }}
                </span>
              </Button>
            </div>
          </div>
        </header>
        <Separator v-if="location && location.description" />
        <Markdown v-if="location && location.description" class="mt-3 text-base" :source="location.description" />
      </Card>

      <!-- Details (notes, custom fields) -->
      <BaseCard v-if="locationDetails.length > 0" class="mt-4">
        <template #title> {{ $t("global.details") }} </template>
        <DetailsSection :details="locationDetails" />
      </BaseCard>

      <!-- Attachments (non-photo) -->
      <BaseCard v-if="hasNonPhotoAttachments" class="mt-4">
        <template #title> {{ $t("items.attachments") }} </template>
        <div class="border-t px-4 py-2">
          <ItemAttachmentsList
            v-if="nonPhotoAttachments.attachments.length > 0"
            :attachments="nonPhotoAttachments.attachments"
            :item-id="location.id"
          />
          <ItemAttachmentsList
            v-if="nonPhotoAttachments.warranty.length > 0"
            :attachments="nonPhotoAttachments.warranty"
            :item-id="location.id"
          />
          <ItemAttachmentsList
            v-if="nonPhotoAttachments.manuals.length > 0"
            :attachments="nonPhotoAttachments.manuals"
            :item-id="location.id"
          />
          <ItemAttachmentsList
            v-if="nonPhotoAttachments.receipts.length > 0"
            :attachments="nonPhotoAttachments.receipts"
            :item-id="location.id"
          />
        </div>
      </BaseCard>

      <!-- Boxes and other containers -->
      <section v-for="group in containerGroups" :key="group.type.id" class="mt-6">
        <BaseSectionHeader>
          <span class="flex items-center gap-2">
            {{ group.type.name }}
            <Badge>{{ group.containers.length }}</Badge>
          </span>
        </BaseSectionHeader>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
          <LocationContainerCard
            v-for="container in group.containers"
            :key="container.id"
            :container="container"
            :contents="contentsOf(container.id)"
          />
        </div>
      </section>

      <!-- Items in this location -->
      <section v-if="location && items">
        <ItemViewSelectable
          :items="items"
          :title="containerGroups.length > 0 ? $t('locations.loose_items') : undefined"
          @refresh="refreshContents"
        />
      </section>

      <!-- Child locations -->
      <section v-if="childLocations.length > 0" class="mt-6">
        <BaseSectionHeader class="mb-5"> {{ $t("locations.child_locations") }} </BaseSectionHeader>
        <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
          <LocationCard v-for="child in childLocations" :key="child.id" :location="child" />
        </div>
      </section>
    </div>
  </div>
</template>
