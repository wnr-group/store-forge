import { describe, expect, it } from "vitest";
import {
  childrenExcluded,
  describeResult,
  EMPTY_CHOICE,
  isEmpty,
  isReady,
  productsExcluded,
  summarize,
  toDeleteChoice,
  type Dependencies,
  type DeletionChoice,
} from "@/lib/categories/deletion";

const deps = (childCount: number, productCount: number, uncategorisedIfRemoved = 0): Dependencies => ({ childCount, productCount, uncategorisedIfRemoved });
const choice = (over: Partial<DeletionChoice>): DeletionChoice => ({ ...EMPTY_CHOICE, ...over });
const label = (id: string) => ({ m: "Electronics › Mobiles", t: "Electronics" })[id] ?? id;

describe("which choices are needed, and when Delete is available", () => {
  it("needs nothing for an empty category", () => {
    expect(isEmpty(deps(0, 0))).toBe(true);
    expect(isReady(deps(0, 0), EMPTY_CHOICE)).toBe(true);
    expect(toDeleteChoice(deps(0, 0), EMPTY_CHOICE)).toEqual({});
  });

  it("does not pick anything for the admin: nothing is ready until every needed choice is made", () => {
    expect(isReady(deps(2, 0), EMPTY_CHOICE)).toBe(false);
    expect(isReady(deps(0, 3), EMPTY_CHOICE)).toBe(false);
    expect(isReady(deps(2, 3), choice({ children: "root" }))).toBe(false);
    expect(isReady(deps(2, 3), choice({ products: "none" }))).toBe(false);
    expect(isReady(deps(2, 3), choice({ children: "root", products: "none" }))).toBe(true);
  });

  it("needs a category to be named when 'another category' is chosen", () => {
    expect(isReady(deps(1, 0), choice({ children: "category" }))).toBe(false);
    expect(isReady(deps(1, 0), choice({ children: "category", childrenTarget: "t" }))).toBe(true);
    expect(isReady(deps(0, 1), choice({ products: "category" }))).toBe(false);
    expect(isReady(deps(0, 1), choice({ products: "category", productsTarget: "t" }))).toBe(true);
  });

  it("does not ask about a kind of content the category does not have", () => {
    expect(isReady(deps(0, 4), choice({ products: "none" }))).toBe(true);
    expect(isReady(deps(5, 0), choice({ children: "root" }))).toBe(true);
  });
});

describe("the request that is sent", () => {
  it("names the top level and 'nowhere' in the API's words, and only for what exists", () => {
    expect(toDeleteChoice(deps(2, 3), choice({ children: "root", products: "none" }))).toEqual({ childrenTo: "root", productsTo: "none" });
    expect(toDeleteChoice(deps(2, 0), choice({ children: "root", products: "none" }))).toEqual({ childrenTo: "root" });
    expect(toDeleteChoice(deps(0, 3), choice({ children: "root", products: "none" }))).toEqual({ productsTo: "none" });
  });

  it("sends the chosen category for either kind", () => {
    expect(toDeleteChoice(deps(1, 1), choice({ children: "category", childrenTarget: "m", products: "category", productsTarget: "t" }))).toEqual({ childrenTo: "m", productsTo: "t" });
  });
});

describe("where things cannot go", () => {
  const rows = [
    { id: "e", name: "Electronics", parentId: null },
    { id: "m", name: "Mobiles", parentId: "e" },
    { id: "a", name: "Android", parentId: "m" },
    { id: "l", name: "Laptops", parentId: "e" },
  ];

  it("keeps the subcategories out of the category and everything inside it, at any depth", () => {
    expect([...childrenExcluded(rows, "m")].sort()).toEqual(["a", "m"]);
    expect([...childrenExcluded(rows, "e")].sort()).toEqual(["a", "e", "l", "m"]);
    expect([...childrenExcluded(rows, "l")]).toEqual(["l"]);
  });

  it("keeps the products out of the category itself only: a category inside it is fine, because its subcategories move out", () => {
    expect([...productsExcluded("m")]).toEqual(["m"]);
  });
});

describe("the sentence that says what Delete will do", () => {
  it("is empty until the choices are made", () => {
    expect(summarize("Android", deps(1, 1), EMPTY_CHOICE, label)).toBe("");
  });

  it("says the subcategories and products move, and where", () => {
    expect(summarize("Android", deps(3, 12), choice({ children: "root", products: "category", productsTarget: "m" }), label)).toBe(
      '"Android" will be deleted. Its 3 subcategories (with everything inside them) will move to the top level. Its 12 products will be moved to "Electronics › Mobiles".',
    );
  });

  it("uses the singular for one, and names the category the subcategories go into", () => {
    expect(summarize("Android", deps(1, 1), choice({ children: "category", childrenTarget: "t", products: "category", productsTarget: "t" }), label)).toBe(
      '"Android" will be deleted. Its 1 subcategory (with everything inside it) will move to "Electronics". Its 1 product will be moved to "Electronics".',
    );
  });

  it("warns how many products would be left without a category when they are only taken out", () => {
    expect(summarize("Android", deps(0, 5, 2), choice({ products: "none" }), label)).toBe(
      '"Android" will be deleted. Its 5 products will only be taken out of it and stay in their other categories. 2 products will have no category.',
    );
    expect(summarize("Android", deps(0, 5, 0), choice({ products: "none" }), label)).not.toContain("no category");
  });

  it("is a plain sentence for an empty category", () => {
    expect(summarize("Android", deps(0, 0), EMPTY_CHOICE, label)).toBe('"Android" will be deleted.');
  });
});

describe("the message after a delete", () => {
  it("lists only what happened", () => {
    expect(describeResult({ movedChildren: 0, movedProducts: 0, detachedProducts: 0, uncategorisedProducts: 0 })).toBe("Category deleted");
    expect(describeResult({ movedChildren: 2, movedProducts: 7, detachedProducts: 0, uncategorisedProducts: 0 })).toBe("Category deleted. 2 subcategories moved, 7 products moved.");
    expect(describeResult({ movedChildren: 1, movedProducts: 0, detachedProducts: 1, uncategorisedProducts: 1 })).toBe("Category deleted. 1 subcategory moved, 1 product taken out.");
  });
});
