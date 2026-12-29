<template>
  <BaseModal :dialog-id="DialogID.CreateEntity" hide-footer :content-class="hasRecent ? 'max-w-4xl' : 'max-w-xl'">
    <template #title>{{ title }}</template>
    <template v-if="!isLocation" #header-actions>
      <div class="flex gap-2">
        <ButtonGroup>
          <Button
            variant="outline"
            :disabled="loading"
            data-pos="start"
            :title="$t('components.entity.create_modal.product_tooltip_scan_barcode')"
            @click="openQrScannerPage()"
          >
            <MdiBarcodeScan class="size-5" aria-hidden="true" />
            {{ $t("capture.barcode") }}
          </Button>
          <Button
            variant="outline"
            :disabled="loading"
            size="icon"
            data-pos="end"
            :aria-label="$t('components.entity.create_modal.product_tooltip_input_barcode')"
            :title="$t('components.entity.create_modal.product_tooltip_input_barcode')"
            @click="openBarcodeDialog()"
          >
            <MdiKeyboard class="size-5" aria-hidden="true" />
          </Button>
        </ButtonGroup>
        <!-- Brings its own tooltip -->
        <TemplateSelector v-model="selectedTemplate" compact @template-selected="handleTemplateSelected" />
      </div>
    </template>

    <div class="grid min-w-0 items-start gap-6" :class="{ 'md:grid-cols-[minmax(0,1fr)_18rem]': hasRecent }">
      <form
        class="flex min-w-0 flex-col gap-4"
        @submit.prevent="create(isLocation)"
        @keydown.meta.enter.prevent="create()"
        @keydown.ctrl.enter.prevent="create()"
      >
        <TemplateApplied v-if="templateData" :template="templateData" @clear="clearTemplate" />

        <div class="flex items-end gap-3">
          <PhotoPicker :photos="form.photos" @selected="appendPhotos" />
          <div class="min-w-0 grow">
            <FormTextField
              v-model="form.name"
              :trigger-focus="focused"
              :autofocus="true"
              autocomplete="off"
              :label="$t('global.name')"
              :max-length="255"
              :aria-invalid="nameMissing"
              :aria-describedby="nameMissing ? 'capture-name-missing' : undefined"
            />
            <p v-if="nameMissing" id="capture-name-missing" class="mt-1 px-1 text-sm text-destructive" role="alert">
              {{ $t("capture.name_missing") }}
            </p>
          </div>
        </div>
        <PhotoStrip
          :photos="form.photos"
          @delete="deletePhotoAt"
          @rotate="rotatePhotoAt"
          @set-primary="setPrimaryPhotoAt"
        />
        <SimilarItems v-if="!isLocation" :name="form.name" :amount="amount" @added="startNext" />

        <ItemSelector
          v-if="subItemCreate"
          v-model="parent"
          v-model:search="query"
          :label="$t('components.entity.create_modal.parent_item')"
          :items="results"
          item-text="name"
          :no-results-text="$t('components.entity.create_modal.item_selector_no_results_text')"
          :is-loading="isLoading"
          :trigger-search="triggerSearch"
        />
        <div>
          <LocationSelector v-model="form.location" :label="isLocation ? undefined : $t('items.location')" />
          <p v-if="isLastLocation" class="mt-1 px-1 text-sm text-muted-foreground">{{ $t("capture.last_location") }}</p>
        </div>

        <EntityStockChooser v-if="!isLocation" v-model="form.stock" />

        <div class="border-t pt-2">
          <button
            type="button"
            class="flex min-h-10 w-full items-center gap-2 rounded-md px-1 text-left text-sm font-medium"
            :aria-expanded="showMore"
            aria-controls="capture-more"
            @click="showMore = !showMore"
          >
            <MdiChevronDown
              class="size-5 shrink-0 transition-transform"
              :class="{ '-rotate-90': !showMore }"
              aria-hidden="true"
            />
            <span class="shrink-0">{{ $t("capture.more") }}</span>
            <span v-if="!showMore" class="truncate font-normal text-muted-foreground">{{ moreSummary }}</span>
          </button>
          <div v-if="showMore" id="capture-more" class="flex flex-col gap-4 pt-2">
            <TagSelector v-model="form.tags" :tags="tags ?? []" />
            <FormTextArea v-model="form.description" :label="$t('items.description')" :max-length="1000" />
            <template v-if="!isLocation">
              <div class="grid gap-4 sm:grid-cols-2">
                <FormTextField v-model="form.manufacturer" :label="$t('items.manufacturer')" :max-length="255" />
                <FormTextField v-model="form.modelNumber" :label="$t('items.model_number')" :max-length="255" />
                <FormTextField v-model="form.purchaseFrom" :label="$t('items.purchased_from')" :max-length="255" />
                <FormTextField
                  v-model.number="form.purchasePrice"
                  type="number"
                  inputmode="decimal"
                  step="any"
                  :min="0"
                  :label="$t('items.purchase_price')"
                />
                <FormDatePicker v-model="form.purchaseDate" :label="$t('items.purchase_date')" />
                <FormDatePicker v-model="form.warrantyExpires" :label="$t('items.warranty_expires')" />
              </div>
            </template>
            <div v-if="selectableTypes.length > 1" class="flex flex-col gap-1.5">
              <span class="px-1 text-sm font-medium">{{ $t("global.entity_type") }}</span>
              <EntitySelector
                :selected-entity-type="selectedEntityType?.id"
                :entity-types="selectableTypes"
                @entity-type-changed="onEntityTypeChanged"
              />
            </div>
          </div>
        </div>

        <!-- On a phone always in reach, however long the form is. -->
        <div class="flex flex-wrap gap-2 max-md:sticky max-md:-bottom-2 max-md:z-10 max-md:bg-background max-md:py-3">
          <Button type="submit" class="grow sm:grow-0" :disabled="loading || preparingForm">
            <MdiLoading v-if="loading" class="animate-spin" aria-hidden="true" />
            {{ $t(isLocation ? "global.save" : "capture.save_and_next") }}
          </Button>
          <Button type="button" variant="outline" :disabled="loading || preparingForm" @click="create(!isLocation)">
            {{ $t(isLocation ? "capture.save_and_next" : "global.save") }}
          </Button>
        </div>
      </form>

      <EntityRecentCaptures v-if="hasRecent" @leave="closeDialog(DialogID.CreateEntity)" />
    </div>
  </BaseModal>
</template>

<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import { DialogID } from "@/components/ui/dialog-provider/utils";
  import { toast } from "@/components/ui/sonner";
  import { Button, ButtonGroup } from "~/components/ui/button";
  import BaseModal from "@/components/App/CreateModal.vue";
  import type {
    EntityCreate,
    EntityFieldData,
    EntityTemplateOut,
    EntityTemplateSummary,
    EntityOut,
    EntitySummary,
    EntityTypeSummary,
  } from "~~/lib/api/types/data-contracts";
  import { useTagStore } from "~/stores/tags";
  import { useLocationStore } from "~~/stores/locations";
  import MdiBarcodeScan from "~icons/mdi/barcode-scan";
  import MdiChevronDown from "~icons/mdi/chevron-down";
  import MdiKeyboard from "~icons/mdi/keyboard-outline";
  import MdiLoading from "~icons/mdi/loading";
  import { AttachmentTypes } from "~~/lib/api/types/non-generated";
  import { useDialog, useDialogHotkey } from "~/components/ui/dialog-provider";
  import TagSelector from "~/components/Tag/Selector.vue";
  import ItemSelector from "~/components/Item/Selector.vue";
  import TemplateSelector from "~/components/Template/Selector.vue";
  import LocationSelector from "~/components/Location/Selector.vue";
  import FormTextField from "~/components/Form/TextField.vue";
  import FormTextArea from "~/components/Form/TextArea.vue";
  import PhotoPicker from "~/components/Form/PhotoPicker.vue";
  import PhotoStrip from "~/components/Form/PhotoStrip.vue";
  import FormDatePicker from "~/components/Form/DatePicker.vue";
  import EntityRecentCaptures from "~/components/Entity/RecentCaptures.vue";
  import EntityStockChooser from "~/components/Entity/StockChooser.vue";
  import SimilarItems from "~/components/Entity/SimilarItems.vue";
  import TemplateApplied from "~/components/Template/Applied.vue";
  import { newStock, stockToCreate } from "~~/lib/capture";
  import { STOCK_LEVELS } from "~~/lib/stock";
  import {
    deletePhoto,
    dataURLtoFile,
    rotatePhotoPreview,
    setPrimaryPhoto,
    type PhotoPreview,
  } from "~/components/Form/photo-uploader";
  import { useEntityTypeStore } from "~~/stores/entityTypes";
  import EntitySelector from "~/components/Entity/Selector.vue";

  const { t } = useI18n();
  const { activeDialog, openDialog, closeDialog, registerOpenDialogCallback } = useDialog();

  useDialogHotkey(DialogID.CreateEntity, { code: "Digit1", shift: true }, () => ({
    baseType: "item",
  }));
  useDialogHotkey(DialogID.CreateEntity, { code: "Digit2", shift: true }, () => ({
    baseType: "location",
  }));

  const entityTypeStore = useEntityTypeStore();

  const api = useUserApi();

  const locationsStore = useLocationStore();
  const locations = computed(() => locationsStore.allLocations);

  const tagStore = useTagStore();
  const tags = computed(() => tagStore.tags);

  const route = useRoute();

  const parent = ref();
  const { query, results, isLoading, triggerSearch } = useItemSearch(api, { immediate: false });
  const subItemCreate = ref();

  const tagId = computed(() => {
    if (route.fullPath.includes("/tag/")) {
      return route.params.id;
    }
    return null;
  });

  const locationId = computed(() => {
    if (route.fullPath.includes("/location/")) {
      return route.params.id;
    }
    return null;
  });

  const itemId = computed(() => {
    if (route.fullPath.includes("/item/")) {
      return route.params.id;
    }
    return null;
  });

  // Opening a new dialog invalidates earlier work, even before a template
  // request starts. Within one dialog, the newest template choice wins.
  let dialogGeneration = 0;
  let templateRequestGeneration = 0;
  const templateLoading = ref(false);
  const initializingParent = ref(false);

  function invalidateTemplateRequest() {
    templateRequestGeneration++;
    templateLoading.value = false;
  }

  watch(
    activeDialog,
    dialog => {
      if (dialog !== DialogID.CreateEntity) {
        dialogGeneration++;
        invalidateTemplateRequest();
        initializingParent.value = false;
      }
    },
    { flush: "sync" }
  );

  async function fetchTemplate(templateId: string) {
    const request = ++templateRequestGeneration;
    templateLoading.value = true;
    try {
      const result = await api.templates.get(templateId);
      return request === templateRequestGeneration ? result : null;
    } catch (error) {
      if (request !== templateRequestGeneration) return null;
      console.error("Template fetch error:", error);
      return { data: null, error: true };
    } finally {
      if (request === templateRequestGeneration) templateLoading.value = false;
    }
  }

  // Entity type selection
  const entityTypes = computed(() => entityTypeStore.allTypes);
  const selectedEntityType = ref<EntityTypeSummary | null>(null);
  const isLocation = computed(() => !!selectedEntityType.value?.isLocation);
  const selectableTypes = computed(() =>
    subItemCreate.value ? entityTypes.value.filter(type => !type.isLocation) : entityTypes.value
  );
  const title = computed(() =>
    isLocation.value
      ? t("capture.title_location", { type: t(selectedEntityType.value!.name) })
      : t("capture.title_item")
  );

  async function onEntityTypeChanged(typeId: string) {
    const et = entityTypes.value.find(t => t.id === typeId);
    selectedEntityType.value = et || null;

    // A template the user picked explicitly takes precedence over the entity
    // type's default template, so don't overwrite it when the type changes.
    // (Locations don't use templates, so they still clear it below.)
    if (templateUserSelected.value && !et?.isLocation) {
      return;
    }

    // If the selected type has a default template and is not a location, auto-apply it
    if (et?.isLocation || !et?.defaultTemplateId || !et.defaultTemplate) {
      clearTemplate();
    } else {
      resetTemplateSelection();
      const result = await fetchTemplate(et.defaultTemplateId);
      if (result && !result.error && result.data) {
        const { data } = result;
        selectedTemplate.value = {
          id: data.id,
          name: data.name,
          description: data.description,
        } as EntityTemplateSummary;
        templateData.value = data;
        form.stock = newStock(data.defaultQuantity);
        if (!importedProduct && data.defaultName) form.name = data.defaultName;
        if (!importedProduct && data.defaultDescription) form.description = data.defaultDescription;
        if (data.defaultLocation) {
          const found = locations.value.find(l => l.id === data.defaultLocation!.id);
          if (found) form.location = found;
        }
        if (data.defaultTags && data.defaultTags.length > 0) {
          form.tags = data.defaultTags.map(l => l.id);
        }
        toast.success(t("components.template.toast.applied", { name: data.name }));
      }
    }
  }

  const LAST_TEMPLATE_KEY = "homebox:lastUsedTemplate";

  const loading = ref(false);
  const focused = ref(false);
  const selectedTemplate = ref<EntityTemplateSummary | null>(null);
  const templateData = ref<EntityTemplateOut | null>(null);
  // Tracks whether the current template was chosen explicitly by the user (vs.
  // auto-applied from an entity type's default template). User selections win.
  const templateUserSelected = ref(false);
  let importedProduct = false;
  type CreatePhoto = PhotoPreview & { barcodeCover?: true };
  const form = reactive({
    location: null as EntitySummary | null,
    parentId: null,
    name: "",
    stock: newStock(),
    description: "",
    // Populated by the barcode product-import flow; passed through on create (#1578).
    manufacturer: "",
    modelNumber: "",
    purchaseFrom: "",
    purchasePrice: "" as number | "",
    purchaseDate: "",
    warrantyExpires: "",
    fields: [] as EntityFieldData[],
    tags: [] as string[],
    photos: [] as CreatePhoto[],
  });

  // The place of the item before is a good guess for the next one.
  const LAST_LOCATION_KEY = "homebox:lastUsedLocation";
  const lastLocationId = ref<string | null>(null);
  const isLastLocation = computed(
    () => !isLocation.value && !!lastLocationId.value && form.location?.id === lastLocationId.value
  );

  const { captures, dropOld: dropOldCaptures, add: addCapture } = useRecentCaptures();
  const hasRecent = computed(() => !isLocation.value && captures.value.length > 0);
  const { whereIs } = usePlaces();

  const amount = computed(() => (form.stock.mode === "count" ? Math.max(1, form.stock.quantity || 1) : 1));
  const nameMissing = ref(false);
  watch(
    () => form.name,
    () => (nameMissing.value = false)
  );

  const showMore = ref(false);
  const moreSummary = computed(() => {
    const named = tags.value.filter(tag => form.tags.includes(tag.id)).map(tag => tag.name);
    return named.length > 0
      ? named.join(", ")
      : t(isLocation.value ? "capture.more_location_hint" : "capture.more_hint");
  });

  async function handleTemplateSelected(template: EntityTemplateSummary | null) {
    if (!template) {
      clearTemplate();
      return;
    }

    templateData.value = null;
    templateUserSelected.value = true;

    const result = await fetchTemplate(template.id);
    if (!result) return;
    if (result.error || !result.data) {
      resetTemplateSelection();
      toast.error(t("components.template.toast.load_failed"));
      return;
    }

    // Store template data for display and item creation.
    const { data } = result;
    templateData.value = data;

    // Pre-fill form with template defaults
    form.stock = newStock(data.defaultQuantity);
    if (!importedProduct && data.defaultName) {
      form.name = data.defaultName;
    }
    if (!importedProduct && data.defaultDescription) {
      form.description = data.defaultDescription;
    }
    // Pre-fill location if template has one and current form doesn't
    if (data.defaultLocation && !form.location?.id) {
      const found = locations.value.find(l => l.id === data.defaultLocation!.id);
      if (found) {
        form.location = found;
      }
    }
    // Pre-fill tags from template
    if (data.defaultTags && data.defaultTags.length > 0) {
      form.tags = data.defaultTags.map(l => l.id);
    }

    // Save template ID to localStorage for persistence
    localStorage.setItem(LAST_TEMPLATE_KEY, template.id);

    toast.success(t("components.template.toast.applied", { name: data.name }));
  }

  async function restoreLastTemplate() {
    const lastTemplateId = localStorage.getItem(LAST_TEMPLATE_KEY);
    if (!lastTemplateId) return;

    // Load the template details
    const result = await fetchTemplate(lastTemplateId);
    if (!result) return;
    if (result.error || !result.data) {
      // Template might have been deleted, clear the stored ID
      localStorage.removeItem(LAST_TEMPLATE_KEY);
      return;
    }

    // Set the template. A restored template reflects the user's last explicit
    // choice, so treat it as user-selected for override purposes.
    const { data } = result;
    selectedTemplate.value = { id: data.id, name: data.name, description: data.description } as EntityTemplateSummary;
    templateData.value = data;
    templateUserSelected.value = true;
    form.stock = newStock(data.defaultQuantity);
    if (data.defaultName) {
      form.name = data.defaultName;
    }
    if (data.defaultDescription) {
      form.description = data.defaultDescription;
    }
    // Pre-fill location if template has one
    if (data.defaultLocation) {
      const found = locations.value.find(l => l.id === data.defaultLocation!.id);
      if (found) {
        form.location = found;
      }
    }
    // Pre-fill tags from template
    if (data.defaultTags && data.defaultTags.length > 0) {
      form.tags = data.defaultTags.map(l => l.id);
    }
  }

  function resetTemplateSelection() {
    invalidateTemplateRequest();
    selectedTemplate.value = null;
    templateData.value = null;
    templateUserSelected.value = false;
    form.stock = newStock();
  }

  function clearTemplate() {
    resetTemplateSelection();
    localStorage.removeItem(LAST_TEMPLATE_KEY);
  }

  // The location belongs to a particular parent. Until the current parent's
  // lookup settles, comparing against the previous parent can drop an override.
  const inheritedLocation = ref<{ parentId: string; locationId: string | null } | null>(null);
  const preparingForm = computed(
    () =>
      templateLoading.value ||
      initializingParent.value ||
      (!!form.parentId && !selectedEntityType.value?.isLocation && inheritedLocation.value?.parentId !== form.parentId)
  );

  function resolveInheritedLocation(entity: EntityOut | EntitySummary | null | undefined): string | null {
    if (!entity) return null;
    const resolved = (entity as EntityOut).location?.id;
    if (resolved) return resolved;
    return entity.parent?.entityType?.isLocation ? entity.parent.id : null;
  }

  function resolveChildInheritedLocation(parent: EntitySummary, details?: EntityOut | null): string | null {
    const entity = details ?? parent;
    if (entity.entityType?.isLocation) return entity.id;
    if (entity.parent?.entityType?.isLocation) return entity.parent.id;
    // Children inherit from a location ancestor, not the parent's own override.
    return details?.locationId ? null : (details?.location?.id ?? null);
  }

  const resolvedParent = ref<EntityOut | null>(null);
  let parentLookup = 0;

  watch(
    parent,
    async newParent => {
      const parentId = subItemCreate.value ? newParent?.id : null;
      form.parentId = parentId || null;

      const lookup = ++parentLookup;
      const dialog = dialogGeneration;

      if (!parentId) {
        inheritedLocation.value = null;
        return;
      }

      if (resolvedParent.value?.id === parentId) {
        inheritedLocation.value = {
          parentId,
          locationId: resolveChildInheritedLocation(newParent, resolvedParent.value),
        };
        return;
      }

      inheritedLocation.value = null;
      const result = await api.items.get(parentId).catch(error => ({ data: null, error }));
      if (lookup !== parentLookup || dialog !== dialogGeneration) return;

      const data = result.error ? null : result.data;
      if (data) {
        resolvedParent.value = data;
      } else {
        console.error("Parent item fetch error:", result.error);
      }
      // On a failed lookup, use only facts about this parent. With no known
      // inherited location, submission keeps the explicitly selected location.
      inheritedLocation.value = { parentId, locationId: resolveChildInheritedLocation(newParent, data) };
    },
    { immediate: true, flush: "sync" }
  );

  async function focusName() {
    focused.value = false;
    await nextTick();
    focused.value = true;
  }

  function appendPhotos(photos: CreatePhoto[]) {
    form.photos.push(...photos);
  }

  function deletePhotoAt(index: number) {
    form.photos = deletePhoto(form.photos, index);
  }

  function setPrimaryPhotoAt(index: number) {
    form.photos = setPrimaryPhoto(form.photos, index);
  }

  async function rotatePhotoAt(index: number) {
    const photo = form.photos[index];
    if (!photo) return;

    try {
      const rotated = await rotatePhotoPreview(photo);
      if (form.photos[index] === photo) form.photos[index] = rotated;
    } catch (error) {
      toast.error(t("components.entity.create_modal.toast.rotate_process_failed"));
      console.error(error);
    }
  }

  onMounted(() => {
    const cleanup = registerOpenDialogCallback(DialogID.CreateEntity, async params => {
      const dialog = ++dialogGeneration;
      resetTemplateSelection();
      const openingTemplateRequest = templateRequestGeneration;
      initializingParent.value = false;
      subItemCreate.value = false;
      let parentItemLocationId = null;
      parent.value = {};
      resolvedParent.value = null;
      form.parentId = null;
      // These values belong to the previous dialog invocation and must never
      // leak into a regular create or a later barcode import.
      form.fields = [];
      form.manufacturer = "";
      form.modelNumber = "";
      if (importedProduct) {
        form.name = "";
        form.description = "";
        form.tags = [];
      }
      importedProduct = params.baseType === "item" && !!params.product;
      const oldCover = form.photos.findIndex(photo => photo.barcodeCover);
      if (oldCover !== -1) deletePhotoAt(oldCover);

      try {
        await entityTypeStore.ensureFetched();
      } catch (error) {
        console.error("Entity types fetch error:", error);
      }
      if (dialog !== dialogGeneration) return;

      if (params.baseType === "item") {
        selectedEntityType.value = entityTypeStore.defaultItemType;

        subItemCreate.value = params.subItem;

        if (subItemCreate.value && itemId.value) {
          const itemIdRead = typeof itemId.value === "string" ? (itemId.value as string) : itemId.value[0]!;
          initializingParent.value = true;
          const result = await api.items.get(itemIdRead).catch(error => {
            if (dialog === dialogGeneration) console.error("Parent item fetch error:", error);
            return null;
          });
          if (dialog !== dialogGeneration) return;
          initializingParent.value = false;
          if (!result || result.error || !result.data) {
            toast.error(t("components.entity.create_modal.toast.failed_load_parent"));
            return;
          }

          // Do not replace a parent already chosen while the default was loading.
          if (!parent.value?.id) {
            const { data } = result;
            resolvedParent.value = data;
            parent.value = data;
            parentItemLocationId = resolveInheritedLocation(data);
          }
        }

        if (params.product) {
          form.name = params.product.item.name;
          form.description = params.product.item.description;
          // Carry the looked-up identifications into the create payload so the
          // created item isn't missing manufacturer/model (#1578).
          form.manufacturer = params.product.manufacturer ?? "";
          form.modelNumber = params.product.modelNumber ?? "";
          form.fields = params.product.fields ?? [];

          if (params.product.imageBase64) {
            appendPhotos([
              {
                photoName: "product_view.jpg",
                barcodeCover: true,
                fileBase64: params.product.imageBase64,
                primary: form.photos.length === 0,
                file: dataURLtoFile(params.product.imageBase64, "product_view.jpg"),
              },
            ]);
          }
        } else if (openingTemplateRequest === templateRequestGeneration) {
          // A saved template must not override a newer deliberate choice.
          const restoring = restoreLastTemplate();
          const restoreRequest = templateRequestGeneration;
          await restoring;
          if (dialog !== dialogGeneration || restoreRequest !== templateRequestGeneration) return;
        }
      } else {
        selectedEntityType.value =
          entityTypes.value.find(t => t.isLocation && t.id === params.entityTypeId) ||
          entityTypeStore.defaultLocationType;
      }

      dropOldCaptures();
      nameMissing.value = false;
      lastLocationId.value = null;

      const locId = (params.baseType === "item" && params.locationId) || locationId.value || parentItemLocationId;

      if (locId) {
        const found = locations.value.find(l => l.id === locId);
        if (found) {
          form.location = found;
        }
      } else if (params.baseType === "item" && !templateData.value?.defaultLocation) {
        const last = locations.value.find(l => l.id === localStorage.getItem(LAST_LOCATION_KEY));
        if (last) {
          form.location = last;
          lastLocationId.value = last.id;
        }
      }

      if (tagId.value) {
        form.tags = tags.value.filter(l => l.id === tagId.value).map(l => l.id);
      }
    });

    onUnmounted(cleanup);
  });

  async function create(close = true) {
    if (preparingForm.value) return;

    // An empty entityTypeId serializes to "" and fails UUID unmarshalling on the
    // backend, so block creation up front rather than firing a doomed request.
    if (!selectedEntityType.value?.id) {
      toast.error(t("components.entity.create_modal.toast.please_select_entity_type"));
      return;
    }

    // Items must live somewhere, but a top-level location has no parent, so the
    // parent location selector is optional when creating a location.
    if (!selectedEntityType.value?.isLocation && !form.location?.id) {
      toast.error(t("components.entity.create_modal.toast.please_select_location"));
      return;
    }

    if (loading.value) {
      toast.error(
        t("components.entity.create_modal.toast.already_creating", {
          type: t(selectedEntityType.value ? selectedEntityType.value.name : "global.entity"),
        })
      );
      return;
    }

    if (!form.name.trim()) {
      nameMissing.value = true;
      void focusName();
      return;
    }

    loading.value = true;

    const dialog = dialogGeneration;
    const photos = [...form.photos];
    const createsLocation = isLocation.value;
    const chosenLocationId = form.location?.id || null;
    const parentId = form.parentId || chosenLocationId;
    // Keep an explicit override only when it differs from the parent's
    // inherited location, both with and without a template (#1688).
    const locationOverride =
      form.parentId && chosenLocationId !== inheritedLocation.value?.locationId ? chosenLocationId : null;

    const details = {
      ...stockToCreate(form.stock),
      purchaseFrom: form.purchaseFrom,
      purchasePrice: form.purchasePrice || 0,
      purchaseDate: form.purchaseDate || null,
      warrantyExpires: form.warrantyExpires || null,
    };

    let error, data;

    // If the selected entity type is a location, use the location creation endpoint
    if (createsLocation) {
      const result = await api.items.createLocation({
        name: form.name,
        description: form.description,
        parentId: form.location?.id || null,
        entityTypeId: selectedEntityType.value?.id || "",
        quantity: 1,
        tagIds: form.tags,
      });
      error = result.error;
      data = result.data;
    } else if (templateData.value) {
      // If a template is selected, use the template creation endpoint
      const templateRequest = {
        name: form.name,
        description: form.description,
        manufacturer: form.manufacturer,
        modelNumber: form.modelNumber,
        fields: form.fields,
        parentId: parentId as string,
        locationId: locationOverride,
        tagIds: form.tags,
        ...details,
        entityTypeId: selectedEntityType.value?.id || "",
      };

      const result = await api.templates.createItem(templateData.value.id, templateRequest);
      error = result.error;
      data = result.data;
    } else {
      const out: EntityCreate = {
        parentId,
        locationId: locationOverride,
        name: form.name,
        ...details,
        description: form.description,
        manufacturer: form.manufacturer,
        modelNumber: form.modelNumber,
        fields: form.fields,
        tagIds: form.tags,
        entityTypeId: selectedEntityType.value?.id || "",
      };

      const result = await api.items.create(out);
      error = result.error;
      data = result.data;
    }

    if (error) {
      loading.value = false;
      toast.error(
        t("components.entity.create_modal.toast.create_failed", {
          type: t(selectedEntityType.value ? selectedEntityType.value.name : "global.entity"),
        })
      );
      return;
    }

    if (!createsLocation) {
      if (chosenLocationId) localStorage.setItem(LAST_LOCATION_KEY, chosenLocationId);
      addCapture({ itemId: data.id, name: data.name, text: captureText(data) });
    }

    // Capturing one after the other, the list of what is done says it all.
    if (close || createsLocation)
      toast.success(
        t("components.entity.create_modal.toast.create_success", {
          type: t(selectedEntityType.value ? selectedEntityType.value.name : "global.entity"),
        })
      );

    if (photos.length > 0) {
      let uploadError = false;
      for (const photo of photos) {
        const { error: attachError } = await api.items.attachments.add(
          data.id,
          photo.file,
          photo.photoName,
          AttachmentTypes.Photo,
          photo.primary
        );

        if (attachError) {
          uploadError = true;
          toast.error(t("components.entity.create_modal.toast.upload_failed", { photoName: photo.photoName }));
          console.error(attachError);
        }
      }
      if (uploadError) {
        toast.warning(t("components.entity.create_modal.toast.some_photos_failed", { count: photos.length }));
      }
    }

    loading.value = false;
    if (dialog !== dialogGeneration) return;

    if (close) {
      form.tags = [];
      resetForm();
      closeDialog(DialogID.CreateEntity);
      navigateTo(`/${createsLocation ? "location" : "item"}/${data.id}`);
    } else {
      await startNext();
    }
  }

  function captureText(item: EntityOut) {
    const { mode, quantity } = form.stock;
    const level = STOCK_LEVELS.find(({ value }) => value === form.stock.level)!;
    return [
      mode === "level" && t(`items.stock.level.${level.id}`),
      mode === "level" && item.quantity > 1 && t("items.stock.reserve", { count: item.quantity - 1 }),
      mode !== "level" && quantity !== 1 && t("items.stock.pieces", { count: item.quantity }),
      whereIs(item),
    ]
      .filter(Boolean)
      .join(", ");
  }

  function resetForm() {
    importedProduct = false;
    form.name = "";
    form.description = "";
    form.manufacturer = "";
    form.modelNumber = "";
    form.purchaseFrom = "";
    form.purchasePrice = "";
    form.purchaseDate = "";
    form.warrantyExpires = "";
    form.fields = [];
    form.photos = [];
    resetTemplateSelection();
  }

  /** Empties the form for the next one, which probably goes to the same place with the same tags. */
  async function startNext() {
    const { location, tags: keptTags } = form;
    resetForm();
    if (!isLocation.value) {
      lastLocationId.value = location?.id ?? null;
      const dialog = dialogGeneration;
      // The dialog stays open, so nothing else applies the last template again (#1489).
      await restoreLastTemplate();
      if (dialog !== dialogGeneration) return;
      form.location = location;
      form.tags = [...keptTags];
    }
    await focusName();
  }

  function openQrScannerPage() {
    openDialog(DialogID.Scanner);
  }

  function openBarcodeDialog() {
    openDialog(DialogID.ProductImport);
  }
</script>
