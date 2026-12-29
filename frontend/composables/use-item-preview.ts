import { useMediaQuery } from "@vueuse/core";
import type { InjectionKey } from "vue";
import type { EntitySummary } from "~~/lib/api/types/data-contracts";

type ItemPreview = {
  active: Readonly<Ref<EntitySummary | null>>;
  /** Shows the item next to the list instead of following the link, where there is room for it. */
  onLinkClick: (event: MouseEvent, item: EntitySummary) => void;
  /** The same for a click next to the link. */
  onRowClick: (event: MouseEvent, item: EntitySummary) => void;
};

const KEY: InjectionKey<ItemPreview> = Symbol("item-preview");

/** The preview that the lists of a page share, null on pages without one. */
export const useItemPreview = () => inject(KEY, null);

export function provideItemPreview() {
  const selected = shallowRef<EntitySummary | null>(null);
  const hasRoom = useMediaQuery("(min-width: 1280px)");
  const active = computed(() => (hasRoom.value ? selected.value : null));

  const canShow = (item: EntitySummary) => hasRoom.value && !item.entityType?.isLocation;

  function onLinkClick(event: MouseEvent, item: EntitySummary) {
    const opensElsewhere = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0;
    // A second click opens the item itself.
    if (opensElsewhere || !canShow(item) || active.value?.id === item.id) return;
    event.preventDefault();
    selected.value = item;
  }

  function onRowClick(event: MouseEvent, item: EntitySummary) {
    if (!canShow(item) || (event.target as Element).closest("a, button, label, input")) return;
    selected.value = item;
  }

  /** Arrow keys go through the list, Escape closes the preview. */
  function onKeydown(event: KeyboardEvent) {
    const target = event.target as HTMLElement;
    if (!active.value || event.defaultPrevented || target.closest("input, textarea, [role=dialog], [role=menu]"))
      return;
    if (event.key === "Escape") {
      close();
      return;
    }
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    const list = event.currentTarget as HTMLElement;
    const links = [...list.querySelectorAll<HTMLElement>("[data-preview-link]")];
    const current = links.findIndex(link => link.dataset.previewLink === active.value?.id);
    const next = links[current + (event.key === "ArrowDown" ? 1 : -1)];
    if (current === -1 || !next) return;
    event.preventDefault();
    next.focus();
    next.click();
  }

  const close = () => (selected.value = null);

  provide(KEY, { active, onLinkClick, onRowClick });
  return { active, close, onKeydown };
}
