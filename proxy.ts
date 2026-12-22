import { NextResponse, type NextRequest } from "next/server";
import { customDomainFromHost, customDomainsEnabled, HOST_ROUTED_HEADER, isSubdomainAppPath, storefrontUrl, storeSlugFromHost, STORE_HEADER } from "@/lib/tenant/host";
import { resolveCustomDomain, resolveStoreHost, type ResolvedStoreHost } from "@/lib/tenant/resolve-host";
import { updateSession } from "@/lib/supabase/middleware";

/** Answered on every host so a custom domain's routing can be checked over HTTPS (app/.well-known/storeforge-domain). Never rewritten to a storefront. */
const DOMAIN_PROBE_PATH = "/.well-known/storeforge-domain";

const hostnameOf = (url: string | undefined) => {
  try {
    return url ? new URL(url).host : null;
  } catch {
    return null;
  }
};

/**
 * Serves a store's own address (a store host or a custom domain) from the storefront under /s/{slug}. The rewritten request
 * carries HOST_ROUTED_HEADER, so the storefront writes its links at the root of the address. The request headers are passed on
 * explicitly: a plain rewrite forwards the browser's original headers, including copies the proxy deleted above.
 */
function rewriteToStorefront(request: NextRequest, slug: string) {
  const url = request.nextUrl.clone();
  url.pathname = `/s/${slug}${url.pathname === "/" ? "" : url.pathname}`;
  const headers = new Headers(request.headers);
  headers.set(HOST_ROUTED_HEADER, "1");
  return NextResponse.rewrite(url, { request: { headers } });
}

/** The platform's own origin (NEXT_PUBLIC_APP_URL), where sign-in and the dashboard live when a store has no generated address. Null unless it is a plain http(s) URL. */
const platformOrigin = (url: string | undefined) => {
  try {
    const u = url ? new URL(url) : null;
    return u && (u.protocol === "https:" || u.protocol === "http:") ? u.origin : null;
  } catch {
    return null;
  }
};

const unavailable = () => new NextResponse("Service temporarily unavailable. Please try again shortly.", { status: 503, headers: { "retry-after": "10" } });

/**
 * A request on a customer's own domain (`www.electronics.com`). It resolves to the SAME store as the generated address: the API only
 * answers for a verified domain of an active store, the domain is never an authorisation, and it never creates a tenant or a store.
 * The public storefront is served here; sign-in and the dashboard never are, because session cookies are per host. They go to the
 * store's generated address or, on a deployment with no root domain (so no generated address), to the platform's own origin, and
 * are never rewritten into the storefront.
 */
async function serveCustomDomain(request: NextRequest, domain: string, root: string | undefined, appUrl: string | undefined) {
  if (request.nextUrl.pathname === DOMAIN_PROBE_PATH) return NextResponse.next();
  let store: ResolvedStoreHost | null;
  try {
    store = await resolveCustomDomain(domain);
  } catch {
    return unavailable();
  }
  if (!store) return new NextResponse("This domain is not connected to a store.", { status: 404 });
  const { pathname, search } = request.nextUrl;
  if (isSubdomainAppPath(pathname)) {
    const generated = storefrontUrl(store.slug, root, store.publicId);
    if (generated) return NextResponse.redirect(new URL(`${pathname}${search}`, generated), 308);
    // No generated address (no root domain): the platform's own origin. Temporary (307), so a browser never keeps it if a root domain is added later.
    const platform = platformOrigin(appUrl);
    if (platform) return NextResponse.redirect(new URL(`${pathname}${search}`, platform), 307);
    return new NextResponse("Not available on this domain.", { status: 404 });
  }
  return rewriteToStorefront(request, store.slug);
}

export async function proxy(request: NextRequest) {
  // Credentials in a URL end up in history, server logs and Referer headers. If a login form was ever
  // submitted as a plain GET (e.g. before the page hydrated), drop them and show the clean form.
  const { pathname, searchParams } = request.nextUrl;
  if (pathname === "/login" && (searchParams.has("password") || searchParams.has("email"))) {
    const clean = request.nextUrl.clone();
    clean.search = "";
    const next = searchParams.get("next");
    if (next) clean.searchParams.set("next", next);
    return NextResponse.redirect(clean, 303);
  }

  // Never trust a client-supplied store or routing header: only the Host header may set them (below).
  request.headers.delete(STORE_HEADER);
  request.headers.delete(HOST_ROUTED_HEADER);

  const label = storeSlugFromHost(request.headers.get("host"), process.env.NEXT_PUBLIC_ROOT_DOMAIN);
  if (!label) {
    const appUrl = process.env.NEXT_PUBLIC_APP_URL;
    const custom = customDomainFromHost(request.headers.get("host"), process.env.NEXT_PUBLIC_ROOT_DOMAIN, hostnameOf(appUrl), { enabled: customDomainsEnabled(process.env.CUSTOM_DOMAINS) });
    if (custom) return serveCustomDomain(request, custom, process.env.NEXT_PUBLIC_ROOT_DOMAIN, appUrl);
  }
  if (label) {
    // <store>-<publicId>.<root domain> (or the older <store>.<root domain>). The host only SELECTS a store: the public id
    // in it must match the one the API reports for that store, otherwise nothing is served for the host.
    let store;
    try {
      store = await resolveStoreHost(label);
    } catch {
      return unavailable();
    }
    if (!store) {
      // Unknown host: render the storefront's own "not found" (also for /login and /dashboard, which belong to real stores only).
      return rewriteToStorefront(request, label);
    }
    // Optional: the store asked for its generated address to send visitors to its primary custom domain (the API only reports a domain that is verified AND live,
    // so this never points at a domain that is not serving). Reads only; the dashboard and sign-in stay here, and the probe path is left alone.
    if (store.redirectDomain && (request.method === "GET" || request.method === "HEAD") && !isSubdomainAppPath(request.nextUrl.pathname) && request.nextUrl.pathname !== DOMAIN_PROBE_PATH) {
      return NextResponse.redirect(`https://${store.redirectDomain}${request.nextUrl.pathname}${request.nextUrl.search}`, 308);
    }
    // /login and /dashboard are that store's app (session cookies are per host, so each store host has its own
    // sign-in); everything else is the public storefront (app/s/[slug]), addressed by the store's real slug.
    if (isSubdomainAppPath(request.nextUrl.pathname)) {
      request.headers.set(STORE_HEADER, store.slug);
      return updateSession(request);
    }
    return rewriteToStorefront(request, store.slug);
  }
  return updateSession(request);
}

export const config = {
  matcher: [
    // Skip static assets and image optimisation.
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
