<template>
  <Dialog :dialog-id="DialogID.DeleteLocation">
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{{ $t("components.location.delete_dialog.title", { name: location?.name }) }}</DialogTitle>
        <DialogDescription>
          <template v-if="!contents">{{ $t("components.location.delete_dialog.checking") }}</template>
          <template v-else-if="isEmpty">{{ $t("components.location.delete_dialog.empty") }}</template>
          <template v-else>
            {{
              $t("components.location.delete_dialog.contents", {
                items: totalItems,
                locations: contents.all.length - totalItems,
              })
            }}
          </template>
        </DialogDescription>
      </DialogHeader>

      <fieldset v-if="contents && !isEmpty" class="flex flex-col gap-3" :disabled="busy">
        <label class="flex cursor-pointer items-center gap-2">
          <input v-model="mode" type="radio" value="move" class="size-4 accent-primary" />
          {{ $t("components.location.delete_dialog.move_contents") }}
        </label>
        <LocationSelector
          v-if="mode === 'move' && location"
          :key="location.id"
          v-model="target"
          :current-location="location"
        />
        <label class="flex cursor-pointer items-center gap-2 text-destructive">
          <input v-model="mode" type="radio" value="delete" class="size-4 accent-destructive" />
          {{ $t("components.location.delete_dialog.delete_contents") }}
        </label>
      </fieldset>

      <DialogFooter class="gap-2">
        <Button variant="outline" :disabled="busy" @click="closeDialog(DialogID.DeleteLocation)">
          {{ $t("global.cancel") }}
        </Button>
        <Button variant="destructive" :disabled="!canDelete" @click="confirmDelete">
          {{
            contents && !isEmpty && mode === "move"
              ? $t("components.location.delete_dialog.confirm_move")
              : $t("global.delete")
          }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>

<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import { Button } from "@/components/ui/button";
  import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
  } from "@/components/ui/dialog";
  import { useDialog } from "@/components/ui/dialog-provider";
  import { DialogID } from "@/components/ui/dialog-provider/utils";
  import { toast } from "@/components/ui/sonner";
  import LocationSelector from "~/components/Location/Selector.vue";
  import type { LocationContents } from "~~/composables/use-location-contents";
  import type { EntitySummary } from "~~/lib/api/types/data-contracts";
  import { findParent } from "~~/lib/locations/tree";

  const { t } = useI18n();
  const { closeDialog, registerOpenDialogCallback } = useDialog();
  const { load, moveAll, remove, removeAll } = useLocationContents();
  const locationStore = useLocationStore();

  const location = ref<EntitySummary | null>(null);
  const contents = ref<LocationContents | null>(null);
  const mode = ref<"move" | "delete">("move");
  const target = ref<EntitySummary | null>(null);
  const busy = ref(false);

  const isEmpty = computed(() => contents.value?.all.length === 0 && contents.value.items.length === 0);
  const totalItems = computed(() => contents.value?.all.filter(entity => entity.type !== "location").length ?? 0);
  const canDelete = computed(
    () => !busy.value && !!contents.value && (isEmpty.value || mode.value === "delete" || !!target.value)
  );

  onMounted(() => {
    const cleanup = registerOpenDialogCallback(DialogID.DeleteLocation, async params => {
      location.value = params as EntitySummary;
      contents.value = null;
      mode.value = "move";
      target.value = findParent(locationStore.tree ?? [], params.id) as EntitySummary | null;
      try {
        const loaded = await load(params.id);
        if (location.value.id === params.id) contents.value = loaded;
      } catch (error) {
        console.error(error);
        toast.error(t("locations.toast.failed_load_location"));
        closeDialog(DialogID.DeleteLocation);
      }
    });
    onUnmounted(cleanup);
  });

  function idsOf(value: LocationContents | null) {
    return [...(value?.all ?? []), ...(value?.items ?? [])]
      .map(entity => entity.id)
      .sort()
      .join();
  }

  async function confirmDelete() {
    if (!location.value || !canDelete.value) return;
    const { id } = location.value;
    busy.value = true;
    try {
      // Look again: something may have been added while the dialog was open.
      const current = await load(id);
      if (idsOf(current) !== idsOf(contents.value)) {
        contents.value = current;
        toast.error(t("components.location.delete_dialog.changed"));
        return;
      }
      if (mode.value === "delete") await removeAll(current);
      else if (target.value) await moveAll(current, id, target.value.id);
      await remove(id);
      toast.success(t("locations.toast.location_deleted"));
      closeDialog(DialogID.DeleteLocation, true);
    } catch (error) {
      console.error(error);
      toast.error(t("locations.toast.failed_delete_location"));
    } finally {
      busy.value = false;
    }
  }
</script>
