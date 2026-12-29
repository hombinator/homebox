<template>
  <ul v-if="photos.length > 0" class="flex flex-wrap gap-3">
    <li v-for="(photo, index) in photos" :key="index" class="w-28">
      <img :src="photo.fileBase64" class="h-20 w-full rounded-lg bg-muted object-contain" :alt="photo.photoName" />
      <div class="mt-1 flex justify-between">
        <Button
          v-for="action in actions(photo)"
          :key="action.event"
          type="button"
          size="icon"
          variant="ghost"
          class="size-9"
          :aria-label="action.label"
          :title="action.label"
          @click="run(action.event, index)"
        >
          <component :is="action.icon" class="size-5" aria-hidden="true" />
        </Button>
      </div>
    </li>
  </ul>
</template>

<script setup lang="ts">
  import { useI18n } from "vue-i18n";
  import MdiDelete from "~icons/mdi/delete-outline";
  import MdiRotateClockwise from "~icons/mdi/rotate-clockwise";
  import MdiStar from "~icons/mdi/star";
  import MdiStarOutline from "~icons/mdi/star-outline";
  import { Button } from "~/components/ui/button";
  import type { PhotoPreview } from "./photo-uploader";

  defineProps<{ photos: PhotoPreview[] }>();
  const emit = defineEmits<{ delete: [index: number]; rotate: [index: number]; setPrimary: [index: number] }>();

  const { t } = useI18n();

  type Action = "delete" | "rotate" | "setPrimary";
  const actions = (photo: PhotoPreview) => [
    { event: "delete" as const, icon: MdiDelete, label: t("components.entity.create_modal.delete_photo") },
    { event: "rotate" as const, icon: MdiRotateClockwise, label: t("components.entity.create_modal.rotate_photo") },
    {
      event: "setPrimary" as const,
      icon: photo.primary ? MdiStar : MdiStarOutline,
      label: t("components.entity.create_modal.set_as_primary_photo", { isPrimary: photo.primary }),
    },
  ];

  function run(action: Action, index: number) {
    if (action === "delete") emit("delete", index);
    else if (action === "rotate") emit("rotate", index);
    else emit("setPrimary", index);
  }
</script>
