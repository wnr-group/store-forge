import { expect, test, type Locator, type Page } from "@playwright/test";
import { login, OWNER } from "./helpers";

/**
 * Categories in the product form through the real UI: a product in three nested categories (Electronics > Mobiles > Android style),
 * chosen by search and by browsing, shown as chips with their complete paths, a main category, removing one, and the saved result after
 * a reload. A product edit that changes nothing about the categories leaves them alone.
 *
 * Needs a running stack (the app and the StoreForge API) and E2E_DEMO_PASSWORD, like the other specs. It creates one product and three
 * categories whose names start with "ZZ E2E pcat" and removes them again through the same UI.
 */
test.describe.configure({ mode: "serial", timeout: 240_000 });

const stamp = `ZZ E2E pcat ${Date.now()}`;
const root = `${stamp} Electronics`;
const mid = `${stamp} Mobiles`;
const leaf = `${stamp} Android`;
const productName = `${stamp} Phone`;

const hydrated = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.dataset.area ?? null)).toBe("merchant");
const row = (page: Page, name: string): Locator => page.getByRole("treeitem").filter({ hasText: name });
const chips = (page: Page) => page.getByRole("list", { name: "Selected categories" }).getByRole("listitem");
const search = (page: Page) => page.getByPlaceholder("Search categories…");

async function addCategory(page: Page, name: string, parent?: string) {
  await page.goto("/dashboard/categories");
  await hydrated(page);
  if (parent) {
    await page.getByRole("button", { name: "Expand all" }).click().catch(() => {});
    await row(page, parent).getByRole("button", { name: `Actions for ${parent}` }).click();
    await page.getByRole("menuitem", { name: "Add subcategory" }).click();
  } else await page.getByRole("button", { name: /add category/i }).first().click();
  await page.getByRole("dialog").locator("#cat-name").fill(name);
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 30_000 });
}

async function removeCategory(page: Page, name: string) {
  await row(page, name).getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete category" }).click();
  await expect(row(page, name)).toHaveCount(0, { timeout: 30_000 });
}

test("a product in three nested categories: chosen, shown with paths, main changed, one removed, saved and reloaded", async ({ page }) => {
  await login(page, OWNER);
  const createdCategories: string[] = [];
  let productUrl: string | null = null;
  try {
    // Three nested categories to choose from.
    await addCategory(page, root);
    createdCategories.push(root);
    await addCategory(page, mid, root);
    createdCategories.push(mid);
    await addCategory(page, leaf, mid);
    createdCategories.push(leaf);

    // A new product: nothing chosen yet.
    await page.goto("/dashboard/products/new");
    await hydrated(page);
    await expect(page.getByText("Uncategorised")).toBeVisible();
    await page.locator("#name").fill(productName);
    await page.locator("#price").fill("999");

    // Choose the deepest category by searching, the middle one by browsing, and the top one by searching again.
    await page.locator("#categories").click();
    await search(page).fill(`${stamp} android`);
    await page.getByRole("option", { name: `${root} › ${mid} › ${leaf}` }).click();
    await search(page).fill("");
    await page.getByRole("button", { name: `Expand ${root}` }).click();
    await page.getByRole("option", { name: `${root} › ${mid}` }).click();
    await search(page).fill(`${stamp} electronics`);
    await page.getByRole("option", { name: root, exact: true }).click();
    await page.keyboard.press("Escape");

    // Chips with complete paths; the first one chosen is the main category.
    await expect(chips(page)).toHaveCount(3);
    await expect(chips(page).first()).toContainText(`${root} › ${mid} › ${leaf}`);
    await expect(chips(page).first()).toContainText("Main");

    // Change the main category, then remove one.
    await page.getByRole("button", { name: `Make ${root} the main category` }).click();
    await expect(chips(page).filter({ hasText: "Main" })).toContainText(root);
    await page.getByRole("button", { name: `Remove ${root} › ${mid}` }).click();
    await expect(chips(page)).toHaveCount(2);

    await page.getByRole("button", { name: "Create product" }).click();
    await page.waitForURL(/\/dashboard\/products\/[0-9a-f-]{36}$/);
    productUrl = page.url();

    // What was saved is what comes back after a reload.
    await page.reload();
    await hydrated(page);
    await expect(chips(page)).toHaveCount(2);
    await expect(chips(page).first()).toContainText(root);
    await expect(chips(page).first()).toContainText("Main");
    await expect(chips(page).nth(1)).toContainText(`${root} › ${mid} › ${leaf}`);

    // An edit that does not touch the categories keeps them.
    await page.locator("#shortDescription").fill("A phone");
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Changes saved")).toBeVisible();
    await page.reload();
    await hydrated(page);
    await expect(chips(page)).toHaveCount(2);

    // Remove the rest: the product becomes uncategorised.
    await page.getByRole("button", { name: `Remove ${root} › ${mid} › ${leaf}` }).click();
    await page.getByRole("button", { name: `Remove ${root}` }).click();
    await expect(page.getByText("Uncategorised")).toBeVisible();
    await page.getByRole("button", { name: "Save changes" }).click();
    await expect(page.getByText("Changes saved")).toBeVisible();
    await page.reload();
    await hydrated(page);
    await expect(page.getByText("Uncategorised")).toBeVisible();
  } finally {
    if (productUrl) {
      await page.goto(productUrl);
      await page.getByRole("button", { name: "Delete product" }).click();
      await page.getByRole("alertdialog").getByRole("button", { name: "Delete product" }).click();
      await page.waitForURL(/\/dashboard\/products$/);
    }
    await page.goto("/dashboard/categories");
    await hydrated(page);
    await page.getByRole("button", { name: "Expand all" }).click().catch(() => {});
    for (const name of [...createdCategories].reverse()) {
      if (await row(page, name).count()) await removeCategory(page, name);
    }
  }
});
