import { expect, test, type Locator, type Page } from "@playwright/test";
import { heroPng } from "./fixtures";
import { login, OWNER } from "./helpers";

/**
 * The category form through the real UI: an image uploaded through the backend's signed-URL flow, a parent chosen from the
 * searchable selector (by search, with its complete path), display order, the active switch, editing and moving a category, and a
 * slug that is already taken.
 *
 * Needs a running stack (the app and the StoreForge API) and E2E_DEMO_PASSWORD, like the other specs. It creates two categories whose
 * names start with "ZZ E2E form" and removes them again through the same UI, the subcategory first.
 */
test.describe.configure({ mode: "serial", timeout: 180_000 });

const stamp = `ZZ E2E form ${Date.now()}`;
const parentName = `${stamp} Parent`;
const childName = `${stamp} Child`;

const row = (page: Page, name: string): Locator => page.getByRole("treeitem").filter({ hasText: name });
const dialog = (page: Page) => page.getByRole("dialog");
const hydrated = (page: Page) => expect.poll(() => page.evaluate(() => document.documentElement.dataset.area ?? null)).toBe("merchant");

async function save(page: Page) {
  await dialog(page).getByRole("button", { name: "Save" }).click();
  await expect(dialog(page)).toHaveCount(0, { timeout: 30_000 });
}

async function remove(page: Page, name: string) {
  await row(page, name).getByRole("button", { name: `Actions for ${name}` }).click();
  await page.getByRole("menuitem", { name: "Delete" }).click();
  await page.getByRole("alertdialog").getByRole("button", { name: "Delete category" }).click();
  await expect(row(page, name)).toHaveCount(0, { timeout: 30_000 });
}

test("create with an image and a parent chosen by search, edit and move it, and a taken slug", async ({ page }) => {
  await login(page, OWNER);
  await page.goto("/dashboard/categories");
  await hydrated(page);
  expect(await page.getByRole("treeitem").filter({ hasText: "ZZ E2E form" }).count(), "no leftover test category from an earlier run").toBe(0);

  const created: string[] = [];
  try {
    // 1. A top-level category with just a name.
    await page.getByRole("button", { name: /add category/i }).first().click();
    await dialog(page).locator("#cat-name").fill(parentName);
    await expect(dialog(page).locator("#cat-slug")).toHaveAttribute("placeholder", /zz-e2e-form/);
    await save(page);
    created.push(parentName);
    await expect(row(page, parentName)).toBeVisible();

    // 2. A new category with an image, a parent found by searching its name, a display order and switched off.
    await page.getByRole("button", { name: /add category/i }).first().click();
    await dialog(page).locator("#cat-name").fill(childName);
    await page.locator('input[type="file"][aria-label="Category image"]').setInputFiles(heroPng());
    await expect(dialog(page).getByRole("button", { name: "Save" })).toBeEnabled({ timeout: 30_000 });
    await expect(dialog(page).getByRole("img")).toBeVisible();

    await dialog(page).locator("#cat-parent").click();
    await page.getByPlaceholder("Search categories…").fill("form parent");
    await page.getByRole("option", { name: parentName }).click();
    await expect(dialog(page).locator("#cat-parent")).toContainText(parentName);

    await dialog(page).locator("#cat-order").fill("7");
    await dialog(page).getByRole("switch", { name: "Active" }).click();
    await save(page);
    created.push(childName);
    await expect(row(page, childName)).toBeVisible();
    await expect(row(page, childName)).toHaveAttribute("aria-level", "2");
    await expect(row(page, childName)).toContainText("Inactive");

    // 3. Edit: the form shows what was saved; move it to the top level and remove the image.
    await row(page, childName).getByRole("button", { name: `Actions for ${childName}` }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    await expect(dialog(page).locator("#cat-order")).toHaveValue("7");
    await expect(dialog(page).getByRole("img")).toBeVisible();
    await expect(dialog(page).locator("#cat-parent")).toContainText(parentName);
    // A category cannot be its own parent: it is not offered.
    await dialog(page).locator("#cat-parent").click();
    await page.getByPlaceholder("Search categories…").fill("form child");
    await expect(page.getByRole("option")).toHaveCount(0);
    await page.getByPlaceholder("Search categories…").fill("");
    await page.getByRole("option", { name: "None (top level)" }).click();
    await dialog(page).getByRole("button", { name: "Remove image" }).click();
    await save(page);
    await expect(row(page, childName)).toHaveAttribute("aria-level", "1");

    // 4. A slug that is already taken is refused under the slug field, and nothing is created.
    await row(page, parentName).getByRole("button", { name: `Actions for ${parentName}` }).click();
    await page.getByRole("menuitem", { name: "Edit" }).click();
    const parentSlug = await dialog(page).locator("#cat-slug").inputValue();
    await dialog(page).getByRole("button", { name: "Cancel" }).click();
    await page.getByRole("button", { name: /add category/i }).first().click();
    await dialog(page).locator("#cat-name").fill(`${stamp} Duplicate`);
    await dialog(page).locator("#cat-slug").fill(parentSlug);
    await dialog(page).getByRole("button", { name: "Save" }).click();
    await expect(dialog(page).locator("#cat-slug-msg")).toContainText(/already/i);
    await expect(dialog(page)).toBeVisible();
    await dialog(page).getByRole("button", { name: "Cancel" }).click();
    await expect(row(page, `${stamp} Duplicate`)).toHaveCount(0);
  } finally {
    await page.goto("/dashboard/categories");
    await hydrated(page);
    for (const name of [...created].reverse()) {
      if (await row(page, name).count()) await remove(page, name);
    }
  }
});
