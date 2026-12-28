<template>
  <Select :model-value="value" @update:model-value="change">
    <SelectTrigger :id="id" :aria-label="label">
      <SelectValue />
    </SelectTrigger>
    <SelectContent>
      <SelectItem :value="NONE">{{ $t("locations.floor.none") }}</SelectItem>
      <SelectItem v-for="floor in options" :key="floor" :value="String(floor)">{{ name(floor) }}</SelectItem>
    </SelectContent>
  </Select>
</template>

<script setup lang="ts">
  import { FLOORS } from "~~/lib/locations/floors";
  import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

  const props = defineProps<{ modelValue?: number | null; id?: string; label?: string }>();
  const emit = defineEmits<{ "update:modelValue": [floor: number | null] }>();

  // An option can't have an empty value.
  const NONE = "none";

  const { name } = useFloorNames();
  const value = computed(() => (props.modelValue == null ? NONE : String(props.modelValue)));
  // Other clients can set floors that are not on the list.
  const options = computed(() =>
    [...new Set([...FLOORS, ...(props.modelValue == null ? [] : [props.modelValue])])].sort((a, b) => b - a)
  );

  function change(selected: unknown) {
    emit("update:modelValue", selected === NONE ? null : Number(selected));
  }
</script>
