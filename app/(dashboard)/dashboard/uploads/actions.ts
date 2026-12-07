"use server";

import { z } from "zod";
import { run } from "@/lib/actions/run";
import { discardUploadsApi, requestSignedUploadsApi, type UploadTarget } from "@/lib/api/endpoints/upload-api";
import { VARIANT_WIDTHS } from "@/lib/images/variants";
import { requireActiveTenant } from "@/lib/tenant/context";
import { IMAGE_MAX_BYTES, IMAGE_TYPES, MAX_IMAGES_PER_PRODUCT, VIDEO_TYPES } from "@/lib/validations/catalog";
import { parseInput } from "@/lib/validations/parse";

const scopeSchema = z.enum(["product", "collection", "category", "store"]);
const widthSchema = z.literal(VARIANT_WIDTHS);

const fileSchema = z
  .object({
    type: z.enum([...IMAGE_TYPES, ...VIDEO_TYPES]),
    size: z.number().int().positive(),
    /** An image resized in the browser: its width class and one entry per smaller class (the API checks the exact set). */
    width: widthSchema.optional(),
    variants: z.array(z.object({ width: widthSchema, size: z.number().int().positive().max(IMAGE_MAX_BYTES) })).max(VARIANT_WIDTHS.length - 1).optional(),
  })
  .refine((f) => (f.variants === undefined || f.width !== undefined) && (f.width === undefined || (IMAGE_TYPES as readonly string[]).includes(f.type)), {
    message: "Only images can have size variants, sent with their width",
  });

const requestSchema = z.object({
  scope: scopeSchema,
  /** Product / collection / category id the files will belong to (ignored for the store logo). */
  ownerId: z.uuid().optional(),
  files: z.array(fileSchema).min(1).max(MAX_IMAGES_PER_PRODUCT),
}).refine((v) => v.scope === "store" || v.files.every((f) => !(VIDEO_TYPES as readonly string[]).includes(f.type)), { message: "Videos can only be uploaded for the store" });

const discardSchema = z.object({
  scope: scopeSchema,
  ownerId: z.uuid().optional(),
  paths: z.array(z.string().min(1).max(300)).min(1).max(50),
});

/**
 * Asks the StoreForge API for one-time signed upload URLs. The role is checked here first and again by the API, which
 * derives the tenant folder from the verified organization (never from the browser); Supabase Storage policies then
 * enforce the same rule independently. The file itself is still uploaded by the browser straight to Supabase Storage.
 */
export async function requestUploadsAction(input: unknown) {
  return run<UploadTarget[]>(async () => {
    const v = parseInput(requestSchema, input);
    const { tenant } = await requireActiveTenant(v.scope === "store" ? "store:manage" : "catalog:manage");
    if (v.scope !== "store" && !v.ownerId) throw new Error("ownerId is required");
    return requestSignedUploadsApi(tenant.id, { scope: v.scope, ownerId: v.scope === "store" ? undefined : v.ownerId, files: v.files });
  });
}

/**
 * Cleans up an upload that will not be saved (one of its files failed). Same role check as the upload links; the API only
 * deletes files in this organization's folder for the scope that nothing references, so a saved image is never removed.
 */
export async function discardUploadsAction(input: unknown) {
  return run<{ discarded: string[] }>(async () => {
    const v = parseInput(discardSchema, input);
    const { tenant } = await requireActiveTenant(v.scope === "store" ? "store:manage" : "catalog:manage");
    if (v.scope !== "store" && !v.ownerId) throw new Error("ownerId is required");
    return discardUploadsApi(tenant.id, { scope: v.scope, ownerId: v.scope === "store" ? undefined : v.ownerId, paths: v.paths });
  });
}
