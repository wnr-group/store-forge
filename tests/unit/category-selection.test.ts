import { describe, expect, it } from "vitest";
import {
  addCategory,
  EMPTY_SELECTION,
  makeMain,
  MAX_SELECTED,
  orderedIds,
  removeCategory,
  sameSelection,
  selectionFromAssigned,
  toCategoriesPayload,
  toggleCategory,
  type Selection,
} from "@/lib/categories/selection";

const s = (ids: string[], primaryId: string | null = ids[0] ?? null): Selection => ({ ids, primaryId });

describe("adding and removing categories", () => {
  it("makes the first category chosen the main one, and keeps it when more are added", () => {
    const one = addCategory(EMPTY_SELECTION, "electronics");
    expect(one).toEqual({ ids: ["electronics"], primaryId: "electronics" });
    expect(addCategory(addCategory(one, "mobiles"), "android")).toEqual({ ids: ["electronics", "mobiles", "android"], primaryId: "electronics" });
  });

  it("ignores a category that is already chosen", () => {
    const start = s(["a", "b"]);
    expect(addCategory(start, "a")).toBe(start);
  });

  it("stops at the limit of 50", () => {
    const full = s(Array.from({ length: MAX_SELECTED }, (_, i) => `c${i}`));
    expect(addCategory(full, "one-more")).toBe(full);
    expect(removeCategory(full, "c3").ids).toHaveLength(MAX_SELECTED - 1);
  });

  it("removes a category, and the main one passes to the first that is left", () => {
    expect(removeCategory(s(["a", "b", "c"], "b"), "a")).toEqual({ ids: ["b", "c"], primaryId: "b" });
    expect(removeCategory(s(["a", "b", "c"], "a"), "a")).toEqual({ ids: ["b", "c"], primaryId: "b" });
    expect(removeCategory(s(["a", "b", "c"], "c"), "c")).toEqual({ ids: ["a", "b"], primaryId: "a" });
  });

  it("leaves nothing chosen when the last category is removed", () => {
    expect(removeCategory(s(["a"]), "a")).toEqual({ ids: [], primaryId: null });
  });

  it("does nothing when removing a category that is not chosen", () => {
    const start = s(["a"]);
    expect(removeCategory(start, "zzz")).toBe(start);
  });

  it("toggles a category on and off", () => {
    const on = toggleCategory(EMPTY_SELECTION, "a");
    expect(on.ids).toEqual(["a"]);
    expect(toggleCategory(on, "a")).toEqual(EMPTY_SELECTION);
  });
});

describe("the main category", () => {
  it("can be changed to any chosen category, and only to one that is chosen", () => {
    const start = s(["a", "b", "c"]);
    expect(makeMain(start, "c")).toEqual({ ids: ["a", "b", "c"], primaryId: "c" });
    expect(makeMain(start, "a")).toBe(start);
    expect(makeMain(start, "zzz")).toBe(start);
  });

  it("is always one of the chosen categories (or none when nothing is chosen)", () => {
    let state: Selection = EMPTY_SELECTION;
    for (const id of ["a", "b", "c", "d"]) state = addCategory(state, id);
    state = makeMain(state, "c");
    for (const id of ["c", "a", "d", "b"]) {
      state = removeCategory(state, id);
      expect(state.primaryId === null ? state.ids.length === 0 : state.ids.includes(state.primaryId)).toBe(true);
    }
  });

  it("is listed first, then the others in the order they were chosen", () => {
    expect(orderedIds(s(["a", "b", "c"], "c"))).toEqual(["c", "a", "b"]);
    expect(orderedIds(EMPTY_SELECTION)).toEqual([]);
  });
});

describe("comparing and converting", () => {
  it("compares the categories and the main one, not the order they were chosen in", () => {
    expect(sameSelection(s(["a", "b"], "a"), s(["b", "a"], "a"))).toBe(true);
    expect(sameSelection(s(["a", "b"], "a"), s(["a", "b"], "b"))).toBe(false);
    expect(sameSelection(s(["a"]), s(["a", "b"], "a"))).toBe(false);
    expect(sameSelection(EMPTY_SELECTION, EMPTY_SELECTION)).toBe(true);
  });

  it("reads what the API lists, main category first, however it is ordered", () => {
    expect(selectionFromAssigned([{ id: "m", isPrimary: false }, { id: "e", isPrimary: true }, { id: "a", isPrimary: false }])).toEqual({ ids: ["e", "m", "a"], primaryId: "e" });
    expect(selectionFromAssigned([])).toEqual(EMPTY_SELECTION);
  });

  it("builds the request: main category first, and the main one named", () => {
    expect(toCategoriesPayload(s(["a", "b", "c"], "b"))).toEqual({ categoryIds: ["b", "a", "c"], primaryCategoryId: "b" });
    expect(toCategoriesPayload(EMPTY_SELECTION)).toEqual({ categoryIds: [], primaryCategoryId: null });
  });
});
