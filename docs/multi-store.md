# Multi-store management (frontend)

The behaviour, data model, plan limits and the Vercel/DNS checklist are documented once, in the API repository:
`store-forge-api/docs/MULTI_STORE.md`. This page covers only what lives in this repository.

## Screens (Dashboard -> Stores)

| Route | What it does |
|---|---|
| `/dashboard/stores` | Paginated list (name, address, currency, timezone, domains, created, status), search, Active / Archived / All filter, usage card (plan, stores used of allowed), limit-reached message with a link to Plan & billing. |
| `/dashboard/stores/new` | Create a store (Owner only). The address is optional and checked while typing. Shows the limit-reached state instead of the form when the plan has no room. |
| `/dashboard/stores/[storeId]` | Edit, archive, restore. For the Owner: **Team access**, the list of team members with a checkbox each for "can work in this store" (`PUT /stores/:id/members`). |
| `/dashboard/stores/[storeId]/domains` | Add a domain, DNS instructions (TXT, A/CNAME, hosting step), **Check now**, make primary, remove, redirect switch. Ownership and routing are shown as two separate badges. |

The **store switcher** (a "Stores" section of the existing workspace menu in the sidebar, shown once there is more than one store) opens the chosen store's own dashboard.

## Every store is its own business

Each store has its own products, categories, orders, customers, discounts, payment keys, shipping, tax and marketing settings, theme and domains; only the plan, the billing and the team are shared (see `store-forge-api/docs/MULTI_STORE.md`). In the dashboard:

* the **currency** of a store is fixed once THAT store has products or orders; a new store may use any currency (`/dashboard/stores/new` never locks it);
* a **team member** sees only the stores the Owner gave them (Stores > the store > Team access). The stores list and the switcher show only those, another store's page is "not found", and a member who has no store yet sees "You have not been given access to a store yet" instead of the dashboard pages;
* opening a store's own address as someone who has no access shows the "no workspace" notice, which names this case;
* every store-specific API call names its store (`X-Store-Id`): the frontend always sends the store of the dashboard it is in, and the API refuses a request that names none (`400 STORE_REQUIRED`).

## How the active store works

Each store has its own dashboard host (`<slug>-<publicId>.<root>/dashboard`) and host-only session cookies, so *switching store = opening
that store's host* (`openStoreDashboardAction` returns the one-time sign-in link the API makes only for a store of the member's own
organization). On a store host:

* `lib/tenant/api-workspace.ts` finds the store with `GET /stores/by-slug/:slug` among the member's organizations. **Any** store of the
  organization matches, not only the oldest. The host only selects; membership is verified by the API.
* the store is remembered for the request (`lib/tenant/active-store.ts`) and `lib/api/client.ts` sends it as `X-Store-Id` on every API call
  for that organization, so themes, pages and settings act on that store. The API looks the id up again and never falls back to another store.

On the main domain (or a single-host deployment without `NEXT_PUBLIC_ROOT_DOMAIN`) there is no store host, so the dashboard works on the
organization's primary store and other stores' dashboards cannot be opened separately. They can still be created, edited, archived and given domains.

## Custom domains in `proxy.ts`

* `customDomainFromHost()` (`lib/tenant/host.ts`) says whether a host is a customer's domain: not the root domain, not a subdomain of it,
  not `*.vercel.app` (production, alias and preview hosts), not `localhost`/`lvh.me`/an IP, and not the app's own host
  (`NEXT_PUBLIC_APP_URL`). It is on when `NEXT_PUBLIC_ROOT_DOMAIN` is set, or, on a deployment without a root domain, only when
  `CUSTOM_DOMAINS=enabled` (server-only, read per request; `customDomainsEnabled()`). With neither, nothing is a customer domain. A
  host is only a candidate: the API decides, and it answers only for verified domains of active stores. So a customer's domain such as
  `myspares.in` can be served without buying or configuring a platform domain.
* `resolveCustomDomain()` (`lib/tenant/resolve-host.ts`) asks `GET /public/domains/:domain`. Unknown -> 404 page text; API down -> 503.
  A hit rewrites to the same `/s/<slug>` storefront as the generated address.
* `/login`, `/dashboard` etc. on a custom domain redirect to the generated address (308), query string kept. With no root domain there
  is no generated address, so they redirect to the platform's own origin (`NEXT_PUBLIC_APP_URL`, origin only) with a temporary 307; if that is not a valid http(s) URL the
  answer is a 404. They are never rewritten into the storefront. Unknown domains answer 404 before any redirect. Sign-in and the dashboard
  on the platform origin work as on any single-host deployment (the organization's primary store).
* The generated address redirects reads to the primary domain only when the API reports `redirectDomain` (the store opted in AND the domain is
  verified and live). The value must be a plain domain name or it is ignored.
* `app/.well-known/storeforge-domain/route.ts` answers `{"service":"storeforge"}` on every host: the API's routing probe requests it over HTTPS.

## Tests

`tests/unit/proxy.test.ts` (custom domains, including `CUSTOM_DOMAINS` without a root domain, and redirect), `host.test.ts`, `resolve-host.test.ts`, `workspace-api.test.ts`,
`tenant-context-api.test.ts`, `active-store-header.test.ts`, `stores-service.test.ts`.
