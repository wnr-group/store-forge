import { expect, test, type Locator, type Page } from "@playwright/test";
import { login, OWNER } from "./helpers";

/**
 * Deleting a category with contents, through the real UI, from both places that offer it: the category tree and the category's own page.
 * The two share one dialog. The admin chooses where subcategories and products go, Delete stays unavailable until every needed choice is
 * made, and one request moves the contents and deletes the category together.
 *
 * NOT RUN YET. This needs a LOCAL stack with a dedicated database: the app on localhost:3000, the StoreForge API on localhost:4000 over a
 * local or dedicated dev database with a seeded test organization, a dedicated test account, and E2E_DEMO_PASSWORD. It must never be pointed
 * at a hosted or production database (see docs/CATEGORY_BROWSER_TESTING.md). Everything it creates is named "ZZ E2E delete ..." and
 * removed again through the same UI.
 */
test.describe.configure({ mode: "serial", timeout: 240_000 });

const stamp = `ZZ E2E delete ${Date.now()}`;
const names = {
  a: `${stamp} A`, // deleted from the tree: has 2 subcategories and 2 products
  a1: `${stamp} A1`,
  a2: `${stamp} A2`,
  keep: `${stamp} Keep`, // receives the products
  b: `${stamp} B`, // deleted from its own page: has 1 product
  empty: `${stamp} Empty`,
  pa: `${stamp} Product In A`,
  pb: `${stamp} Product In B`,
};

const row = (page: Page, name: string): Locator => page.getByRole("treeitem").filter({ hasText: name });
const hydrated = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.dataset.area ?? null)).toBe("merchant");

async function newCategory(page: Page, name: string, parent?: string) {
  await page.goto("/dashboard/categories");
  await hydrated(page);
  if (parent) {
    await row(page, parent).getByRole("button", { name: `Actions for ${parent}` }).click();
    await page.getByRole("menuitem", { name: "Add subcategory" }).click();
  } else await page.getByRole("button", { name: /add category/i }).first().click();
  await page.getByRole("dialog").locator("#cat-name").fill(name);
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 30_000 });
}

async function newProduct(page: Page, name: string, sku: string, categoryPath: string) {
  await page.goto("/dashboard/products/new");
  await hydrated(page);
  await page.locator("#name").fill(name);
  await page.locator("#price").fill("10");
  await page.locator("#sku").fill(sku);
  await page.locator("#categories").click();
  await page.getByPlaceholder("Search categories…").fill(categoryPath.split(" › ").at(-1)!);
  await page.getByRole("option", { name: categoryPath }).click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "Create product" }).click();
  await page.waitForURL(/\/dashboard\/products\/[0-9a-f-]{36}$/);
}

async function choose(dialog: Locator, select: string, categoryName: string) {
  await dialog.locator(select).click();
  await dialog.page().getByPlaceholder("Search categories…").fill(categoryName);
  await dialog.page().getByRole("option", { name: new RegExp(`${categoryName}$`) }).first().click();
}

test("delete a category with contents from the tree and from its page", async ({ page }) => {
  await login(page, OWNER);
  const created: string[] = [];
  try {
    for (const [name, parent] of [[names.a], [names.a1, names.a], [names.a2, names.a], [names.keep], [names.b], [names.empty]] as [string, string?][]) {
      await newCategory(page, name, parent);
      created.push(name);
    }
    await newProduct(page, names.pa, "DEL-A", names.a);
    await newProduct(page, names.pb, "DEL-B", names.b);

    // From the tree: the dialog names what is inside, and Delete waits for the choices.
    await page.goto("/dashboard/categories");
    await hydrated(page);
    await row(page, names.a).getByRole("button", { name: `Actions for ${names.a}` }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    const dialog = page.getByRole("alertdialog");
    await expect(dialog).toContainText("2 subcategories");
    await expect(dialog).toContainText("1 product");
    const del = dialog.getByRole("button", { name: "Delete category" });
    await expect(del).toBeDisabled();
    await dialog.getByLabel("Move to the top level").check();
    await expect(del).toBeDisabled(); // the products still need an answer
    await dialog.getByLabel("Move them to another category").check();
    await expect(del).toBeDisabled(); // and a category must be named
    // The category being deleted, and what is inside it, is not offered for the subcategories.
    await choose(dialog, "#delete-products-target", names.keep);
    await expect(dialog).toContainText(`"${names.a}" will be deleted.`);
    await expect(del).toBeEnabled();
    await del.click();
    await expect(page.getByRole("alertdialog")).toHaveCount(0, { timeout: 30_000 });
    await expect(row(page, names.a)).toHaveCount(0);
    await page.getByRole("button", { name: "Expand all" }).click().catch(() => {});
    await expect(row(page, names.a1)).toBeVisible(); // moved to the top level, not deleted
    await expect(row(page, names.a2)).toBeVisible();

    // The product moved: it is in the receiving category.
    await page.goto("/dashboard/categories");
    await row(page, names.keep).getByRole("link", { name: names.keep }).click();
    await expect(page.getByText(names.pa)).toBeVisible();

    // From the category's own page: the same dialog, and afterwards the page is gone.
    await page.goto("/dashboard/categories");
    await row(page, names.b).getByRole("link", { name: names.b }).click();
    await page.getByRole("button", { name: "Delete category" }).click();
    const own = page.getByRole("alertdialog");
    await expect(own).toContainText("1 product");
    await own.getByLabel("Only take them out of this category").check();
    await expect(own).toContainText("1 product will have no category");
    await own.getByRole("button", { name: "Delete category" }).click();
    await page.waitForURL(/\/dashboard\/categories$/, { timeout: 30_000 });
    await expect(row(page, names.b)).toHaveCount(0);

    // An empty category is a plain confirmation.
    await row(page, names.empty).getByRole("button", { name: `Actions for ${names.empty}` }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    await expect(page.getByRole("alertdialog")).toContainText("This category is empty");
    await page.getByRole("alertdialog").getByRole("button", { name: "Delete category" }).click();
    await expect(row(page, names.empty)).toHaveCount(0, { timeout: 30_000 });
  } finally {
    for (const name of [names.pa, names.pb]) {
      await page.goto(`/dashboard/products?q=${encodeURIComponent(name)}`);
      const tableRow = page.getByRole("row").filter({ hasText: name });
      if (await tableRow.count()) {
        await tableRow.getByRole("button", { name: `Actions for ${name}` }).click();
        await page.getByRole("menuitem", { name: "Delete" }).click();
        await page.getByRole("alertdialog").getByRole("button", { name: "Delete" }).click();
        await expect(tableRow).toHaveCount(0, { timeout: 30_000 });
      }
    }
    await page.goto("/dashboard/categories");
    await hydrated(page);
    await page.getByRole("button", { name: "Expand all" }).click().catch(() => {});
    for (const name of [...created].reverse()) {
      if (await row(page, name).count()) {
        await row(page, name).getByRole("button", { name: `Actions for ${name}` }).click();
        await page.getByRole("menuitem", { name: "Delete" }).click();
        const d = page.getByRole("alertdialog");
        await d.getByRole("button", { name: "Delete category" }).click();
        await expect(row(page, name)).toHaveCount(0, { timeout: 30_000 });
      }
    }
  }
});
