import { expect, test, type Locator, type Page } from "@playwright/test";
import { login, OWNER } from "./helpers";

/**
 * A category's page through the real UI: counts, products with and without the subcategories, filters in the address (including an
 * invalid price), adding existing products, and taking products out of the category.
 *
 * Needs a running stack (the app and the StoreForge API) and E2E_DEMO_PASSWORD, like the other specs. It creates two categories and
 * three products whose names start with "ZZ E2E cprod" and removes them again through the same UI.
 */
test.describe.configure({ mode: "serial", timeout: 300_000 });

const stamp = `ZZ E2E cprod ${Date.now()}`;
const parent = `${stamp} Parent`;
const child = `${stamp} Child`;
const products = { inParent: `${stamp} Alpha`, inChild: `${stamp} Beta`, loose: `${stamp} Gamma` };

const hydrated = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.dataset.area ?? null)).toBe("merchant");
const treeRow = (page: Page, name: string): Locator => page.getByRole("treeitem").filter({ hasText: name });
const tableRow = (page: Page, name: string): Locator => page.getByRole("row").filter({ hasText: name });
const count = (page: Page, label: string) => page.locator("dl > div").filter({ hasText: label }).locator("dd");

async function newCategory(page: Page, name: string, under?: string) {
  await page.goto("/dashboard/categories");
  await hydrated(page);
  if (under) {
    await page.getByRole("button", { name: "Expand all" }).click().catch(() => {});
    await treeRow(page, under).getByRole("button", { name: `Actions for ${under}` }).click();
    await page.getByRole("menuitem", { name: "Add subcategory" }).click();
  } else await page.getByRole("button", { name: /add category/i }).first().click();
  await page.getByRole("dialog").locator("#cat-name").fill(name);
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 30_000 });
}

async function newProduct(page: Page, name: string, price: string, sku: string, inCategoryPath?: string) {
  await page.goto("/dashboard/products/new");
  await hydrated(page);
  await page.locator("#name").fill(name);
  await page.locator("#price").fill(price);
  await page.locator("#sku").fill(sku);
  if (inCategoryPath) {
    await page.locator("#categories").click();
    await page.getByPlaceholder("Search categories…").fill(inCategoryPath.split(" › ").at(-1)!);
    await page.getByRole("option", { name: inCategoryPath }).click();
    await page.keyboard.press("Escape");
  }
  await page.getByRole("button", { name: "Create product" }).click();
  await page.waitForURL(/\/dashboard\/products\/[0-9a-f-]{36}$/);
}

test("a category's products: counts, subcategories, filters, adding, and removing", async ({ page }) => {
  await login(page, OWNER);
  const createdCategories: string[] = [];
  try {
    await newCategory(page, parent);
    createdCategories.push(parent);
    await newCategory(page, child, parent);
    createdCategories.push(child);
    await newProduct(page, products.inParent, "100", "CP-A", parent);
    await newProduct(page, products.inChild, "300", "CP-B", `${parent} › ${child}`);
    await newProduct(page, products.loose, "50", "CP-C");

    // The tree links to the category's page.
    await page.goto("/dashboard/categories");
    await hydrated(page);
    await treeRow(page, parent).getByRole("link", { name: parent }).click();
    await page.waitForURL(/\/dashboard\/categories\/[0-9a-f-]{36}/);
    await expect(page.getByRole("heading", { name: parent })).toBeVisible();
    await expect(page.getByRole("navigation", { name: "Subcategories" })).toContainText(child);

    // Counts, and the list without and with the subcategories.
    await expect(count(page, "In this category")).toHaveText("1");
    await expect(count(page, "Including subcategories")).toHaveText("2");
    await expect(tableRow(page, products.inParent)).toBeVisible();
    await expect(tableRow(page, products.inChild)).toHaveCount(0);
    await page.getByRole("switch", { name: "Include products from subcategories" }).click();
    await page.waitForURL(/sub=1/);
    await expect(tableRow(page, products.inChild)).toBeVisible();
    await expect(tableRow(page, products.inChild)).toContainText("From a subcategory");

    // Filters live in the address; an invalid price is ignored with a notice and the rest still applies.
    const url = new URL(page.url());
    await page.goto(`${url.pathname}?sub=1&min=abc&sort=price&dir=desc`);
    await expect(page.getByRole("status")).toContainText("was ignored");
    await expect(tableRow(page, products.inParent)).toBeVisible();
    await page.goto(`${url.pathname}?sub=1&min=200`);
    await expect(tableRow(page, products.inChild)).toBeVisible();
    await expect(tableRow(page, products.inParent)).toHaveCount(0);
    await page.goto(`${url.pathname}?sub=1&sku=CP-A`);
    await expect(tableRow(page, products.inParent)).toBeVisible();
    await expect(tableRow(page, products.inChild)).toHaveCount(0);
    await page.goto(`${url.pathname}?sub=1&min=500`);
    await expect(page.getByText("No products match")).toBeVisible();

    // Add an existing product that is not in the category yet.
    await page.goto(url.pathname);
    await hydrated(page);
    await page.getByRole("button", { name: "Add products" }).click();
    await page.getByLabel("Search products to add").fill(products.loose);
    await expect(page.getByLabel(`Add ${products.inParent}`)).toHaveCount(0); // already in the category
    await page.getByLabel(`Add ${products.loose}`).check();
    await page.getByRole("dialog").getByRole("button", { name: /^Add 1 product$/ }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 30_000 });
    await expect(count(page, "In this category")).toHaveText("2");
    await expect(tableRow(page, products.loose)).toBeVisible();

    // Take one out of the category (the product itself is kept).
    await tableRow(page, products.loose).getByRole("button", { name: `Actions for ${products.loose}` }).click();
    await page.getByRole("menuitem", { name: "Remove from this category" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove from category" }).click();
    await expect(tableRow(page, products.loose)).toHaveCount(0, { timeout: 30_000 });
    await expect(count(page, "In this category")).toHaveText("1");

    // Several at once: select all on the page and remove them.
    await page.getByRole("checkbox", { name: "Select all products on this page" }).check();
    await expect(page.getByRole("region", { name: "Bulk actions" })).toContainText("1 selected");
    await page.getByRole("button", { name: "Remove from this category" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Remove from category" }).click();
    await expect(page.getByText("No products in this category yet")).toBeVisible({ timeout: 30_000 });
  } finally {
    for (const name of Object.values(products)) {
      await page.goto(`/dashboard/products?q=${encodeURIComponent(name)}`);
      if (await tableRow(page, name).count()) {
        await tableRow(page, name).getByRole("button", { name: `Actions for ${name}` }).click();
        await page.getByRole("menuitem", { name: "Delete" }).click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
        await expect(tableRow(page, name)).toHaveCount(0, { timeout: 30_000 });
      }
    }
    await page.goto("/dashboard/categories");
    await hydrated(page);
    await page.getByRole("button", { name: "Expand all" }).click().catch(() => {});
    for (const name of [...createdCategories].reverse()) {
      if (await treeRow(page, name).count()) {
        await treeRow(page, name).getByRole("button", { name: `Actions for ${name}` }).click();
        await page.getByRole("menuitem", { name: "Delete" }).click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Delete category" }).click();
        await expect(treeRow(page, name)).toHaveCount(0, { timeout: 30_000 });
      }
    }
  }
});
