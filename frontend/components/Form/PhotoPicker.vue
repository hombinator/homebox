<template>
  <div class="relative size-20 shrink-0">
    <div
      class="flex size-full flex-col items-center justify-center gap-0.5 overflow-hidden rounded-lg border-2 border-dashed border-input text-muted-foreground"
      :class="{ 'border-solid': main }"
      aria-hidden="true"
    >
      <img v-if="main" :src="main.fileBase64" alt="" class="size-full object-cover" />
      <template v-else>
        <MdiCamera class="size-6" />
        <span class="text-xs">{{ $t("items.photo") }}</span>
      </template>
    </div>
    <!-- The file input lies on top and is the real control. -->
    <input
      id="photo-uploader"
      class="absolute inset-0 size-full cursor-pointer rounded-lg opacity-0"
      type="file"
      accept="image/png,image/jpeg,image/gif,image/avif,image/webp,android/force-camera-workaround"
      multiple
      :aria-label="$t('components.entity.create_modal.upload_photos')"
      :title="$t('components.entity.create_modal.upload_photos')"
      @change="onFilesSelected"
    />
  </div>
</template>

<script setup lang="ts">
  import MdiCamera from "~icons/mdi/camera-outline";
  import { filesToPhotoPreviews, type PhotoPreview } from "./photo-uploader";

  const props = defineProps<{ photos: PhotoPreview[] }>();
  const emit = defineEmits<{ selected: [photos: PhotoPreview[]] }>();

  const main = computed(() => props.photos.find(photo => photo.primary) ?? props.photos[0]);

  usePasteImage(emitPhotos);

  async function emitPhotos(files: FileList | File[]) {
    emit("selected", await filesToPhotoPreviews(files, props.photos.length));
  }

  async function onFilesSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (!input.files || input.files.length === 0) return;

    await emitPhotos(input.files);
    input.value = "";
  }
</script>
