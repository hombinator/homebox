import { describe, expect, test } from "vitest";
import { findSimilar, longestWord, newStock, stockToCreate } from "./capture";

describe("stock of a new item", () => {
  test("is only a quantity for things that stay", () => {
    expect(stockToCreate(newStock())).toEqual({ quantity: 1 });
  });
  test("counts pieces, with emptied fields as 0", () => {
    expect(stockToCreate({ ...newStock(), mode: "count", quantity: 4, min: "", target: 10 })).toEqual({
      quantity: 4,
      stockMode: "count",
      stockMin: 0,
      stockTarget: 10,
    });
  });
  test("counts the opened unit on top of the reserve", () => {
    expect(stockToCreate({ ...newStock(), mode: "level", level: 50, reserve: 2, min: 1 })).toEqual({
      quantity: 3,
      stockMode: "level",
      stockLevel: 50,
      stockMin: 1,
    });
    expect(stockToCreate({ ...newStock(), mode: "level", reserve: "" }).quantity).toBe(1);
  });
});

describe("similar items", () => {
  const items = ["HDMI-Kabel 2 m", "HDMI Kabel", "USB-Kabel"].map(name => ({ name }));
  test("ignores case, spaces and hyphens and puts the same name first", () => {
    expect(findSimilar("hdmi-kabel", items).map(item => item.name)).toEqual(["HDMI Kabel", "HDMI-Kabel 2 m"]);
  });
  test("looks for the longest word", () => {
    expect(longestWord("#2 USB-Kabel, 3 m")).toBe("Kabel");
    expect(longestWord(" - ")).toBe("");
  });
  test("needs a few letters", () => {
    expect(findSimilar("HD", items)).toEqual([]);
    expect(findSimilar(" - ", items)).toEqual([]);
  });
});
