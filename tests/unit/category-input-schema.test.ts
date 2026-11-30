import { describe, expect, it } from "vitest";
import { categoryInputSchema } from "@/lib/validations/catalog";

const parse = (input: object) => categoryInputSchema.safeParse({ name: "Shoes", ...input });
const message = (input: object) => {
  const r = parse(input);
  return r.success ? null : r.error.issues[0].message;
};

describe("categoryInputSchema", () => {
  it("fills in the defaults: top level, order 0, active, no image", () => {
    const r = parse({});
    expect(r.success && r.data).toMatchObject({ name: "Shoes", parentId: null, displayOrder: 0, isActive: true, imagePath: null });
  });

  it("accepts a complete category", () => {
    const r = parse({ slug: "shoes", description: "Footwear", parentId: "11111111-1111-4111-8111-111111111111", displayOrder: 5, isActive: false, imagePath: "t/categories/c/a.png" });
    expect(r.success).toBe(true);
  });

  it("accepts the edges of the display order", () => {
    expect(parse({ displayOrder: 0 }).success).toBe(true);
    expect(parse({ displayOrder: 100_000 }).success).toBe(true);
  });

  it("rejects a display order that is negative, too big, fractional or not a number", () => {
    expect(message({ displayOrder: -1 })).toBe("Display order must be 0 or higher.");
    expect(message({ displayOrder: 100_001 })).toMatch(/at most 100000/);
    expect(message({ displayOrder: 1.5 })).toBe("Display order must be a whole number.");
    expect(message({ displayOrder: Number.NaN })).toBe("Display order must be a whole number.");
    expect(message({ displayOrder: "3" })).toBe("Display order must be a whole number.");
  });

  it("rejects a status that is not true or false", () => {
    expect(message({ isActive: "yes" })).toBe("Choose whether the category is active.");
  });

  it("rejects an image path that is far too long, and accepts none", () => {
    expect(parse({ imagePath: "x".repeat(301) }).success).toBe(false);
    expect(parse({ imagePath: null }).success).toBe(true);
  });

  it("still requires a name and a valid parent id and slug", () => {
    expect(parse({ name: "   " }).success).toBe(false);
    expect(message({ parentId: "nope" })).toBe("Please select a valid parent category.");
    expect(parse({ slug: "Not Valid" }).success).toBe(false);
  });
});
