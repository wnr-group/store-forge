/**
 * Answers "is this domain served by StoreForge over HTTPS?" for the API's routing check of a custom domain. It says nothing about
 * any store, so it is safe on every host; the API asks for it only after the domain's ownership is verified.
 */
export const dynamic = "force-dynamic";

export function GET() {
  return Response.json({ service: "storeforge" }, { headers: { "cache-control": "no-store" } });
}
