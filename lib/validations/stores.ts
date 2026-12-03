import { z } from "zod";
import { isDomainName } from "@/lib/tenant/host";
import { storeSettingsSchema } from "./catalog";
import { storeSlugSchema } from "./company";

/** Create: the address is optional (the API derives a free one from the name). The organization is never an input. */
export const createStoreSchema = storeSettingsSchema
  .pick({ name: true, description: true, currency: true, timezone: true })
  .extend({ slug: z.union([z.literal(""), storeSlugSchema]).default("") });
export type CreateStoreInput = z.input<typeof createStoreSchema>;

/** Edit: the same fields as the store settings, without the logo (that stays in Settings). */
export const editStoreSchema = storeSettingsSchema.omit({ logoPath: true });
export type EditStoreInput = z.input<typeof editStoreSchema>;

export const storeIdSchema = z.uuid();

/** What a person types for a domain, reduced the same way the API does (scheme, path and a trailing dot are dropped; a port is refused). */
export function normalizeDomainInput(value: string): string {
  return value.trim().toLowerCase().replace(/^https?:\/\//, "").split(/[/?#]/, 1)[0].replace(/\.+$/, "");
}
export const domainInputSchema = z.object({
  domain: z
    .string({ error: "Enter a domain name." })
    .trim()
    .min(1, "Enter a domain name.")
    .max(300, "That domain is too long.")
    .refine((v) => !normalizeDomainInput(v).includes(":"), "Enter the domain without a port, for example www.example.com.")
    .refine((v) => isDomainName(normalizeDomainInput(v)), "That is not a valid domain name, for example www.example.com."),
});
export type DomainInput = z.input<typeof domainInputSchema>;

/** The members chosen to work in one store (the Owner needs no entry: the Owner always has access). */
export const storeMembersSchema = z.object({ userIds: z.array(z.uuid()).max(500) });
export type StoreMembersInput = z.input<typeof storeMembersSchema>;

export const storeListQuerySchema = z.object({
  // "any" (not "all"): the list filter treats a value of "all" as "no filter" and drops it from the URL.
  status: z.enum(["active", "archived", "any"]).catch("active").default("active"),
  q: z.string().trim().max(100).catch("").default(""),
  page: z.coerce.number().int().min(1).max(10_000).catch(1).default(1),
});
export type StoreListQuery = z.output<typeof storeListQuerySchema>;
