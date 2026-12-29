import { describe, expect, test } from "vitest";
import { hasValues, otherFields, purchaseFields } from "./item-fields";

describe("sections of the edit page", () => {
  test("count as filled only with something entered", () => {
    expect(hasValues({ purchaseFrom: "", purchasePrice: 0, purchaseDate: "" }, purchaseFields)).toBe(false);
    expect(hasValues({ purchaseFrom: "", purchasePrice: 5 }, purchaseFields)).toBe(true);
  });
  test("do not count the asset ID, which every item has", () => {
    expect(hasValues({ assetId: "000-001" }, otherFields)).toBe(false);
    expect(hasValues({ assetId: "000-001", insured: true }, otherFields)).toBe(true);
  });
});
