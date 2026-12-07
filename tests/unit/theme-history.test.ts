import { beforeEach, describe, expect, it, vi } from "vitest";

const apiRequest = vi.fn();
vi.mock("@/lib/api/client", () => ({ apiRequest: (...args: unknown[]) => apiRequest(...args) }));

import { listReleasesApi, pendingRestoreApi, previewReleaseApi, restoreReleaseApi } from "@/lib/api/endpoints/theme-api";
import { restoredNotice, restoreOutcome, revisionsOf } from "@/lib/themes/editor/restore";

const ORG = "11111111-1111-4111-8111-111111111111";
const RELEASE = "22222222-2222-4222-8222-222222222222";

describe("theme version history: API calls", () => {
  beforeEach(() => {
    apiRequest.mockReset();
    apiRequest.mockResolvedValue({ data: [] });
  });

  it("lists the versions of the whole theme for the organization", async () => {
    await listReleasesApi(ORG);
    expect(apiRequest).toHaveBeenCalledWith("/store/theme/releases", { organizationId: ORG });
  });

  it("previews one version, read-only (a GET)", async () => {
    await previewReleaseApi(ORG, RELEASE);
    expect(apiRequest).toHaveBeenCalledWith(`/store/theme/releases/${RELEASE}/preview`, { organizationId: ORG });
  });

  it("asks which version the draft came from", async () => {
    apiRequest.mockResolvedValue({ data: null });
    expect(await pendingRestoreApi(ORG)).toBeNull();
    expect(apiRequest).toHaveBeenCalledWith("/store/theme/releases/pending", { organizationId: ORG });
  });

  it("restores into the draft with a POST that carries the confirmation and the revisions, and nothing else", async () => {
    await restoreReleaseApi(ORG, RELEASE, { confirmReplaceDrafts: true, expectedRevisions: { a: 3 } });
    expect(apiRequest).toHaveBeenCalledWith(`/store/theme/releases/${RELEASE}/restore`, {
      method: "POST",
      json: { confirmReplaceDrafts: true, expectedRevisions: { a: 3 } },
      organizationId: ORG,
    });
  });
});

describe("restoreOutcome", () => {
  const actionError = (code: string, fieldErrors?: Record<string, string>) => Object.assign(new Error("Server words"), { code, fieldErrors });

  it("asks to confirm when unpublished drafts would be replaced, naming the pages", () => {
    expect(restoreOutcome(actionError("DRAFTS_WOULD_BE_REPLACED", { group_header: "Has unpublished changes.", index: "Has unpublished changes." }))).toEqual({
      kind: "replace-drafts",
      pages: ["group_header", "index"],
    });
    expect(restoreOutcome(actionError("DRAFTS_WOULD_BE_REPLACED"))).toEqual({ kind: "replace-drafts", pages: [] });
  });

  it("tells the person to reload when a page changed meanwhile", () => {
    expect(restoreOutcome(actionError("REVISION_CONFLICT"))).toEqual({ kind: "conflict" });
  });

  it("shows the API's own safe message for other API errors, and a plain one for anything else", () => {
    expect(restoreOutcome(actionError("RELEASE_NOT_RESTORABLE"))).toEqual({ kind: "failed", message: "Server words" });
    expect(restoreOutcome(new Error("boom: stack details"))).toEqual({ kind: "failed", message: "Could not restore that version." });
    expect(restoreOutcome(null)).toEqual({ kind: "failed", message: "Could not restore that version." });
    expect(restoreOutcome("oops")).toEqual({ kind: "failed", message: "Could not restore that version." });
  });
});

describe("revisionsOf", () => {
  it("lists the revision of every real page and skips the made-up preview pages", () => {
    const docs = { a: { revision: 4 }, b: { revision: 1 }, "virtual:cart": { revision: 0 } };
    expect(revisionsOf(docs, (id) => id.startsWith("virtual:"))).toEqual({ a: 4, b: 1 });
    expect(revisionsOf({}, () => false)).toEqual({});
  });
});

describe("restoredNotice", () => {
  it("says it is a draft and not live", () => {
    expect(restoredNotice(7, { draftsBackedUp: 0, warnings: [] })).toEqual({ title: "Version 7 is loaded as a draft. Publish to make it live.", description: undefined });
  });

  it("mentions kept backups and missing pictures, with the right plurals", () => {
    const one = restoredNotice(2, { draftsBackedUp: 1, warnings: [{ type: "missing_image", kind: "index", path: "a/b.webp" }] });
    expect(one.description).toBe("Your unpublished changes were saved as a backup (1 page). 1 picture in it can no longer be found and will not show.");
    const many = restoredNotice(2, {
      draftsBackedUp: 3,
      warnings: [
        { type: "missing_image", kind: "index", path: "a/1.webp" },
        { type: "missing_image", kind: "product", path: "a/2.webp" },
      ],
    });
    expect(many.description).toBe("Your unpublished changes were saved as a backup (3 pages). 2 pictures in it can no longer be found and will not show.");
  });

  it("ignores warnings of a kind it does not know", () => {
    expect(restoredNotice(1, { draftsBackedUp: 0, warnings: [{ type: "something_else", kind: "index", path: "x" }] }).description).toBeUndefined();
  });
});
