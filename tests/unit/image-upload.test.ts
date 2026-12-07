import fs from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PreparedImage } from "@/lib/images/process";
import { uploadPrepared, uploadRequestFor, type UploadDeps, type UploadTarget } from "@/lib/images/upload";

/** Uploading a prepared image with its variants, the clean-up after a partial failure, and the server actions behind it. */

const TENANT = "11111111-1111-4111-8111-111111111111";
const OWNER = "22222222-2222-4222-8222-222222222222";
const requireActiveTenant = vi.fn<(permission?: string) => Promise<{ tenant: { id: string } }>>(async () => ({ tenant: { id: TENANT } }));
vi.mock("@/lib/tenant/context", () => ({ requireActiveTenant: (p?: string) => requireActiveTenant(p) }));
const requestSigned = vi.fn();
const discardApi = vi.fn();
vi.mock("@/lib/api/endpoints/upload-api", () => ({
  requestSignedUploadsApi: (...a: unknown[]) => requestSigned(...a),
  discardUploadsApi: (...a: unknown[]) => discardApi(...a),
}));

const blob = (size: number, type = "image/webp") => new Blob([new Uint8Array(size)], { type });
const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const folder = `${TENANT}/${OWNER}`;
const link = (name: string) => ({ path: `${folder}/${name}`, token: `tok-${name}`, signedUrl: `https://x.supabase.co/upload/${name}` });

const product: PreparedImage = {
  kind: "variants",
  type: "image/webp",
  width: 1600,
  main: blob(3000),
  variants: [
    { width: 960, file: blob(1500) },
    { width: 480, file: blob(500) },
  ],
};
const productTarget: UploadTarget = {
  ...link(`${ID}.r1600.webp`),
  width: 1600,
  variants: [
    { width: 480, ...link(`${ID}.r480.webp`) },
    { width: 960, ...link(`${ID}.r960.webp`) },
  ],
};

function deps(fail: (url: string) => boolean = () => false, discard: UploadDeps["discard"] = async () => null) {
  const puts: { url: string; file: Blob }[] = [];
  const discarded: string[][] = [];
  const d: UploadDeps = {
    async put(url, file, onProgress) {
      puts.push({ url, file });
      onProgress(50);
      if (fail(url)) throw new Error("Upload failed (500)");
      onProgress(100);
    },
    async discard(paths) {
      discarded.push(paths);
      return discard(paths);
    },
  };
  return { d, puts, discarded };
}

beforeEach(() => {
  vi.clearAllMocks();
  requireActiveTenant.mockResolvedValue({ tenant: { id: TENANT } });
});

describe("the signed-URL request", () => {
  it("an image with variants sends its width class and every smaller width, ascending, with their sizes", () => {
    expect(uploadRequestFor(product)).toEqual({ type: "image/webp", size: 3000, width: 1600, variants: [{ width: 480, size: 500 }, { width: 960, size: 1500 }] });
  });

  it("a 480 image sends its class with an empty variant list", () => {
    expect(uploadRequestFor({ kind: "variants", type: "image/png", width: 480, main: blob(900, "image/png"), variants: [] })).toEqual({ type: "image/png", size: 900, width: 480, variants: [] });
  });

  it("an image uploaded as is sends exactly the old request: type and size only", () => {
    expect(uploadRequestFor({ kind: "original", file: blob(1234, "image/png"), type: "image/png", reason: "animated" })).toEqual({ type: "image/png", size: 1234 });
  });
});

describe("uploading one image", () => {
  it("uploads the main file and every variant to its own link, then returns only the main path", async () => {
    const { d, puts, discarded } = deps();
    const progress: number[] = [];
    const out = await uploadPrepared(product, productTarget, d, (p) => progress.push(p));
    expect(out).toEqual({ ok: true, path: `${folder}/${ID}.r1600.webp` });
    expect(puts.map((p) => [p.url, p.file.size])).toEqual([
      [productTarget.signedUrl, 3000],
      [productTarget.variants![1].signedUrl, 1500],
      [productTarget.variants![0].signedUrl, 500],
    ]);
    expect(discarded).toEqual([]);
    expect(progress.at(-1)).toBe(100);
    expect(progress.every((p, i) => i === 0 || p >= progress[i - 1])).toBe(true);
  });

  it("waits for every file before reporting success", async () => {
    let release!: () => void;
    const slow = new Promise<void>((r) => (release = r));
    let done = false;
    const d: UploadDeps = { put: async (url) => (url.includes("r480") ? slow : undefined), discard: async () => null };
    const pending = uploadPrepared(product, productTarget, d, () => {}).then((o) => ((done = true), o));
    await new Promise((r) => setTimeout(r, 10));
    expect(done).toBe(false);
    release();
    expect(await pending).toEqual({ ok: true, path: productTarget.path });
  });

  it("an image uploaded as is goes to its single link, as before", async () => {
    const { d, puts } = deps();
    const file = blob(2000, "image/png");
    const out = await uploadPrepared({ kind: "original", file, type: "image/png", reason: "animated" }, link("a.png"), d, () => {});
    expect(out).toEqual({ ok: true, path: `${folder}/a.png` });
    expect(puts).toEqual([{ url: link("a.png").signedUrl, file }]);
  });

  it("a failed variant discards the main path (which takes the variants with it) and reports the upload error", async () => {
    const { d, discarded } = deps((url) => url.includes("r960"));
    const out = await uploadPrepared(product, productTarget, d, () => {});
    expect(out).toEqual({ ok: false, error: "Upload failed (500)" });
    expect(discarded).toEqual([[productTarget.path]]);
  });

  it("a failed main file is cleaned up the same way", async () => {
    const { d, discarded } = deps((url) => url.includes("r1600"));
    expect((await uploadPrepared(product, productTarget, d, () => {})).ok).toBe(false);
    expect(discarded).toEqual([[productTarget.path]]);
  });

  it("a failed clean-up is reported next to the upload error, never instead of it", async () => {
    const refused = deps((url) => url.includes("r480"), async () => "Not allowed");
    expect(await uploadPrepared(product, productTarget, refused.d, () => {})).toEqual({ ok: false, error: "Upload failed (500)", cleanupError: "Not allowed" });

    const thrown = deps((url) => url.includes("r480"), async () => {
      throw new Error("Network down");
    });
    expect(await uploadPrepared(product, productTarget, thrown.d, () => {})).toEqual({ ok: false, error: "Upload failed (500)", cleanupError: "Network down" });
  });

  it("refuses links that do not cover every variant, before uploading anything", async () => {
    const { d, puts, discarded } = deps();
    const missing = { ...productTarget, variants: productTarget.variants!.slice(0, 1) };
    expect((await uploadPrepared(product, missing, d, () => {})).ok).toBe(false);
    const legacy = link(`${ID}.webp`);
    expect((await uploadPrepared(product, legacy, d, () => {})).ok).toBe(false);
    expect(puts).toEqual([]);
    expect(discarded).toEqual([]);
  });
});

describe("requestUploadsAction with variants", () => {
  it("passes the width and variants to the API exactly as sent", async () => {
    requestSigned.mockResolvedValue([productTarget]);
    const { requestUploadsAction } = await import("@/app/(dashboard)/dashboard/uploads/actions");
    const files = [uploadRequestFor(product)];
    const res = await requestUploadsAction({ scope: "product", ownerId: OWNER, files });
    expect(requestSigned).toHaveBeenCalledWith(TENANT, { scope: "product", ownerId: OWNER, files });
    expect(res).toMatchObject({ ok: true, data: [productTarget] });
  });

  it("refuses widths the API does not support, variants without a width, and variants for a video", async () => {
    const { requestUploadsAction } = await import("@/app/(dashboard)/dashboard/uploads/actions");
    const bad = [
      { type: "image/png", size: 10, width: 128, variants: [] },
      { type: "image/webp", size: 10, width: 960, variants: [{ width: 128, size: 5 }] },
      { type: "image/webp", size: 10, variants: [{ width: 480, size: 5 }] },
      { type: "image/webp", size: 10, width: 960, variants: [{ width: 480, size: 6 * 1024 * 1024 }] },
    ];
    for (const f of bad) expect((await requestUploadsAction({ scope: "product", ownerId: OWNER, files: [f] })).ok).toBe(false);
    expect((await requestUploadsAction({ scope: "store", files: [{ type: "video/mp4", size: 10, width: 960, variants: [{ width: 480, size: 5 }] }] })).ok).toBe(false);
    expect(requestSigned).not.toHaveBeenCalled();
  });
});

describe("discardUploadsAction", () => {
  it("asks the API under the same permission as the upload, with the paths", async () => {
    discardApi.mockResolvedValue({ discarded: [productTarget.path] });
    const { discardUploadsAction } = await import("@/app/(dashboard)/dashboard/uploads/actions");
    const res = await discardUploadsAction({ scope: "product", ownerId: OWNER, paths: [productTarget.path] });
    expect(requireActiveTenant).toHaveBeenCalledWith("catalog:manage");
    expect(discardApi).toHaveBeenCalledWith(TENANT, { scope: "product", ownerId: OWNER, paths: [productTarget.path] });
    expect(res).toMatchObject({ ok: true, data: { discarded: [productTarget.path] } });
  });

  it("uses store:manage and no ownerId for the store folder", async () => {
    discardApi.mockResolvedValue({ discarded: [] });
    const { discardUploadsAction } = await import("@/app/(dashboard)/dashboard/uploads/actions");
    await discardUploadsAction({ scope: "store", ownerId: OWNER, paths: [`${TENANT}/store/${ID}.r2400.webp`] });
    expect(requireActiveTenant).toHaveBeenCalledWith("store:manage");
    expect(discardApi).toHaveBeenCalledWith(TENANT, { scope: "store", ownerId: undefined, paths: [`${TENANT}/store/${ID}.r2400.webp`] });
  });

  it("refuses bad input without calling the API, and reports an API failure", async () => {
    const { discardUploadsAction } = await import("@/app/(dashboard)/dashboard/uploads/actions");
    expect((await discardUploadsAction({ scope: "product", paths: ["a"] })).ok).toBe(false);
    expect((await discardUploadsAction({ scope: "product", ownerId: OWNER, paths: [] })).ok).toBe(false);
    expect((await discardUploadsAction({ scope: "product", ownerId: OWNER, paths: Array(51).fill("a") })).ok).toBe(false);
    expect(discardApi).not.toHaveBeenCalled();
    discardApi.mockRejectedValueOnce(new Error("api said no"));
    expect((await discardUploadsAction({ scope: "product", ownerId: OWNER, paths: ["a"] })).ok).toBe(false);
  });
});

describe("every uploader names what its pictures are for", () => {
  const ROOT = path.resolve(import.meta.dirname, "../..");
  const uploaderIn = (file: string) => {
    const src = fs.readFileSync(path.join(ROOT, file), "utf8");
    return [...src.matchAll(/<ImageUploader\b[\s\S]*?\/>/g)].map((m) => m[0]);
  };

  it.each([
    ["components/products/product-form.tsx", 'purpose="product"'],
    ["components/themes/editor/product-quick-edit.tsx", 'purpose="product"'],
    ["components/categories/category-form.tsx", 'purpose="category"'],
    ["components/collections/collection-form.tsx", 'purpose="collection"'],
    ["components/themes/editor/collection-quick-edit.tsx", 'purpose="collection"'],
    ["components/settings/store-settings-form.tsx", 'purpose="logo"'],
    ["components/themes/editor/setting-field.tsx", "purpose={purposeForSetting(d.id)}"],
  ])("%s", (file, expected) => {
    const found = uploaderIn(file);
    expect(found.length).toBe(1);
    expect(found[0]).toContain(expected);
  });

  it("no other file uses the shared uploader without being listed above", () => {
    const walk = (dir: string): string[] =>
      fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
        const rel = path.posix.join(dir, e.name);
        return e.isDirectory() ? walk(rel) : rel.endsWith(".tsx") ? [rel] : [];
      });
    const users = ["app", "components"].flatMap(walk).filter((f) => /<ImageUploader\b/.test(fs.readFileSync(path.join(ROOT, f), "utf8")));
    expect(users.sort()).toEqual(
      [
        "components/categories/category-form.tsx",
        "components/collections/collection-form.tsx",
        "components/products/product-form.tsx",
        "components/settings/store-settings-form.tsx",
        "components/themes/editor/collection-quick-edit.tsx",
        "components/themes/editor/product-quick-edit.tsx",
        "components/themes/editor/setting-field.tsx",
      ].sort(),
    );
  });
});
