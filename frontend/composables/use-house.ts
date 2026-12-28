import { useI18n } from "vue-i18n";
import { toast } from "@/components/ui/sonner";
import type { EntityPatch, TreeItem } from "~~/lib/api/types/data-contracts";
import { ATTIC, buildHouse } from "~~/lib/locations/floors";
import { countItems, descendants } from "~~/lib/locations/tree";
import { createLiveTree } from "~/components/Location/Tree/live-tree";
import { useLocationStore } from "~~/stores/locations";

export type Room = {
  id: string;
  name: string;
  description: string;
  items: number;
  boxes: number;
  node: TreeItem;
};

/** The names of floors, long and as short as on a lift button. */
export function useFloorNames() {
  const { t } = useI18n();

  function name(floor: number, short = false): string {
    const suffix = short ? "_short" : "";
    if (floor === ATTIC) return t(`locations.floor.attic${suffix}`);
    if (floor > 0) return t(`locations.floor.upper${suffix}`, { n: floor });
    if (floor === 0) return t(`locations.floor.ground${suffix}`);
    if (floor === -1) return t(`locations.floor.basement${suffix}`);
    return t(`locations.floor.lower${suffix}`, { n: -floor });
  }
  return { name };
}

/** All locations as a house with floors and rooms, kept up to date. */
export function useHouse() {
  const api = useUserApi();
  const { t } = useI18n();
  const locations = useLocationStore();
  const { byId, isContainer } = usePlaces();

  const { tree, refresh } = createLiveTree(
    async () => {
      const { data, error } = await api.items.getTree({ withItems: true });
      return error ? null : data;
    },
    onChange => onServerEvent(ServerEvent.EntityMutation, onChange)
  );
  void refresh();

  const ready = computed(() => Array.isArray(tree.value) && locations.Locations !== null);
  const floorOf = (id: string) => byId.value.get(id)?.floor ?? null;

  const toRoom = (node: TreeItem): Room => ({
    id: node.id,
    name: node.name,
    description: byId.value.get(node.id)?.description ?? "",
    items: countItems(node),
    boxes: descendants(node).filter(child => child.type === "location" && isContainer(child.id)).length,
    node,
  });

  const house = computed(() => {
    const { floors, elsewhere } = buildHouse(tree.value ?? [], floorOf, isContainer);
    return {
      floors: floors.map(({ floor, rooms }) => ({ floor, rooms: rooms.map(toRoom) })),
      elsewhere: elsewhere.map(toRoom),
    };
  });
  const rooms = computed(() => [...house.value.floors.flatMap(({ rooms }) => rooms), ...house.value.elsewhere]);

  async function setFloor(id: string, floor: number | null) {
    const change = floor === null ? { clearFloor: true } : { floor };
    const { error } = await api.items.patch(id, { id, ...change } as EntityPatch);
    if (error) {
      toast.error(t("locations.floor.failed"));
      return;
    }
    await locations.refreshChildren();
  }

  return { ready, tree, house, rooms, floorOf, setFloor };
}
