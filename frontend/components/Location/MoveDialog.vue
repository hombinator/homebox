<template>
  <Dialog :dialog-id="DialogID.MoveLocation">
    <DialogContent>
      <DialogHeader>
        <DialogTitle>{{ $t("components.location.move_dialog.title", { name: location?.name }) }}</DialogTitle>
        <DialogDescription>{{ $t("components.location.move_dialog.description") }}</DialogDescription>
      </DialogHeader>
      <LocationSelector v-if="location" :key="location.id" v-model="target" :current-location="location" />
      <DialogFooter>
        <Button :disabled="saving || !target" @click="move">{{ $t("components.location.actions.move") }}</Button>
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
  import type { EntitySummary } from "~~/lib/api/types/data-contracts";

  const { t } = useI18n();
  const { closeDialog, registerOpenDialogCallback } = useDialog();
  const { patch } = useLocationContents();

  const location = ref<EntitySummary | null>(null);
  const target = ref<EntitySummary | null>(null);
  const saving = ref(false);

  onMounted(() => {
    const cleanup = registerOpenDialogCallback(DialogID.MoveLocation, params => {
      location.value = params as EntitySummary;
      target.value = null;
    });
    onUnmounted(cleanup);
  });

  async function move() {
    if (!location.value || !target.value) return;
    saving.value = true;
    try {
      await patch(location.value.id, { parentId: target.value.id });
      toast.success(
        t("components.location.move_dialog.moved", { name: location.value.name, target: target.value.name })
      );
      closeDialog(DialogID.MoveLocation, true);
    } catch (error) {
      console.error(error);
      toast.error(t("locations.toast.failed_update_location"));
    } finally {
      saving.value = false;
    }
  }
</script>
