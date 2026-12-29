<template>
  <div class="rounded-lg border-l-4 border-l-primary bg-primary/5 p-3">
    <div class="flex items-start justify-between gap-2">
      <div class="flex flex-1 items-start gap-2">
        <MdiFileDocumentOutline class="mt-0.5 size-4 shrink-0 text-primary" />
        <div class="flex-1">
          <h4 class="text-sm font-medium text-foreground">
            {{ $t("components.template.using_template", { name: template.name }) }}
          </h4>
          <button
            type="button"
            class="mt-1 flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            @click="showDetails = !showDetails"
          >
            <span v-if="!showDetails">{{ $t("components.template.show_defaults") }}</span>
            <span v-else>{{ $t("components.template.hide_defaults") }}</span>
            <MdiChevronDown class="size-4 transition-transform" :class="{ 'rotate-180': showDetails }" />
          </button>
        </div>
      </div>
      <Button
        type="button"
        variant="ghost"
        size="icon"
        class="size-7 shrink-0"
        :aria-label="$t('components.entity.create_modal.clear_template')"
        @click="$emit('clear')"
      >
        <MdiClose class="size-4" />
      </Button>
    </div>

    <!-- Collapsible details section -->
    <div v-if="showDetails" class="mt-3 border-t border-primary/20 pt-3">
      <div class="flex flex-col gap-2 text-xs text-muted-foreground">
        <p v-if="template.description" class="text-foreground/80">{{ template.description }}</p>
        <div class="grid grid-cols-2 gap-x-4 gap-y-1">
          <div v-if="template.defaultName">
            <span class="font-medium">{{ $t("global.name") }}:</span> {{ template.defaultName }}
          </div>
          <div>
            <span class="font-medium">{{ $t("global.quantity") }}:</span> {{ template.defaultQuantity }}
          </div>
          <div>
            <span class="font-medium">{{ $t("global.insured") }}:</span>
            {{ template.defaultInsured ? $t("global.yes") : $t("global.no") }}
          </div>
          <div v-if="template.defaultManufacturer">
            <span class="font-medium">{{ $t("components.template.form.manufacturer") }}:</span>
            {{ template.defaultManufacturer }}
          </div>
          <div v-if="template.defaultModelNumber">
            <span class="font-medium">{{ $t("components.template.form.model_number") }}:</span>
            {{ template.defaultModelNumber }}
          </div>
          <div v-if="template.defaultLifetimeWarranty">
            <span class="font-medium">{{ $t("components.template.form.lifetime_warranty") }}:</span>
            {{ $t("global.yes") }}
          </div>
          <div v-if="template.defaultLocation">
            <span class="font-medium">{{ $t("components.template.form.location") }}:</span>
            {{ template.defaultLocation.name }}
          </div>
        </div>
        <div v-if="template.defaultTags && template.defaultTags.length > 0" class="mt-1">
          <span class="font-medium">{{ $t("global.tags") }}:</span>
          {{ template.defaultTags.map(tag => tag.name).join(", ") }}
        </div>
        <div v-if="template.defaultDescription" class="mt-1">
          <p class="font-medium">{{ $t("components.template.form.item_description") }}:</p>
          <p class="ml-2">{{ template.defaultDescription }}</p>
        </div>
        <div v-if="template.fields && template.fields.length > 0" class="mt-1">
          <p class="font-medium">{{ $t("components.template.form.custom_fields") }}:</p>
          <ul class="ml-4 flex list-none flex-col gap-1">
            <li v-for="field in template.fields" :key="field.id">
              <span class="font-medium">{{ field.name }}:</span>
              <span> {{ field.textValue || $t("components.template.empty_value") }}</span>
            </li>
          </ul>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { EntityTemplateOut } from "~~/lib/api/types/data-contracts";
  import MdiChevronDown from "~icons/mdi/chevron-down";
  import MdiClose from "~icons/mdi/close";
  import MdiFileDocumentOutline from "~icons/mdi/file-document-outline";
  import { Button } from "~/components/ui/button";

  const props = defineProps<{ template: EntityTemplateOut }>();
  defineEmits<{ clear: [] }>();

  const showDetails = ref(false);
  watch(
    () => props.template.id,
    () => (showDetails.value = false)
  );
</script>
