import { BaseAPI, route } from "../base";
import type { EntityEvent, PaginationResultEntityEvent } from "../types/data-contracts";

export type HistoryKind = EntityEvent["kind"];

export type HistoryQuery = {
  page?: number;
  pageSize?: number;
  entityId?: string;
  userId?: string;
  kind?: readonly HistoryKind[];
  /** Also the changes made by undoing others, to follow a value over time. */
  includeUndo?: boolean;
};

export class HistoryAPI extends BaseAPI {
  getAll({ kind = [], ...query }: HistoryQuery = {}) {
    // The URL builder would send undefined as text.
    const set = Object.fromEntries(Object.entries(query).filter(([, value]) => value !== undefined));
    return this.http.get<PaginationResultEntityEvent>({ url: route("/history", { ...set, kind: [...kind] }) });
  }

  /** Fails with 409 if the value was changed again since. */
  undo(id: string) {
    return this.http.post<void, EntityEvent>({ url: route(`/history/${id}/undo`) });
  }
}
