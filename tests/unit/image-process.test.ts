import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { displaySize, inspectImage } from "@/lib/images/inspect";
import { fitSize, MAX_CANVAS_PIXELS, planImage, prepareImage, type ImageEnv, type PreparedImage } from "@/lib/images/process";
import { PURPOSE_MAX_WIDTH, purposeForScope, purposeForSetting } from "@/lib/images/purpose";
import { uploadRequestFor } from "@/lib/images/upload";

/** Browser-side resizing before upload: header reading, the size plan, and the drawing/encoding steps with a fake canvas. */

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const be32 = (n: number) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];
const le16 = (n: number) => [n & 255, (n >>> 8) & 255];
const le24 = (n: number) => [n & 255, (n >>> 8) & 255, (n >>> 16) & 255];

function png(width: number, height: number, { animated = false } = {}) {
  const chunk = (type: string, data: number[]) => [...be32(data.length), ...ascii(type), ...data, 0, 0, 0, 0];
  return new Uint8Array([
    0x89, ...ascii("PNG"), 0x0d, 0x0a, 0x1a, 0x0a,
    ...chunk("IHDR", [...be32(width), ...be32(height), 8, 6, 0, 0, 0]),
    ...(animated ? chunk("acTL", [0, 0, 0, 2, 0, 0, 0, 0]) : []),
    ...chunk("IDAT", []),
    ...(animated ? [] : chunk("acTL", [0, 0, 0, 2, 0, 0, 0, 0])), // after the pixels: not an animation marker
  ]);
}

function jpeg(width: number, height: number, orientation?: number, order: "MM" | "II" = "MM") {
  const out = [0xff, 0xd8];
  if (orientation) {
    const u16 = (n: number) => (order === "MM" ? [n >> 8, n & 255] : [n & 255, n >> 8]);
    const u32 = (n: number) => (order === "MM" ? be32(n) : [...le16(n), 0, 0]);
    const tiff = [...ascii(order), ...u16(42), ...u32(8), ...u16(1), ...u16(0x0112), ...u16(3), ...u32(1), ...u16(orientation), 0, 0, ...u32(0)];
    const payload = [...ascii("Exif"), 0, 0, ...tiff];
    out.push(0xff, 0xe1, ...[(payload.length + 2) >> 8, (payload.length + 2) & 255], ...payload);
  }
  out.push(0xff, 0xdb, 0, 3, 0); // a quantization table segment before the frame
  out.push(0xff, 0xc2, 0, 17, 8, height >> 8, height & 255, width >> 8, width & 255, 3, 1, 0x22, 0, 2, 0x11, 1, 3, 0x11, 1);
  out.push(0xff, 0xda, 0, 2);
  return new Uint8Array(out);
}

/** A WebP header followed by some image data, as in any real file. */
const riff = (chunk: string, body: number[]) => new Uint8Array([...ascii("RIFF"), 0, 0, 0, 0, ...ascii("WEBP"), ...ascii(chunk), ...le24(body.length), 0, ...body, ...new Array(16).fill(0)]);
const webpLossy = (w: number, h: number) => riff("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a, ...le16(w), ...le16(h), 0, 0]);
const webpLossless = (w: number, h: number) => {
  const bits = (w - 1) | ((h - 1) << 14);
  return riff("VP8L", [0x2f, bits & 255, (bits >>> 8) & 255, (bits >>> 16) & 255, (bits >>> 24) & 255]);
};
const webpExtended = (w: number, h: number, animated: boolean) => riff("VP8X", [animated ? 0x12 : 0x10, 0, 0, 0, ...le24(w - 1), ...le24(h - 1)]);

/** A file of `bytes` padded to `size` bytes, the way a real upload would be. */
const fileOf = (bytes: Uint8Array, type: string, size = bytes.length) => {
  const body = new Uint8Array(Math.max(size, bytes.length));
  body.set(bytes);
  return new Blob([body], { type });
};

describe("reading an image's header", () => {
  it("JPEG size, with and without EXIF orientation (both byte orders)", () => {
    expect(inspectImage(jpeg(4000, 3000))).toEqual({ width: 4000, height: 3000, orientation: 1, animated: false });
    const rotated = inspectImage(jpeg(4000, 3000, 6))!;
    expect(rotated.orientation).toBe(6);
    expect(displaySize(rotated)).toEqual({ width: 3000, height: 4000 });
    expect(inspectImage(jpeg(4000, 3000, 8, "II"))!.orientation).toBe(8);
    expect(displaySize(inspectImage(jpeg(4000, 3000, 3))!)).toEqual({ width: 4000, height: 3000 });
  });

  it("PNG size and APNG animation", () => {
    expect(inspectImage(png(800, 600))).toEqual({ width: 800, height: 600, orientation: 1, animated: false });
    expect(inspectImage(png(800, 600, { animated: true }))!.animated).toBe(true);
  });

  it("WebP lossy, lossless and extended (animated) headers", () => {
    expect(inspectImage(webpLossy(1920, 1080))).toMatchObject({ width: 1920, height: 1080, animated: false });
    expect(inspectImage(webpLossless(640, 480))).toMatchObject({ width: 640, height: 480, animated: false });
    expect(inspectImage(webpExtended(3000, 2000, false))).toMatchObject({ width: 3000, height: 2000, animated: false });
    expect(inspectImage(webpExtended(500, 500, true))).toMatchObject({ animated: true });
  });

  it("unknown or broken bytes give null", () => {
    expect(inspectImage(new Uint8Array([1, 2, 3, 4]))).toBeNull();
    expect(inspectImage(new Uint8Array(ascii("GIF89a").concat(new Array(30).fill(0))))).toBeNull();
    expect(inspectImage(jpeg(4000, 3000).subarray(0, 10))).toBeNull();
  });
});

describe("purposes", () => {
  it("map each kind of picture to its largest width class", () => {
    expect(PURPOSE_MAX_WIDTH).toEqual({ product: 1600, category: 1600, collection: 2400, banner: 2400, logo: 480 });
    expect(purposeForScope("product")).toBe("product");
    expect(purposeForScope("category")).toBe("category");
    expect(purposeForScope("collection")).toBe("collection");
    expect(purposeForScope("store")).toBe("banner");
  });

  it("theme settings: logos, the favicon and avatars are small marks; heroes, banners and page pictures are banners", () => {
    for (const id of ["logoImage", "favicon", "avatar"]) expect(purposeForSetting(id)).toBe("logo");
    for (const id of ["image", "backgroundImage", "anything"]) expect(purposeForSetting(id)).toBe("banner");
  });
});

describe("the size plan", () => {
  const info = (width: number, height: number, extra: Partial<{ orientation: number; animated: boolean }> = {}) => ({ width, height, orientation: 1, animated: false, ...extra });
  const big = { type: "image/jpeg", size: 3_000_000 };

  it("product photos get 1600, 960 and 480", () => {
    expect(planImage(big, info(4000, 3000), "product")).toEqual({
      kind: "resize",
      width: 1600,
      sizes: [
        { width: 1600, w: 1600, h: 1200 },
        { width: 960, w: 960, h: 720 },
        { width: 480, w: 480, h: 360 },
      ],
    });
  });

  it("banners and collections go up to 2400 with every smaller class; categories stop at 1600; logos at 480", () => {
    const widths = (p: ReturnType<typeof planImage>) => (p.kind === "resize" ? p.sizes.map((s) => s.width) : p.kind);
    expect(widths(planImage(big, info(5000, 2000), "banner"))).toEqual([2400, 1600, 960, 480]);
    expect(widths(planImage(big, info(5000, 2000), "collection"))).toEqual([2400, 1600, 960, 480]);
    expect(widths(planImage(big, info(5000, 2000), "category"))).toEqual([1600, 960, 480]);
    expect(widths(planImage(big, info(2000, 2000), "logo"))).toEqual([480]);
  });

  it("never enlarges: a picture narrower than a class is stored at its own size, under the smallest class that holds it", () => {
    expect(planImage(big, info(700, 500), "product")).toEqual({
      kind: "resize",
      width: 960,
      sizes: [
        { width: 960, w: 700, h: 500 },
        { width: 480, w: 480, h: 343 },
      ],
    });
    const p = planImage(big, info(300, 300), "banner");
    expect(p).toEqual({ kind: "resize", width: 480, sizes: [{ width: 480, w: 300, h: 300 }] });
  });

  it("follows the EXIF orientation: a portrait photo stored sideways is planned upright", () => {
    const p = planImage(big, info(4000, 3000, { orientation: 6 }), "product");
    expect(p.kind === "resize" && p.sizes[0]).toEqual({ width: 1600, w: 1600, h: 2133 });
  });

  it("small pictures that already fit are uploaded untouched", () => {
    expect(planImage({ type: "image/png", size: 20_000 }, info(256, 256), "logo")).toEqual({ kind: "keep", width: 480 });
    expect(planImage({ type: "image/png", size: 900_000 }, info(256, 256), "logo").kind).toBe("resize");
  });

  it("animated pictures, unreadable headers, huge pixel counts and non-images are sent as they are", () => {
    expect(planImage(big, info(800, 800, { animated: true }), "product")).toEqual({ kind: "original", reason: "animated" });
    expect(planImage(big, null, "product")).toEqual({ kind: "original", reason: "unreadable" });
    expect(planImage(big, info(10000, 5000), "product")).toEqual({ kind: "original", reason: "too-many-pixels" });
    expect(planImage({ type: "video/mp4", size: 1 }, info(1920, 1080), "banner")).toEqual({ kind: "original", reason: "not-an-image" });
  });

  it("keeps every canvas within the iOS limit, even for very tall pictures", () => {
    const { w, h } = fitSize(2400, 30000, 2400);
    expect(w * h).toBeLessThanOrEqual(MAX_CANVAS_PIXELS);
    expect(w).toBeLessThan(2400);
    expect(fitSize(3000, 2000, 1600)).toEqual({ w: 1600, h: 1067 });
  });
});

type FakeOptions = { webp?: boolean; alpha?: boolean; decodeFails?: boolean; size: { width: number; height: number } };
function fakeEnv({ webp = true, alpha = false, decodeFails = false, size }: FakeOptions) {
  const log = { backgrounds: [] as string[], draws: [] as { from: number; w: number; h: number }[], released: 0, decoded: 0, encodes: [] as { type: string; quality?: number }[], alphaChecks: 0 };
  const env: ImageEnv = {
    async decode() {
      if (decodeFails) throw new Error("cannot decode");
      log.decoded++;
      return { source: "bitmap", ...size, close: () => {} };
    },
    draw(from, w, h, background) {
      log.draws.push({ from: from.width, w, h });
      if (background) log.backgrounds.push(background);
      return { source: { w, h }, width: w, height: h, release: () => log.released++ };
    },
    async encode(surface, type, quality) {
      log.encodes.push({ type, quality });
      const written = type === "image/webp" && !webp ? "image/png" : type;
      return new Blob([new Uint8Array(Math.ceil((surface.width * surface.height) / 40))], { type: written });
    },
    hasAlpha() {
      log.alphaChecks++;
      return alpha;
    },
  };
  return { env, log };
}

const variantsOf = (p: PreparedImage) => {
  if (p.kind !== "variants") throw new Error(`expected variants, got ${p.kind}`);
  return p;
};

describe("preparing an image", () => {
  it("JPEG photo: WebP at quality 0.8 for the main file and every smaller class, smallest first", async () => {
    const { env, log } = fakeEnv({ size: { width: 4000, height: 3000 } });
    const p = variantsOf(await prepareImage(fileOf(jpeg(4000, 3000), "image/jpeg", 2_000_000), "product", env));
    expect(p.type).toBe("image/webp");
    expect(p.width).toBe(1600);
    expect(p.variants.map((v) => v.width)).toEqual([480, 960]);
    expect([p.main, ...p.variants.map((v) => v.file)].every((f) => f.type === "image/webp")).toBe(true);
    expect(log.encodes.every((e) => e.type === "image/webp" && e.quality === 0.8)).toBe(true);
    // Halving steps from 4000 (2000, then 1600), then each smaller copy from the one before.
    expect(log.draws).toEqual([
      { from: 4000, w: 2000, h: 1500 },
      { from: 2000, w: 1600, h: 1200 },
      { from: 1600, w: 960, h: 720 },
      { from: 960, w: 480, h: 360 },
    ]);
    // The halving step and the three kept surfaces are all released.
    expect(log.released).toBe(4);
    expect(log.alphaChecks).toBe(0);
  });

  it("EXIF-rotated photo: drawn from the upright bitmap", async () => {
    const { env, log } = fakeEnv({ size: { width: 3000, height: 4000 } });
    const p = variantsOf(await prepareImage(fileOf(jpeg(4000, 3000, 6), "image/jpeg", 2_000_000), "product", env));
    expect(p.width).toBe(1600);
    expect(log.draws.at(-3)).toEqual({ from: 3000, w: 1600, h: 2133 });
  });

  it("PNG and WebP sources are processed the same way", async () => {
    for (const [bytes, type] of [[png(2000, 1000), "image/png"], [webpLossy(2000, 1000), "image/webp"]] as const) {
      const { env } = fakeEnv({ size: { width: 2000, height: 1000 } });
      const p = variantsOf(await prepareImage(fileOf(bytes, type, 1_500_000), "category", env));
      expect(p.width).toBe(1600);
      expect(p.type).toBe("image/webp");
    }
  });

  it("transparent PNG logo: WebP keeps the transparency; without WebP it stays PNG", async () => {
    const withWebp = fakeEnv({ size: { width: 1200, height: 600 }, alpha: true });
    const a = variantsOf(await prepareImage(fileOf(png(1200, 600), "image/png", 400_000), "logo", withWebp.env));
    expect(a).toMatchObject({ type: "image/webp", width: 480, variants: [] });

    const noWebp = fakeEnv({ size: { width: 1200, height: 600 }, alpha: true, webp: false });
    const b = variantsOf(await prepareImage(fileOf(png(1200, 600), "image/png", 400_000), "logo", noWebp.env));
    expect(b.type).toBe("image/png");
    expect(b.main.type).toBe("image/png");
    expect(noWebp.log.alphaChecks).toBe(1);
  });

  it("without a WebP encoder an opaque picture falls back to JPEG for every file", async () => {
    const { env, log } = fakeEnv({ size: { width: 3000, height: 2000 }, webp: false });
    const p = variantsOf(await prepareImage(fileOf(png(3000, 2000), "image/png", 3_000_000), "banner", env));
    expect(p.type).toBe("image/jpeg");
    expect([p.main, ...p.variants.map((v) => v.file)].every((f) => f.type === "image/jpeg")).toBe(true);
    expect(p.variants.map((v) => v.width)).toEqual([480, 960, 1600]);
    expect(log.encodes.slice(1).every((e) => e.type === "image/jpeg" && e.quality === 0.85)).toBe(true);
  });

  it("a JPEG never needs the transparency check", async () => {
    const { env, log } = fakeEnv({ size: { width: 3000, height: 2000 }, webp: false });
    expect(variantsOf(await prepareImage(fileOf(jpeg(3000, 2000), "image/jpeg", 3_000_000), "product", env)).type).toBe("image/jpeg");
    expect(log.alphaChecks).toBe(0);
  });

  it("a small picture is not redrawn at all", async () => {
    const { env, log } = fakeEnv({ size: { width: 200, height: 100 } });
    const file = fileOf(png(200, 100), "image/png", 8_000);
    const p = variantsOf(await prepareImage(file, "logo", env));
    expect(p.main).toBe(file);
    expect(p).toMatchObject({ type: "image/png", width: 480, variants: [] });
    expect(log.decoded).toBe(0);
  });

  it("very large pictures are never decoded; they upload as before", async () => {
    const { env, log } = fakeEnv({ size: { width: 9000, height: 6000 } });
    const file = fileOf(jpeg(9000, 6000), "image/jpeg", 4_000_000);
    expect(await prepareImage(file, "product", env)).toEqual({ kind: "original", file, type: "image/jpeg", reason: "too-many-pixels" });
    expect(log.decoded).toBe(0);
  });

  it("animated PNG and WebP keep every frame: uploaded as they are", async () => {
    for (const [bytes, type] of [[png(800, 800, { animated: true }), "image/png"], [webpExtended(800, 800, true), "image/webp"]] as const) {
      const { env, log } = fakeEnv({ size: { width: 800, height: 800 } });
      const file = fileOf(bytes, type, 1_000_000);
      expect(await prepareImage(file, "product", env)).toMatchObject({ kind: "original", file, reason: "animated" });
      expect(log.decoded).toBe(0);
    }
  });

  it("a picture the browser cannot decode uploads as before", async () => {
    const { env } = fakeEnv({ size: { width: 2000, height: 2000 }, decodeFails: true });
    const file = fileOf(jpeg(2000, 2000), "image/jpeg", 1_000_000);
    expect(await prepareImage(file, "product", env)).toMatchObject({ kind: "original", file, reason: "failed" });
  });

  it("a video is never treated as an image", async () => {
    const { env, log } = fakeEnv({ size: { width: 1920, height: 1080 } });
    const file = fileOf(new Uint8Array(64), "video/mp4");
    expect(await prepareImage(file, "banner", env)).toMatchObject({ kind: "original", reason: "not-an-image" });
    expect(log.decoded).toBe(0);
  });
});

describe("social sharing images", () => {
  it("is chosen for the shareImage setting only", () => {
    expect(purposeForSetting("shareImage")).toBe("social");
    expect(purposeForSetting("favicon")).toBe("logo");
  });

  it("becomes one JPEG, at most 1200 wide, on white, with no width class", async () => {
    const { env, log } = fakeEnv({ size: { width: 4000, height: 2100 } });
    const p = await prepareImage(fileOf(png(4000, 2100), "image/png", 2_000_000), "social", env);
    expect(p).toMatchObject({ kind: "single", type: "image/jpeg" });
    expect(log.draws.at(-1)).toMatchObject({ w: 1200, h: 630 });
    // Only the final copy is filled, so transparency survives the halving steps until then.
    expect(log.backgrounds).toEqual(["#ffffff"]);
    expect(log.encodes).toEqual([{ type: "image/jpeg", quality: 0.85 }]);
    expect(uploadRequestFor(p)).toEqual({ type: "image/jpeg", size: p.kind === "single" ? p.file.size : -1 });
  });

  it("redraws a small WebP too, without enlarging it", async () => {
    const { env, log } = fakeEnv({ size: { width: 600, height: 315 } });
    const p = await prepareImage(fileOf(webpLossy(600, 315), "image/webp", 20_000), "social", env);
    expect(p).toMatchObject({ kind: "single", type: "image/jpeg" });
    expect(log.draws).toEqual([{ from: 600, w: 600, h: 315 }]);
  });

  it("falls back to the original, with its reason, when the picture cannot be converted", async () => {
    const broken = fakeEnv({ size: { width: 1200, height: 630 }, decodeFails: true });
    const file = fileOf(jpeg(1200, 630), "image/jpeg", 500_000);
    expect(await prepareImage(file, "social", broken.env)).toEqual({ kind: "original", file, type: "image/jpeg", reason: "failed" });
    const animated = fileOf(png(800, 800, { animated: true }), "image/png", 500_000);
    expect(await prepareImage(animated, "social", broken.env)).toMatchObject({ kind: "original", reason: "animated" });
  });

  it("the uploader warns when a sharing image went up unprocessed", () => {
    const uploader = readFileSync("components/products/image-uploader.tsx", "utf8");
    expect(uploader).toContain('purpose === "social" && p.kind === "original"');
    expect(uploader).toContain("could not be optimised");
  });
});
