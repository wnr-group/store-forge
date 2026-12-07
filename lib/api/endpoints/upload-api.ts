import "server-only";
import { apiRequest } from "@/lib/api/client";
import type { UploadFileRequest, UploadTarget } from "@/lib/images/upload";

export type { UploadTarget };

type Scope = "product" | "collection" | "category" | "store";

/**
 * `POST /uploads/signed-urls` of the StoreForge API. The API derives the storage folder from the verified organization.
 * A file with `width` and `variants` (an image resized in the browser) gets one more signed link per smaller width class.
 */
export type UploadRequestApi = {
  scope: Scope;
  /** Product, collection or category id; required unless `scope` is `store`. */
  ownerId?: string;
  files: UploadFileRequest[];
};

export const requestSignedUploadsApi = async (organizationId: string, input: UploadRequestApi) =>
  (await apiRequest<UploadTarget[]>("/uploads/signed-urls", { method: "POST", json: input, organizationId })).data;

/** `POST /uploads/discard`: removes uploaded files that will not be saved (a main path takes its variants with it). Referenced files are kept. */
export type DiscardUploadsApi = { scope: Scope; ownerId?: string; paths: string[] };

export const discardUploadsApi = async (organizationId: string, input: DiscardUploadsApi) =>
  (await apiRequest<{ discarded: string[] }>("/uploads/discard", { method: "POST", json: input, organizationId })).data;
