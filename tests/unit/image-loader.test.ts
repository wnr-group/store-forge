import fs from "node:fs";
import path from "node:path";
import { getImageProps } from "next/image";
import { afterEach, describe, expect, it, vi } from "vitest";
import storeImageLoader from "@/lib/images/loader";
import { showsStoredImage, smallerVariantWidths, variantWidthOf, widthClassFor, withVariantWidth } from "@/lib/images/variants";
import { findSettingForClick } from "@/lib/editor/locate";

/** Images bypass the /_next/image optimizer: stored variants are picked by width, everything else is served as is. */

const ROOT = path.resolve(import.meta.dirname, "../..");
const BASE = "https://abc.supabase.co/storage/v1/object/public/products";
const ID = "0f8fad5b-d9cb-469f-a165-70867728950e";
const main = (w: number, ext = "webp") => `${BASE}/t1/p1/${ID}.r${w}.${ext}`;
const load = (src: string, width: number) => storeImageLoader({ src, width, quality: 75 });
/** The file a loader address stands for: the address without the `#w=` fragment (a fragment is never sent to the server). */
const file = (url: string) => url.replace(/[#&]w=d+$/, "").replace(/#$/, "");
const served = (src: string, width: number) => file(load(src, width));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe("the variant helpers", () => {
  it("read the width class only from a real variant name", () => {
    expect(variantWidthOf(main(1600))).toBe(1600);
    expect(variantWidthOf(`${main(960)}?v=2`)).toBe(960);
    expect(variantWidthOf(`${BASE}/t1/p1/${ID}.webp`)).toBeNull();
    expect(variantWidthOf(`${BASE}/t1/p1/photo.r960.webp`)).toBeNull();
    expect(variantWidthOf(`${BASE}/t1/p1/${ID}.r128.png`)).toBeNull();
    expect(variantWidthOf(`${BASE}/t1/p1/${ID}.r960.gif`)).toBeNull();
  });

  it("swap the width marker and keep any query or hash", () => {
    expect(withVariantWidth(`${main(1600)}?a=1#x`, 480)).toBe(`${BASE}/t1/p1/${ID}.r480.webp?a=1#x`);
    expect(withVariantWidth("/themes/plain/hero.jpg", 480)).toBe("/themes/plain/hero.jpg");
  });

  it("smaller widths are exactly the API's ladder below a class", () => {
    expect(smallerVariantWidths(480)).toEqual([]);
    expect(smallerVariantWidths(1600)).toEqual([480, 960]);
    expect(smallerVariantWidths(2400)).toEqual([480, 960, 1600]);
  });

  it("a picture is stored at the smallest class that holds it, capped by its purpose", () => {
    expect(widthClassFor(300, 1600)).toBe(480);
    expect(widthClassFor(480, 1600)).toBe(480);
    expect(widthClassFor(700, 1600)).toBe(960);
    expect(widthClassFor(1200, 1600)).toBe(1600);
    expect(widthClassFor(5000, 1600)).toBe(1600);
    expect(widthClassFor(5000, 2400)).toBe(2400);
    expect(widthClassFor(5000, 480)).toBe(480);
  });
});

describe("the custom image loader", () => {
  it.each([480, 960, 1600, 2400])("a main image of class %i never asks for a file above its own class", (m) => {
    for (const requested of [16, 256, 480, 640, 960, 1080, 1600, 1920, 2400, 3840]) {
      const w = variantWidthOf(load(main(m), requested));
      expect(w).not.toBeNull();
      expect(w!).toBeLessThanOrEqual(m);
    }
  });

  it("picks the smallest stored width at least as wide as requested", () => {
    expect(served(main(2400), 16)).toBe(main(480));
    expect(served(main(2400), 480)).toBe(main(480));
    expect(served(main(2400), 481)).toBe(main(960));
    expect(served(main(2400), 1080)).toBe(main(1600));
    expect(served(main(2400), 1920)).toBe(main(2400));
    expect(served(main(2400), 3840)).toBe(main(2400));
    expect(served(main(1600), 1920)).toBe(main(1600));
    expect(served(main(960, "jpg"), 640)).toBe(main(960, "jpg"));
    expect(served(main(960, "png"), 200)).toBe(main(480, "png"));
    expect(served(main(480), 3840)).toBe(main(480));
  });

  it("serves older images, theme pictures, other sites and previews as they are, never returning the input unchanged", () => {
    const legacy = `${BASE}/t1/p1/${ID}.webp`;
    const cdn = "https://cdn.example.com/x/" + `${ID}.r1600.webp`;
    for (const src of [legacy, main(480), `${main(480)}?v=2`, "/themes/plain/hero.jpg", "/logo.png", "https://images.example.com/a.jpg", cdn]) {
      for (const width of [16, 400, 640, 3840]) {
        const url = load(src, width);
        expect(url).not.toBe(src);
        expect(url).toBe(`${src}${src.includes("#") ? "&" : "#"}w=${width}`);
        expect(file(url)).toBe(src);
      }
    }
    // A main image asked for its own class (no smaller file applies) is also tagged.
    expect(load(main(1600), 1600)).toBe(`${main(1600)}#w=1600`);
    // The query string stays in front of the fragment, so the request line is unchanged.
    expect(load(`${main(480)}?v=2`, 400)).toBe(`${main(480)}?v=2#w=400`);
    // An address that already has a fragment keeps it.
    expect(load("/themes/a.png#x", 400)).toBe("/themes/a.png#x&w=400");
  });

  it("leaves blob: and data: previews alone (next/image never sends them to a loader)", () => {
    for (const src of ["blob:http://localhost/abc", "data:image/png;base64,AAAA"]) expect(load(src, 640)).toBe(src);
  });

  it("only ever adds a fragment: the part of the address a server sees is unchanged", () => {
    for (const src of [main(480), `${BASE}/t1/p1/${ID}.webp`, "/themes/plain/hero.jpg", "https://example.com/z.webp?x=1"]) {
      const url = new URL(load(src, 640), "http://localhost");
      const plain = new URL(src, "http://localhost");
      expect(url.href.split("#")[0]).toBe(plain.href.split("#")[0]);
    }
  });

  it("never produces an /_next/image address", () => {
    for (const src of [main(2400), `${BASE}/t1/p1/${ID}.jpg`, "/themes/x/y.png", "https://example.com/z.webp"]) {
      for (const width of [16, 640, 1080, 3840]) expect(load(src, width)).not.toContain("/_next/image");
    }
  });

  it("next/image builds its srcset from the stored variants", () => {
    const { props } = getImageProps({ src: main(1600), alt: "", fill: true, sizes: "100vw", loader: storeImageLoader });
    const entries = props.srcSet!.split(", ").map((e) => e.split(" "));
    expect(entries.length).toBeGreaterThan(3);
    const urls = new Set(entries.map(([u]) => file(u)));
    expect(urls).toEqual(new Set([main(960), main(1600)]));
    expect(entries.find(([, d]) => d === "640w")![0]).toBe(main(960));
    expect(file(entries.find(([, d]) => d === "3840w")![0])).toBe(main(1600));
    expect(file(props.src as string)).toBe(main(1600));
    expect(props.srcSet).not.toContain("/_next/image");

    const small = getImageProps({ src: main(2400), alt: "", width: 200, height: 200, loader: storeImageLoader }).props;
    // 200 px wide: 256 px at 1x, 640 px at 2x.
    expect(small.srcSet).toBe(`${main(480)} 1x, ${main(960)} 2x`);
  });

  it("an older image keeps working: every srcset entry is the file itself", () => {
    const legacy = `${BASE}/t1/p1/${ID}.webp`;
    const { props } = getImageProps({ src: legacy, alt: "", fill: true, sizes: "50vw", loader: storeImageLoader });
    expect(file(props.src as string)).toBe(legacy);
    expect(new Set(props.srcSet!.split(", ").map((e) => file(e.split(" ")[0])))).toEqual(new Set([legacy]));
  });

  it("unoptimized images skip the loader entirely", () => {
    const { props } = getImageProps({ src: main(1600), alt: "", width: 100, height: 100, unoptimized: true, loader: storeImageLoader });
    expect(props.src).toBe(main(1600));
    expect(props.srcSet).toBeUndefined();
  });
});

describe("the app is configured for the loader", () => {
  it("next.config.ts uses the custom loader file and keeps the storage host allowed", async () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    vi.resetModules();
    const { default: config } = await import("../../next.config");
    expect(config.images?.loader).toBe("custom");
    expect(config.images?.loaderFile).toBe("./lib/images/loader.ts");
    expect(fs.existsSync(path.join(ROOT, config.images!.loaderFile!))).toBe(true);
    expect(config.images?.unoptimized).toBeUndefined();
    expect(config.images?.remotePatterns?.length).toBeGreaterThan(0);
  });

  it("no source file builds /_next/image addresses itself (in a string literal)", () => {
    const walk = (dir: string): string[] =>
      fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => {
        const rel = path.posix.join(dir, e.name);
        return e.isDirectory() ? walk(rel) : /\.(ts|tsx)$/.test(e.name) ? [rel] : [];
      });
    const offenders = ["app", "components", "lib"].flatMap(walk).filter((f) => /["'`][^"'`\n]*\/_next\/image/.test(fs.readFileSync(path.join(ROOT, f), "utf8")));
    expect(offenders).toEqual([]);
  });
});

describe("click-to-edit finds a picture shown at a smaller size", () => {
  const descriptors = [{ id: "image", type: "image", label: "Image", default: null }] as never;
  const stored = `t1/store/${ID}.r2400.webp`;
  const url = (w: number) => `${BASE}/t1/store/${ID}.r${w}.webp`;

  it("matches every width class of the stored image, and only that image", () => {
    const candidates = [{ descriptors, settings: { image: { path: stored } } }];
    for (const w of [480, 960, 1600, 2400]) expect(findSettingForClick(candidates, { image: url(w) })).toBe("image");
    expect(findSettingForClick(candidates, { image: `${BASE}/t1/store/0f8fad5b-d9cb-469f-a165-70867728950f.r960.webp` })).toBeNull();
    expect(findSettingForClick(candidates, { image: `${BASE}/t1/store/${ID}.r960.jpg` })).toBeNull();
    expect(findSettingForClick(candidates, { image: `${BASE}/t2/store/${ID}.r960.webp` })).toBeNull();
  });

  it("older paths and theme pictures still match as before", () => {
    expect(showsStoredImage(`${BASE}/t1/store/hero.jpg`, "t1/store/hero.jpg")).toBe(true);
    expect(showsStoredImage(`${BASE}/t1/store/hero2.jpg`, "t1/store/hero.png")).toBe(false);
    const candidates = [{ descriptors, settings: { image: { asset: "plain/hero.jpg" } } }];
    expect(findSettingForClick(candidates, { image: "/themes/plain/hero.jpg" })).toBe("image");
  });
});
