import type { EntityOut } from "~~/lib/api/types/data-contracts";

type KeysOf<Value> = Extract<
  { [K in keyof EntityOut]-?: NonNullable<EntityOut[K]> extends Value ? K : never }[keyof EntityOut],
  string
>;

export type FormField =
  | { type: "text" | "textarea" | "markdown"; label: string; ref: KeysOf<string>; maxLength?: number }
  | { type: "number"; label: string; ref: KeysOf<number>; min?: number }
  | { type: "checkbox"; label: string; ref: KeysOf<boolean> }
  | { type: "date"; label: string; ref: KeysOf<string | Date> };

const text = (label: string, ref: KeysOf<string>, maxLength = 255): FormField => ({
  type: "text",
  label,
  ref,
  maxLength,
});

export const productFields: FormField[] = [
  text("items.manufacturer", "manufacturer"),
  text("items.model_number", "modelNumber"),
  text("items.serial_number", "serialNumber"),
];

export const purchaseFields: FormField[] = [
  text("items.purchased_from", "purchaseFrom"),
  { type: "number", label: "items.purchase_price", ref: "purchasePrice" },
  { type: "date", label: "items.purchase_date", ref: "purchaseDate" },
];

export const warrantyFields: FormField[] = [
  { type: "date", label: "items.warranty_expires", ref: "warrantyExpires" },
  { type: "checkbox", label: "items.lifetime_warranty", ref: "lifetimeWarranty" },
  { type: "textarea", label: "items.warranty_details", ref: "warrantyDetails", maxLength: 1000 },
  { type: "checkbox", label: "items.notify_warranty_expiration", ref: "notifyWarrantyExpiration" },
];

export const soldFields: FormField[] = [
  text("items.sold_to", "soldTo"),
  { type: "number", label: "items.sold_price", ref: "soldPrice" },
  { type: "date", label: "items.sold_at", ref: "soldDate" },
  { type: "textarea", label: "items.sold_notes", ref: "soldNotes", maxLength: 1000 },
];

export const otherFields: FormField[] = [
  text("items.asset_id", "assetId"),
  { type: "checkbox", label: "items.insured", ref: "insured" },
  { type: "checkbox", label: "items.archived", ref: "archived" },
  { type: "markdown", label: "items.notes", ref: "notes", maxLength: 1000 },
];

/** Whether something was entered. Every item has an asset ID, so that one says nothing. */
export const hasValues = (item: Partial<EntityOut>, fields: readonly FormField[]) =>
  fields.some(({ ref }) => ref !== "assetId" && !!item[ref]);
