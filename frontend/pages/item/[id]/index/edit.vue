<!-- eslint-disable @typescript-eslint/no-explicit-any -->
<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import { toast } from "@/components/ui/sonner";
  import type { ItemAttachment, EntityFieldData, EntityOut, EntityUpdate } from "~~/lib/api/types/data-contracts";
  import { AttachmentTypes } from "~~/lib/api/types/non-generated";
  import { useTagStore } from "~/stores/tags";
  import MdiLoading from "~icons/mdi/loading";
  import MdiDelete from "~icons/mdi/delete";
  import MdiPencil from "~icons/mdi/pencil";
  import MdiContentSaveOutline from "~icons/mdi/content-save-outline";
  import MdiImageOutline from "~icons/mdi/image-outline";
  import MdiOpenInNew from "~icons/mdi/open-in-new";
  import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
  import { Button } from "@/components/ui/button";
  import { useDialog } from "@/components/ui/dialog-provider";
  import { Checkbox } from "@/components/ui/checkbox";
  import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
  import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
  import { Switch } from "@/components/ui/switch";
  import { Label } from "@/components/ui/label";
  import { DialogID } from "~/components/ui/dialog-provider/utils";
  import FormTextField from "~/components/Form/TextField.vue";
  import MarkdownEditor from "~/components/Form/MarkdownEditor.vue";
  import FieldList from "~/components/Item/FieldList.vue";
  import {
    hasValues,
    otherFields,
    productFields,
    purchaseFields,
    soldFields,
    warrantyFields,
  } from "~~/lib/item-fields";
  import LocationSelector from "~/components/Location/Selector.vue";
  import ItemStockFields from "~/components/Item/StockFields.vue";
  import ItemSelector from "~/components/Item/Selector.vue";
  import TagSelector from "~/components/Tag/Selector.vue";
  import BaseCard from "@/components/Base/Card.vue";
  import { Card } from "~/components/ui/card";
  import DropZone from "~/components/global/DropZone.vue";
  import PasteImageButton from "~/components/Form/PasteImageButton.vue";
  import EntitySelector from "~/components/Entity/Selector.vue";
  import { useEntityTypeStore } from "~/stores/entityTypes";

  const { t } = useI18n();

  const { openDialog, closeDialog } = useDialog();

  definePageMeta({
    middleware: ["auth"],
  });

  const route = useRoute();
  const api = useUserApi();

  const entityTypeStore = useEntityTypeStore();

  const itemId = computed<string>(() => route.params.id as string);

  const tagStore = useTagStore();
  const tags = computed(() => tagStore.tags);

  const {
    data: nullableItem,
    refresh,
    pending: requestPending,
  } = useAsyncData(async () => {
    const { data, error } = await api.items.get(itemId.value);
    if (error) {
      toast.error(t("items.toast.failed_load_item"));
      navigateTo("/home");
      return;
    }

    if (data.parent && data.parent.entityType && !data.parent.entityType.isLocation) {
      parent.value = data.parent;
    }

    // The "Location" selector shows the resolved location (nearest ancestor
    // that is a location-type entity), not the direct parent — when the item
    // sits inside another item, the parent is shown in "Parent Item" and the
    // location stays e.g. "Attic" (#1589).
    location.value = data.location ?? (data.parent?.entityType?.isLocation ? data.parent : null);
    // locationId is only set when the item has its own location, so it tells us
    // whether to keep sending it back or let the item follow its parent (#1688).
    locationExplicit.value = !!data.locationId;

    return data;
  });

  const item = ref<EntityOut & { tagIds: string[] }>(null as never);

  watchEffect(() => {
    if (nullableItem.value) {
      item.value = {
        ...nullableItem.value,
        tagIds: nullableItem.value.tags.map(l => l.id) ?? [],
      };
    }
  });

  onMounted(() => {
    refresh();
  });

  const saving = ref(false);

  async function saveItem(redirect: boolean) {
    if (!location.value?.id && !parent.value?.id) {
      toast.error(t("items.toast.failed_save_no_location"));
      return;
    }

    saving.value = true;
    const isConvertingToLocation = item.value.entityType?.isLocation;
    if (isConvertingToLocation) {
      const { isCanceled } = await confirm.open(t("items.edit.change_entity_type_confirm"));
      if (isCanceled) {
        saving.value = false;
        return;
      }
    }

    const payload: EntityUpdate = {
      ...item.value,
      // A selected parent item is the entity's real parent; otherwise the
      // item hangs directly off the chosen location.
      parentId: parent.value?.id || location.value?.id || null,
      // Only when it's inside another item and the user picked a location —
      // echoing back an inherited one would pin it (#1688).
      locationId: parent.value?.id && locationExplicit.value ? location.value?.id || null : null,
      tagIds: item.value.tagIds,
      assetId: item.value.assetId,
      // An emptied number field holds an empty string.
      purchasePrice: item.value.purchasePrice || 0,
      soldPrice: item.value.soldPrice || 0,
      quantity: item.value.quantity || 0,
      stockMin: item.value.stockMin || 0,
      stockTarget: item.value.stockTarget || 0,
      // Date-only fields stay as YYYY-MM-DD strings — see types.Date on the
      // backend. The form/picker hold strings; sending the spread above is
      // sufficient.
      syncChildEntityLocations: item.value.syncChildEntityLocations,
      entityTypeId: item.value.entityType!.id,
    };

    const { error } = await api.items.update(itemId.value, payload);

    saving.value = false;

    if (error) {
      toast.error(t("items.toast.failed_save"));
      return;
    }

    toast.success(t("items.toast.item_saved"));
    if (isConvertingToLocation) {
      navigateTo("/location/" + itemId.value);
    } else if (redirect) {
      navigateTo("/item/" + itemId.value);
    }
  }

  const canNotifyWarrantyExpiration = computed(
    () => !!item.value && !item.value.lifetimeWarranty && !!item.value.warrantyExpires
  );

  watchEffect(() => {
    if (!item.value) {
      return;
    }

    if (!canNotifyWarrantyExpiration.value && item.value.notifyWarrantyExpiration) {
      item.value.notifyWarrantyExpiration = false;
    }
  });

  // Rarer things are folded up unless they hold something.
  const sections = computed(() => [
    { title: "items.edit.section_product", fields: productFields },
    { title: "items.purchase_details", fields: purchaseFields },
    {
      title: "items.warranty_details",
      fields: warrantyFields.filter(
        field => field.ref !== "notifyWarrantyExpiration" || canNotifyWarrantyExpiration.value
      ),
    },
    { title: "items.sold_details", fields: soldFields },
  ]);

  // - Attachments
  const attDropZone = ref<HTMLDivElement>();
  const { isOverDropZone: attDropZoneActive } = useDropZone(attDropZone);

  const refAttachmentInput = ref<HTMLInputElement>();

  function clickUpload() {
    if (!refAttachmentInput.value) {
      return;
    }
    refAttachmentInput.value.click();
  }

  function uploadImage(e: Event) {
    const files = (e.target as HTMLInputElement).files;
    if (!files || !files.item(0)) {
      return;
    }

    const first = files.item(0);
    if (!first) {
      return;
    }

    uploadAttachment([first], null);
  }

  const dropPhoto = (files: File[] | null) => uploadAttachment(files, AttachmentTypes.Photo);
  const dropAttachment = (files: File[] | null) => uploadAttachment(files, AttachmentTypes.Attachment);
  const dropWarranty = (files: File[] | null) => uploadAttachment(files, AttachmentTypes.Warranty);

  async function pastePhotos(files: File[]) {
    for (const file of files) {
      await uploadAttachment([file], AttachmentTypes.Photo);
    }
  }

  usePasteImage(pastePhotos);

  const dropManual = (files: File[] | null) => uploadAttachment(files, AttachmentTypes.Manual);
  const dropReceipt = (files: File[] | null) => uploadAttachment(files, AttachmentTypes.Receipt);

  function getDroppedURL(event: DragEvent): string {
    const dt = event.dataTransfer;
    if (!dt) return "";

    const mozUrl = dt.getData("text/x-moz-url").split("\n")[0]?.trim() || "";
    const uriList = dt
      .getData("text/uri-list")
      .split("\n")
      .find(u => u.trim() && !u.startsWith("#"))
      ?.trim();

    return (mozUrl || uriList || dt.getData("text/plain").trim()).trim();
  }

  function isValidHttpURL(value: string): boolean {
    try {
      const parsed = new URL(value);
      return parsed.protocol === "http:" || parsed.protocol === "https:";
    } catch {
      return false;
    }
  }

  function fallbackLinkTitle(value: string): string {
    try {
      const parsed = new URL(value);
      return parsed.hostname + parsed.pathname;
    } catch {
      return value;
    }
  }

  async function handleAttachmentCardDrop(event: DragEvent) {
    event.preventDefault();
    const dt = event.dataTransfer;
    if (!dt) return;

    if (dt.files && dt.files.length > 0) {
      return;
    }

    const droppedURL = getDroppedURL(event);
    if (!droppedURL) return;

    if (!isValidHttpURL(droppedURL)) {
      toast.error(t("items.toast.failed_upload_attachment"));
      return;
    }

    const targetEl = event.target as Element | null;
    const zoneEl = targetEl?.closest("[data-link-type]");
    const attachmentType = zoneEl?.getAttribute("data-link-type") || "attachment";

    const title = fallbackLinkTitle(droppedURL);
    const { data, error } = await api.items.attachments.addExternalLink(
      itemId.value,
      "link",
      droppedURL,
      title,
      attachmentType
    );

    if (error) {
      toast.error(t("items.toast.failed_upload_attachment"));
      return;
    }

    toast.success(t("items.toast.attachment_uploaded"));
    item.value.attachments = data.attachments;
  }

  async function uploadAttachment(files: File[] | null, type: AttachmentTypes | null) {
    if (!files || files.length === 0 || !files[0]) {
      return;
    }

    const { data, error, status } = await api.items.attachments.add(itemId.value, files[0], files[0].name, type);

    if (error) {
      toast.error(status === 413 ? t("items.toast.attachment_too_large") : t("items.toast.failed_upload_attachment"));
      return;
    }

    toast.success(t("items.toast.attachment_uploaded"));

    await saveItem(false);

    item.value.attachments = data.attachments;
  }

  const confirm = useConfirm();

  async function deleteAttachment(attachmentId: string) {
    const confirmed = await confirm.open(t("items.delete_attachment_confirm"));

    if (confirmed.isCanceled) {
      return;
    }

    const { error } = await api.items.attachments.delete(itemId.value, attachmentId);

    if (error) {
      toast.error(t("items.toast.failed_delete_attachment"));
      return;
    }

    toast.success(t("items.toast.attachment_deleted"));
    item.value.attachments = item.value.attachments.filter(a => a.id !== attachmentId);
  }

  const editState = reactive({
    loading: false,

    // Values
    obj: {},
    id: "",
    title: "",
    type: "",
    primary: false,
  });

  const attachmentOpts = Object.entries(AttachmentTypes).map(([key, value]) => ({
    text: key[0]!.toUpperCase() + key.slice(1),
    value,
  }));

  function openAttachmentEditDialog(attachment: ItemAttachment) {
    editState.id = attachment.id;
    editState.title = attachment.title;
    editState.type = attachment.type;
    editState.primary = attachment.primary;
    openDialog(DialogID.AttachmentEdit);

    editState.obj = attachmentOpts.find(o => o.value === attachment.type) || attachmentOpts[0]!;
  }

  async function updateAttachment() {
    editState.loading = true;
    const { error, data } = await api.items.attachments.update(itemId.value, editState.id, {
      title: editState.title,
      type: editState.type,
      primary: editState.primary,
    });

    if (error) {
      toast.error(t("items.toast.failed_delete_attachment"));
      return;
    }

    item.value.attachments = data.attachments;

    editState.loading = false;
    closeDialog(DialogID.AttachmentEdit);

    editState.id = "";
    editState.title = "";
    editState.type = "";

    toast.success(t("items.toast.attachment_updated"));
  }

  function addField() {
    item.value.fields.push({
      id: null,
      name: "Field Name",
      type: "text",
      textValue: "",
      numberValue: 0,
      booleanValue: false,
      timeValue: null,
    } as unknown as EntityFieldData);
  }

  const { query, results, isLoading, triggerSearch } = useItemSearch(api, { immediate: false });
  const parent = ref();
  // Resolved location shown in the "Location" selector. Kept separate from
  // `parent` (the "Parent Item" selector): when a parent item is chosen it
  // becomes the entity's real parent, while this stays the location the item
  // ultimately lives in (#1589).
  const location = ref();
  // True when `location` is the user's own choice, not inherited. Only explicit
  // choices are written back, so nested items follow their parent by default.
  const locationExplicit = ref(false);

  async function keyboardSave(e: KeyboardEvent) {
    // Cmd + S
    if (e.metaKey && e.key === "s") {
      e.preventDefault();
      await saveItem(!e.shiftKey);
    }

    // Ctrl + S
    if (e.ctrlKey && e.key === "s") {
      e.preventDefault();
      await saveItem(!e.shiftKey);
    }
  }

  async function maybeSyncWithParentLocation() {
    if (parent.value && parent.value.id) {
      const parentId = parent.value.id;
      const { data, error } = await api.items.get(parentId);

      // The parent was changed again while this one loaded; its own call wins.
      if (parent.value?.id !== parentId) {
        return;
      }

      if (error) {
        toast.error(t("items.toast.error_loading_parent_data"));
        return;
      }

      const parentLocation = data.location ?? (data.parent?.entityType?.isLocation ? data.parent : null);

      // A syncing parent clears its children's own locations whenever it is
      // saved, so an own location picked here wouldn't stick.
      if (data.syncChildEntityLocations) {
        location.value = parentLocation;
        locationExplicit.value = false;
        toast.info(t("items.toast.sync_child_location"));
        return;
      }

      // Show where it lands by default, i.e. the parent's location (#1589).
      // Leave a location the user picked alone — overwriting it here is what
      // made "child of X, stored in Y" impossible (#1688). Say so when the
      // location changes, so an accessory stored elsewhere isn't moved silently.
      if (!locationExplicit.value) {
        const previousId = location.value?.id;
        location.value = parentLocation;
        if (previousId && parentLocation && previousId !== parentLocation.id) {
          toast.info(t("items.toast.location_follows_parent", { location: parentLocation.name }));
        }
      }
    }
  }

  function onLocationChanged() {
    // Location says where the item is stored, not what it belongs to, so the
    // parent stays selected (#1688).
    locationExplicit.value = !!location.value?.id;
  }

  async function syncChildEntityLocations() {
    if (!location.value?.id && !parent.value?.id) {
      toast.error(t("items.toast.failed_save_no_location"));
      return;
    }

    const payload: EntityUpdate = {
      ...item.value,
      parentId: parent.value?.id || location.value?.id || null,
      locationId: parent.value?.id && locationExplicit.value ? location.value?.id || null : null,
      tagIds: item.value.tagIds,
      assetId: item.value.assetId,
      syncChildEntityLocations: item.value.syncChildEntityLocations,
    };

    const { error } = await api.items.update(itemId.value, payload);

    if (error) {
      toast.error(t("items.toast.failed_save"));
      return;
    }

    if (!item.value.syncChildEntityLocations) {
      toast.success(t("items.toast.child_items_location_no_longer_synced"));
    } else {
      toast.success(t("items.toast.child_items_location_synced"));
    }
  }

  onMounted(() => {
    window.addEventListener("keydown", keyboardSave);
  });

  onUnmounted(() => {
    window.removeEventListener("keydown", keyboardSave);
  });
</script>

<template>
  <div v-if="item" class="pb-8">
    <Dialog :dialog-id="DialogID.AttachmentEdit">
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{{ $t("items.edit.edit_attachment_dialog.title") }}</DialogTitle>
        </DialogHeader>

        <FormTextField v-model="editState.title" :label="$t('items.edit.edit_attachment_dialog.attachment_title')" />
        <div>
          <Label for="attachment-type"> {{ $t("items.edit.edit_attachment_dialog.attachment_type") }} </Label>
          <Select v-model:model-value="editState.type">
            <SelectTrigger id="attachment-type">
              <SelectValue :placeholder="$t('items.edit.edit_attachment_dialog.select_type')" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="opt in attachmentOpts" :key="opt.value" :value="opt.value">
                {{ opt.text }}
              </SelectItem>
            </SelectContent>
          </Select>
        </div>
        <div v-if="editState.type == 'photo'" class="mt-3 flex items-center gap-2">
          <Checkbox
            id="primary"
            v-model="editState.primary"
            :label="$t('items.edit.edit_attachment_dialog.primary_photo')"
          />
          <label class="cursor-pointer text-sm" for="primary">
            <span class="font-semibold">{{ $t("items.edit.edit_attachment_dialog.primary_photo") }}</span>
            {{ $t("items.edit.edit_attachment_dialog.primary_photo_sub") }}
          </label>
        </div>

        <DialogFooter>
          <Button :disabled="editState.loading" @click="updateAttachment">
            <MdiLoading v-if="editState.loading" class="animate-spin" />
            {{ $t("global.update") }}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <section class="relative">
      <div class="sticky top-[calc(var(--header-height)+0.25rem)] z-10 my-4 flex justify-end">
        <Button size="sm" :disabled="saving" @click="saveItem(true)">
          <MdiLoading v-if="saving" class="animate-spin" />
          <MdiContentSaveOutline v-else />
          {{ $t("global.save") }}
        </Button>
      </div>
      <div v-if="!requestPending" class="space-y-6">
        <BaseCard class="overflow-visible">
          <template #title> {{ $t("items.edit_details") }} </template>
          <div class="flex flex-col gap-5 border-t px-5 py-4">
            <div class="grid gap-4 md:grid-cols-2">
              <FormTextField v-model="item.name" :label="$t('items.name')" :max-length="255" :min-length="1" />
              <div class="flex flex-col gap-1">
                <LocationSelector
                  v-model="location"
                  :label="$t('items.location')"
                  @update:model-value="onLocationChanged()"
                />
                <p v-if="parent?.id && location?.id" class="px-1 text-xs text-muted-foreground">
                  {{ locationExplicit ? $t("items.location_hint_own") : $t("items.location_hint_inherited") }}
                </p>
              </div>
            </div>
            <ItemStockFields v-model="item" />
            <TagSelector v-model="item.tagIds" :tags="tags" />
            <MarkdownEditor v-model="item.description" :label="$t('items.description')" :max-length="1000" />
          </div>
        </BaseCard>

        <Card
          ref="attDropZone"
          class="overflow-visible shadow-xl"
          @dragover.prevent
          @drop.prevent="handleAttachmentCardDrop"
        >
          <div class="px-4 py-5 sm:px-6">
            <h3 class="text-lg font-medium leading-6">{{ $t("items.attachments") }}</h3>
            <p class="text-xs">{{ $t("items.changes_persisted_immediately") }}</p>
          </div>
          <div class="border-t p-4">
            <div v-if="attDropZoneActive" class="grid grid-cols-4 gap-4">
              <DropZone data-link-type="photo" @drop="dropPhoto"> {{ $t("items.photos") }} </DropZone>
              <DropZone data-link-type="warranty" @drop="dropWarranty"> {{ $t("items.warranty") }} </DropZone>
              <DropZone data-link-type="manual" @drop="dropManual"> {{ $t("items.manuals") }} </DropZone>
              <DropZone data-link-type="attachment" @drop="dropAttachment"> {{ $t("items.attachments") }} </DropZone>
              <DropZone data-link-type="receipt" @drop="dropReceipt"> {{ $t("items.receipts") }} </DropZone>
            </div>
            <div v-else class="flex flex-col items-center gap-2">
              <button
                data-link-type="attachment"
                class="grid h-24 w-full place-content-center border-2 border-dashed border-primary"
                @click="clickUpload"
              >
                <input ref="refAttachmentInput" hidden type="file" @change="uploadImage" />
                <p>{{ $t("items.drag_and_drop_or_paste") }}</p>
              </button>
              <PasteImageButton @paste="pastePhotos" />
            </div>
          </div>

          <div v-if="item.attachments.length > 0" class="border-t p-4">
            <ul role="list" class="divide-y rounded-md border">
              <li
                v-for="attachment in item.attachments"
                :key="attachment.id"
                class="grid grid-cols-6 justify-between py-3 pl-3 pr-4 text-sm"
              >
                <p class="col-span-4 my-auto">
                  {{ attachment.title }}
                </p>
                <p class="my-auto">
                  {{ $t(`items.${attachment.type}`) }}
                </p>
                <div class="flex justify-end gap-2">
                  <Tooltip v-if="attachment.type === 'photo'">
                    <TooltipTrigger as-child>
                      <Button
                        variant="outline"
                        size="icon"
                        @click="
                          openDialog(DialogID.ItemImage, {
                            params: {
                              type: 'attachment',
                              itemId: item.id,
                              attachmentId: attachment.id,
                              thumbnailId: attachment.thumbnail?.id,
                              mimeType: attachment.mimeType,
                            },
                            onClose: result => {
                              if (result?.action === 'delete') {
                                item.attachments = item.attachments.filter(a => a.id !== result.id);
                              }
                            },
                          })
                        "
                      >
                        <MdiImageOutline />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{{ $t("items.edit.view_image") }}</TooltipContent>
                  </Tooltip>
                  <Tooltip
                    v-if="
                      attachment.mimeType === 'link/url' ||
                      (attachment.path ?? '').startsWith('http://') ||
                      (attachment.path ?? '').startsWith('https://')
                    "
                  >
                    <TooltipTrigger as-child>
                      <Button variant="outline" size="icon" as-child>
                        <a
                          :href="attachment.path"
                          target="_blank"
                          rel="noopener noreferrer"
                          :aria-label="$t('items.edit.open_link')"
                        >
                          <MdiOpenInNew aria-hidden="true" />
                        </a>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>
                      {{ $t("components.item.attachments_list.open_new_tab") }}
                    </TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger as-child>
                      <Button
                        variant="destructive"
                        size="icon"
                        :aria-label="$t('global.delete')"
                        @click="deleteAttachment(attachment.id)"
                      >
                        <MdiDelete />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{{ $t("global.delete") }}</TooltipContent>
                  </Tooltip>
                  <Tooltip>
                    <TooltipTrigger as-child>
                      <Button size="icon" :aria-label="$t('global.edit')" @click="openAttachmentEditDialog(attachment)">
                        <MdiPencil />
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent>{{ $t("global.edit") }}</TooltipContent>
                  </Tooltip>
                </div>
              </li>
            </ul>
          </div>
        </Card>

        <BaseCard
          v-for="section in sections"
          :key="section.title"
          class="overflow-visible"
          collapsable
          :start-collapsed="!hasValues(item, section.fields)"
        >
          <template #title> {{ $t(section.title) }} </template>
          <FieldList v-model="item" :fields="section.fields" />
        </BaseCard>

        <BaseCard collapsable :start-collapsed="item.fields.length === 0">
          <template #title> {{ $t("items.custom_fields") }} </template>
          <div class="space-y-4 divide-y border-t px-5">
            <div
              v-for="(field, idx) in item.fields"
              :key="`field-${idx}`"
              class="grid grid-cols-2 gap-2 pt-4 md:grid-cols-4"
            >
              <!-- <FormSelect v-model:value="field.type" label="Field Type" :items="fieldTypes" value-key="value" /> -->
              <FormTextField v-model="field.name" :label="$t('global.name')" />
              <div class="col-span-3 flex items-end">
                <FormTextField v-model="field.textValue" :label="$t('global.value')" :max-length="500" />
                <Tooltip>
                  <TooltipTrigger as-child>
                    <Button
                      size="icon"
                      variant="destructive"
                      class="ml-2"
                      :aria-label="$t('global.remove')"
                      @click="item.fields.splice(idx, 1)"
                    >
                      <MdiDelete />
                    </Button>
                  </TooltipTrigger>
                  <TooltipContent>{{ $t("global.delete") }}</TooltipContent>
                </Tooltip>
              </div>
            </div>
          </div>
          <div class="mt-4 flex justify-end px-5 pb-4">
            <Button size="sm" @click="addField"> {{ $t("global.add") }} </Button>
          </div>
        </BaseCard>

        <BaseCard
          class="overflow-visible"
          collapsable
          :start-collapsed="!parent?.id && !item.syncChildEntityLocations && !hasValues(item, otherFields)"
        >
          <template #title> {{ $t("items.edit.section_other") }} </template>
          <div class="grid gap-4 border-t px-5 py-4 md:grid-cols-2">
            <ItemSelector
              v-model="parent"
              v-model:search="query"
              :items="results"
              item-text="name"
              :label="$t('items.parent_item')"
              :no-results-text="$t('components.entity.create_modal.item_selector_no_results_text')"
              :exclude-items="[item]"
              :is-loading="isLoading"
              :trigger-search="triggerSearch"
              @update:model-value="maybeSyncWithParentLocation()"
            />
            <div class="flex flex-col gap-1">
              <Label class="px-1">{{ $t("global.entity_type") }}</Label>
              <EntitySelector
                :entity-types="entityTypeStore.allTypes"
                :selected-entity-type="item.entityType?.id"
                @entity-type-changed="id => (item.entityType = entityTypeStore.findById(id))"
              />
            </div>
            <div class="flex items-center gap-3 md:col-span-2">
              <Switch
                id="sync-child-locations"
                v-model="item.syncChildEntityLocations"
                @update:model-value="syncChildEntityLocations()"
              />
              <Label for="sync-child-locations">{{ $t("items.sync_child_locations") }}</Label>
            </div>
          </div>
          <FieldList v-model="item" :fields="otherFields" />
        </BaseCard>
      </div>
    </section>
  </div>
</template>
