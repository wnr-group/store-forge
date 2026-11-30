import { expect, test, type Locator, type Page } from "@playwright/test";
import { login, OWNER } from "./helpers";

/**
 * The category tree of the dashboard, through the real UI: nesting four levels deep, expanding and collapsing (mouse and keyboard),
 * search, the single-branch view, activating and deactivating, and that a category with subcategories cannot be deleted before the admin chooses where they go.
 *
 * Needs a running stack (the app and the StoreForge API) and E2E_DEMO_PASSWORD, like the other specs. It creates a few categories whose
 * names start with "ZZ E2E tree" and removes them again through the same UI, leaf first. A leftover from an earlier run is reported,
 * not deleted silently.
 */
test.describe.configure({ mode: "serial", timeout: 180_000 });

const stamp = `ZZ E2E tree ${Date.now()}`;
const names = { root: `${stamp} Root`, child: `${stamp} Child`, grandchild: `${stamp} Grandchild`, deep: `${stamp} Deep` };

const row = (page: Page, name: string): Locator => page.getByRole("treeitem").filter({ hasText: name });
const hydrated = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.dataset.area ?? null)).toBe("merchant");

async function save(page: Page, name: string) {
  const dialog = page.getByRole("dialog");
  await dialog.locator("#cat-name").fill(name);
  await dialog.getByRole("button", { name: "Save" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0, { timeout: 30_000 });
}

async function addSubcategory(page: Page, parent: string, name: string) {
  await row(page, parent).getByRole("button", { name: `Actions for ${parent}` }).click();
  await page.getByRole("menuitem", { name: "Add subcategory" }).click();
  await save(page, name);
  await expect(row(page, name)).toBeVisible();
}

async function remove(page: Page, name: string) {
  await row(page, name).getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete category" }).click();
  await expect(row(page, name)).toHaveCount(0, { timeout: 30_000 });
}

test("nested categories, keyboard and mouse expand/collapse, search, focus, activate, and a refused delete", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/dashboard/categories");
  await hydrated(page);
  expect(await page.getByRole("treeitem").filter({ hasText: "ZZ E2E tree" }).count(), "no leftover test category from an earlier run").toBe(0);

  const created: string[] = [];
  try {
    // 1. Four levels deep, each level created from its parent's menu.
    await page.getByRole("button", { name: /add category/i }).first().click();
    await save(page, names.root);
    created.push(names.root);
    await expect(row(page, names.root)).toBeVisible();
    for (const [parent, child] of [
      [names.root, names.child],
      [names.child, names.grandchild],
      [names.grandchild, names.deep],
    ]) {
      await addSubcategory(page, parent, child);
      created.push(child);
    }
    await expect(row(page, names.root)).toHaveAttribute("aria-level", "1");
    await expect(row(page, names.deep)).toHaveAttribute("aria-level", "4");

    // 2. Keyboard: Left closes a branch, Right opens it, Left on a closed child goes to its parent.
    await row(page, names.root).focus();
    await page.keyboard.press("ArrowLeft");
    await expect(row(page, names.root)).toHaveAttribute("aria-expanded", "false");
    await expect(row(page, names.child)).toHaveCount(0);
    await page.keyboard.press("ArrowRight");
    await expect(row(page, names.root)).toHaveAttribute("aria-expanded", "true");
    await page.keyboard.press("ArrowDown");
    await expect(row(page, names.child)).toBeFocused();
    await page.keyboard.press("ArrowLeft"); // child is open: this closes it
    await page.keyboard.press("ArrowLeft"); // closed: this goes to the parent
    await expect(row(page, names.root)).toBeFocused();

    // 3. Mouse: Expand all opens every level, Collapse all closes them.
    await page.getByRole("button", { name: "Expand all" }).click();
    await expect(row(page, names.deep)).toBeVisible();
    await page.getByRole("button", { name: "Collapse all" }).click();
    await expect(row(page, names.child)).toHaveCount(0);

    // 4. Search keeps the path to the match, with every level open.
    await page.getByRole("textbox", { name: "Search categories" }).fill("Deep");
    await page.waitForURL(/q=Deep/);
    await expect(row(page, names.deep)).toBeVisible();
    await expect(row(page, names.root)).toBeVisible();
    await expect(page.getByText(/matches? "Deep"/)).toBeVisible();
    await page.getByRole("textbox", { name: "Search categories" }).fill("");
    await page.waitForURL((url) => !url.searchParams.has("q"));

    // 5. Switch a category off and on.
    await page.getByRole("button", { name: "Expand all" }).click();
    await row(page, names.deep).getByRole("button", { name: `Actions for ${names.deep}` }).click();
    await page.getByRole("menuitem", { name: "Deactivate" }).click();
    await expect(row(page, names.deep)).toContainText("Inactive");
    await row(page, names.deep).getByRole("button", { name: `Actions for ${names.deep}` }).click();
    await page.getByRole("menuitem", { name: "Activate" }).click();
    await expect(row(page, names.deep)).not.toContainText("Inactive");

    // 6. Open one branch: the path is shown, and the branch is all there is.
    await row(page, names.child).getByRole("button", { name: `Actions for ${names.child}` }).click();
    await page.getByRole("menuitem", { name: "Show only this branch" }).click();
    await page.waitForURL(/focus=/);
    await expect(page.getByRole("navigation", { name: "breadcrumb" })).toContainText(names.root);
    await expect(row(page, names.root)).toHaveCount(0);
    await expect(row(page, names.child)).toBeVisible();
    await page.getByRole("link", { name: "All categories" }).click();
    await page.waitForURL((url) => !url.searchParams.has("focus"));

    // 7. A category with subcategories is not deleted until the admin says where they go: Delete stays unavailable, then Cancel changes nothing.
    await row(page, names.root).getByRole("button", { name: `Actions for ${names.root}` }).click();
    await page.getByRole("menuitem", { name: "Delete" }).click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("1 subcategory");
    await expect(confirm.getByRole("button", { name: "Delete category" })).toBeDisabled();
    await confirm.getByRole("button", { name: "Cancel" }).click();
    await expect(row(page, names.root)).toBeVisible();
  } finally {
    // Leaf first: a category with subcategories cannot be deleted.
    await page.goto("/dashboard/categories");
    await hydrated(page);
    await page.getByRole("button", { name: "Expand all" }).click().catch(() => {});
    for (const name of [...created].reverse()) {
      if (await row(page, name).count()) await remove(page, name);
    }
  }
});
