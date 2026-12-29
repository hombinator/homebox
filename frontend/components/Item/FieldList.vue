<template>
  <div class="grid gap-4 border-t px-5 py-4 md:grid-cols-2">
    <div v-for="field in fields" :key="field.ref" :class="{ 'md:col-span-2': isWide(field) }">
      <FormTextArea
        v-if="field.type === 'textarea'"
        v-model="values[field.ref]"
        :label="$t(field.label)"
        :max-length="field.maxLength"
      />
      <MarkdownEditor
        v-else-if="field.type === 'markdown'"
        v-model="values[field.ref]"
        :label="$t(field.label)"
        :max-length="field.maxLength"
      />
      <FormTextField
        v-else-if="field.type === 'text'"
        v-model="values[field.ref]"
        :label="$t(field.label)"
        :max-length="field.maxLength"
      />
      <FormTextField
        v-else-if="field.type === 'number'"
        v-model.number="values[field.ref]"
        type="number"
        inputmode="decimal"
        step="any"
        :min="field.min"
        :label="$t(field.label)"
      />
      <FormDatePicker v-else-if="field.type === 'date'" v-model="values[field.ref]" :label="$t(field.label)" />
      <FormCheckbox v-else v-model="values[field.ref]" :label="$t(field.label)" />
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { EntityOut } from "~~/lib/api/types/data-contracts";
  import type { FormField } from "~~/lib/item-fields";
  import FormCheckbox from "~/components/Form/Checkbox.vue";
  import FormDatePicker from "~/components/Form/DatePicker.vue";
  import FormTextArea from "~/components/Form/TextArea.vue";
  import FormTextField from "~/components/Form/TextField.vue";
  import MarkdownEditor from "~/components/Form/MarkdownEditor.vue";

  const item = defineModel<EntityOut>({ required: true });
  defineProps<{ fields: FormField[] }>();

  // The fields say what they hold, which the types can't follow in the template.
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const values = computed(() => item.value as Record<string, any>);

  const isWide = (field: FormField) => field.type === "textarea" || field.type === "markdown";
</script>
