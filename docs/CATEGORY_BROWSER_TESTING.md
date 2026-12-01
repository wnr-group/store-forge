# Running the category browser tests

The category features have Playwright specs that drive the real UI. They have **not been run** during development, because the
current environment has no safe place to run them: the API points at a hosted Supabase database, there is no dedicated test account,
and nothing is running locally. They must never be run against a hosted or production database, or with real customer data.

## The specs

| Spec | What it covers |
| --- | --- |
| `tests/e2e/category-tree.spec.ts` | nested tree, expand/collapse, search, single branch, activate; a category with subcategories cannot be deleted until the admin chooses |
| `tests/e2e/category-form.spec.ts` | the category form (create, edit, parent choice, image) |
| `tests/e2e/category-products.spec.ts` | a category's page: counts, subcategories, filters, adding and removing products |
| `tests/e2e/product-categories.spec.ts` | choosing categories on a product, bulk assignment |
| `tests/e2e/category-deletion.spec.ts` | deleting a category with contents from the tree and from its own page (shared dialog) |

Each creates only records named `ZZ E2E ...` and removes them again through the UI.

## What is needed

1. **A local or dedicated development database** with all migrations applied (through `0071_category_delete_protection`) and a seeded
   test organization. A local Supabase or Postgres works. It must not be the hosted project.
2. **A dedicated test account** in that organization with the Owner role (catalog view, edit and delete permissions), plus optionally
   a read-only member for permission checks. Not a real person's account.
3. **The API running locally** on `http://localhost:4000`, configured with that database.
4. **The app running locally** on `http://localhost:3000`, pointed at the local API.
5. **Environment variables** in the shell that runs Playwright (PowerShell):

```powershell
$env:E2E_DEMO_PASSWORD = "<the dedicated test account's password>"
$env:E2E_OWNER_EMAIL   = "<the dedicated test account's email>"   # defaults to owner@demo.test
```

The existing specs refuse to run when the API host is not local.

## Running them

```powershell
# terminal 1 (API repo): start the API against the local database
npm run start:dev
# terminal 2 (this repo): start the app
npm run dev
# terminal 3 (this repo): run the category specs
npx playwright test tests/e2e/category-tree.spec.ts tests/e2e/category-deletion.spec.ts
```

Seed demo data into the **local** database with the API's demo seeder (`npm run seed:demo` in the API repo), which prints the
password for the demo accounts.

## What the safe tests already cover

The backend (PGlite, in memory, no hosted database) tests the whole deletion workflow through the real HTTP API: dependencies,
every choice, validation, rollback, concurrency, permissions and tenant isolation. The frontend unit tests cover the deletion
logic, the dialog's questions, the server actions and the services. The browser specs add what those cannot: the real dialog,
focus, and navigation after a delete.
