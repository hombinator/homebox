<template>
  <DropdownMenu>
    <DropdownMenuTrigger as-child>
      <Button
        variant="ghost"
        size="icon"
        class="shrink-0"
        v-bind="$attrs"
        :aria-label="$t('components.location.actions.open', { name: location.name })"
      >
        <MdiDotsHorizontal class="size-5" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="end">
      <DropdownMenuItem @select="navigateTo(`/location/${location.id}/edit`)">
        <MdiPencil /> {{ $t("global.edit") }}
      </DropdownMenuItem>
      <DropdownMenuItem @select="openDialog(DialogID.MoveLocation, { params: target })">
        <MdiArrowRight /> {{ $t("components.location.actions.move") }}
      </DropdownMenuItem>
      <DropdownMenuItem @select="duplicate"> <MdiContentCopy /> {{ $t("global.duplicate") }} </DropdownMenuItem>
      <DropdownMenuItem @select="openDialog(DialogID.PrintLabelTemplate, { params: { locationIds: [location.id] } })">
        <MdiPrinter /> {{ $t("components.label_template.print_button.print_label") }}
      </DropdownMenuItem>
      <DropdownMenuSeparator />
      <DropdownMenuItem
        class="text-destructive focus:bg-destructive focus:text-destructive-foreground"
        @select="openDialog(DialogID.DeleteLocation, { params: target })"
      >
        <MdiDelete /> {{ $t("global.delete") }}
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>

<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import MdiArrowRight from "~icons/mdi/arrow-right";
  import MdiContentCopy from "~icons/mdi/content-copy";
  import MdiDelete from "~icons/mdi/delete";
  import MdiDotsHorizontal from "~icons/mdi/dots-horizontal";
  import MdiPencil from "~icons/mdi/pencil";
  import MdiPrinter from "~icons/mdi/printer";
  import { Button } from "@/components/ui/button";
  import { useDialog } from "@/components/ui/dialog-provider";
  import { DialogID } from "@/components/ui/dialog-provider/utils";
  import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
  } from "@/components/ui/dropdown-menu";
  import { toast } from "@/components/ui/sonner";

  // The menu itself renders no element, so class and listeners go to the button.
  defineOptions({ inheritAttrs: false });

  const props = defineProps<{
    location: { id: string; name: string };
  }>();

  const { t } = useI18n();
  const api = useUserApi();
  const preferences = useViewPreferences();
  const { openDialog } = useDialog();

  const target = computed(() => ({ id: props.location.id, name: props.location.name }));

  /** Copies the location itself; its contents stay where they are. */
  async function duplicate() {
    const { copyPrefixOverride, ...settings } = preferences.value.duplicateSettings;
    const { data, error } = await api.items.duplicate(props.location.id, {
      ...settings,
      copyPrefix: copyPrefixOverride ?? t("items.duplicate.prefix"),
    });
    if (error) {
      toast.error(t("components.location.actions.failed_duplicate"));
      return;
    }
    toast.success(t("components.location.actions.duplicated", { name: data.name }));
  }
</script>
