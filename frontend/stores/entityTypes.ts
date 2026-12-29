import { defineStore } from "pinia";
import type { EntityTypeSummary } from "~~/lib/api/types/data-contracts";

// Types come sorted by name. The oldest one is the default, as in the backend's
// GetDefault, so adding a "Box" type does not turn new locations into boxes.
function oldest(types: EntityTypeSummary[]): EntityTypeSummary | null {
  return types.reduce<EntityTypeSummary | null>(
    (first, type) => (first && new Date(first.createdAt) <= new Date(type.createdAt) ? first : type),
    null
  );
}

export const useEntityTypeStore = defineStore("entityTypes", {
  state: () => ({
    types: null as EntityTypeSummary[] | null,
    client: useUserApi(),
    refreshPromise: null as Promise<void> | null,
  }),
  getters: {
    allTypes(state): EntityTypeSummary[] {
      return state.types ?? [];
    },
    locationTypes(state): EntityTypeSummary[] {
      return (state.types ?? []).filter(t => t.isLocation);
    },
    itemTypes(state): EntityTypeSummary[] {
      return (state.types ?? []).filter(t => !t.isLocation);
    },
    defaultLocationType(): EntityTypeSummary | null {
      return oldest(this.locationTypes);
    },
    defaultItemType(): EntityTypeSummary | null {
      return oldest(this.itemTypes);
    },
    /** Location types besides the default one, such as boxes. */
    containerTypes(): EntityTypeSummary[] {
      return this.locationTypes.filter(t => t.id !== this.defaultLocationType?.id);
    },
  },
  actions: {
    async ensureFetched() {
      if (this.types !== null) return;

      if (this.refreshPromise === null) {
        this.refreshPromise = this.refresh();
      }

      await this.refreshPromise;
    },

    async refresh() {
      if (this.refreshPromise !== null) return this.refreshPromise;

      this.refreshPromise = (async () => {
        const result = await this.client.entityTypes.getAll();
        if (result.error) throw result.error;
        this.types = result.data ?? [];
      })();

      try {
        await this.refreshPromise;
      } finally {
        this.refreshPromise = null;
      }
    },

    findById(id: string) {
      return (this.types ?? []).find(t => t.id === id) ?? null;
    },
  },
});

export default useEntityTypeStore;
