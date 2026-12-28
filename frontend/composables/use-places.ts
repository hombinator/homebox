import MdiMapMarker from "~icons/mdi/map-marker-outline";
import MdiPackageVariant from "~icons/mdi/package-variant";
import type { EntitySummary } from "~~/lib/api/types/data-contracts";
import { locationPaths } from "~~/lib/locations/tree";
import { useEntityTypeStore } from "~~/stores/entityTypes";
import { useLocationStore } from "~~/stores/locations";

/** Where things are: rooms, the boxes in them and the way there in words. */
export function usePlaces() {
  const locations = useLocationStore();
  const types = useEntityTypeStore();
  void locations.ensureLocationsFetched();
  void types.ensureFetched().catch(error => console.error("Entity types fetch error:", error));
  if (locations.tree === null) void locations.refreshTree();

  const byId = computed(() => new Map(locations.allLocations.map(location => [location.id, location])));
  const paths = computed(() => locationPaths(locations.tree ?? []));
  const containerTypeIds = computed(() => new Set(types.containerTypes.map(type => type.id)));

  const isContainer = (id: string) => containerTypeIds.value.has(byId.value.get(id)?.entityType?.id ?? "");
  const pathOf = (id: string) => paths.value.get(id) ?? [];
  const placeIcon = (id: string) => (isContainer(id) ? MdiPackageVariant : MdiMapMarker);

  /** An item in another item is where that item is. */
  const locationIdOf = (item: Pick<EntitySummary, "location" | "parent">) => item.location?.id ?? item.parent?.id;

  /** The room an item is in, looking through boxes. */
  function roomOf(item: Pick<EntitySummary, "location" | "parent">) {
    const path = pathOf(locationIdOf(item) ?? "");
    return path.findLast(node => !isContainer(node.id)) ?? path[0] ?? null;
  }

  /** Such as "Cellar › Box 1", optionally only what comes after a room. */
  function pathText(id: string | undefined, after?: string) {
    const path = pathOf(id ?? "");
    const start = after ? path.findIndex(node => node.id === after) + 1 : 0;
    return path
      .slice(start)
      .map(node => node.name)
      .join(" › ");
  }

  /** Where an item is; items inside another item name that one last. */
  function whereIs(item: Pick<EntitySummary, "location" | "parent">, after?: string) {
    const place = pathText(locationIdOf(item), after);
    const inItem = item.parent && !paths.value.has(item.parent.id) ? item.parent.name : "";
    return [place, inItem].filter(Boolean).join(" › ");
  }

  return { byId, isContainer, placeIcon, pathOf, pathText, whereIs, roomOf };
}
