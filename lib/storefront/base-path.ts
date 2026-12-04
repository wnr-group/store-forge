import "server-only";
import { headers } from "next/headers";
import { HOST_ROUTED_HEADER } from "@/lib/tenant/host";
import { sharedStoreBase } from "./paths";

/**
 * The base path the storefront's links must carry on this request: "" when the proxy served the store from its own address (a
 * store host or a verified custom domain), `/s/{slug}` on the platform's shared address. The header is set only by proxy.ts,
 * which deletes any copy a browser sent first, so it cannot be forged. Outside a request (scripts, tests) it is the shared
 * address.
 */
export async function getStorefrontBasePath(slug: string): Promise<string> {
  try {
    if ((await headers()).get(HOST_ROUTED_HEADER) === "1") return "";
  } catch {
    // No request scope.
  }
  return sharedStoreBase(slug);
}
