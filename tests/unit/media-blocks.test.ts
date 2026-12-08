import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DividerBlock } from "@/components/storefront/engine/blocks/divider";
import { IconBlock } from "@/components/storefront/engine/blocks/icon";
import { SpacerBlock } from "@/components/storefront/engine/blocks/spacer";
import { VideoBlock } from "@/components/storefront/engine/blocks/video";
import { renderBlockComponent } from "@/components/storefront/engine/blocks";
import { ICON_NAMES, videoSourceOf } from "@/lib/templates/blocks-media";
import type { RenderContext } from "@/components/storefront/engine/types";
import type { ComponentNode } from "@/lib/templates/document";

const ctx = { mode: "public", store: { name: "S", slug: "s" } } as unknown as RenderContext;
const node = (type: string, settings: Record<string, unknown>): ComponentNode => ({ type, settings, blocks: {}, block_order: [] });
const html = (el: React.ReactNode) => renderToStaticMarkup(el as React.ReactElement);

describe("video addresses", () => {
  it("knows YouTube, Vimeo and direct files", () => {
    expect(videoSourceOf("https://www.youtube.com/watch?v=dQw4w9WgXcQ")).toEqual({ kind: "youtube", src: "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ" });
    expect(videoSourceOf("https://youtu.be/dQw4w9WgXcQ")?.kind).toBe("youtube");
    expect(videoSourceOf("https://vimeo.com/123456789")).toEqual({ kind: "vimeo", src: "https://player.vimeo.com/video/123456789" });
    expect(videoSourceOf("https://cdn.example.com/a/clip.mp4")).toEqual({ kind: "file", src: "https://cdn.example.com/a/clip.mp4" });
  });
  it("refuses everything else", () => {
    for (const bad of ["javascript:alert(1)", "http://youtu.be/dQw4w9WgXcQ", "https://evil.example/embed/x", "https://youtube.com/watch?v=short", "https://example.com/page.html", "", null, 5])
      expect(videoSourceOf(bad), String(bad)).toBeNull();
  });
});

describe("the new blocks", () => {
  it("draw an icon from the closed list, and fall back to a star", () => {
    expect(ICON_NAMES.length).toBeGreaterThan(20);
    expect(html(createElement(IconBlock, { node: node("icon", { icon: "truck", size: 40 }), context: ctx }))).toContain("<svg");
    expect(html(createElement(IconBlock, { node: node("icon", { icon: "<script>" }), context: ctx }))).toContain("<svg");
  });
  it("link an icon only to a safe address", () => {
    expect(html(createElement(IconBlock, { node: node("icon", { link: "/about" }), context: ctx }))).toContain('href="/about"');
    expect(html(createElement(IconBlock, { node: node("icon", { link: "javascript:alert(1)" }), context: ctx }))).not.toContain("javascript");
  });
  it("draw a divider with only validated values", () => {
    const out = html(createElement(DividerBlock, { node: node("divider", { lineStyle: "dashed", thickness: 3, width: 50, color: "#112233" }), context: ctx }));
    expect(out).toContain("3px dashed #112233");
    expect(html(createElement(DividerBlock, { node: node("divider", { color: "red;} body{x:y", lineStyle: "x" }), context: ctx }))).not.toContain("body{");
  });
  it("draw a spacer, with its own height on phones", () => {
    expect(html(createElement(SpacerBlock, { node: node("spacer", { height: 40 }), context: ctx }))).toContain("height:40px");
    expect(html(createElement(SpacerBlock, { node: node("spacer", { height: 40, mobileHeight: 12 }), context: ctx }))).toContain("height:12px");
  });
  it("draw a video in a sandboxed player, or nothing for an unknown address", () => {
    const yt = html(createElement(VideoBlock, { node: node("video", { url: "https://youtu.be/dQw4w9WgXcQ" }), context: ctx }));
    expect(yt).toContain("youtube-nocookie.com/embed/dQw4w9WgXcQ");
    expect(yt).toContain("sandbox=");
    expect(html(createElement(VideoBlock, { node: node("video", { url: "https://evil.example/x" }), context: ctx }))).toBe("");
    expect(html(createElement(VideoBlock, { node: node("video", { url: "https://cdn.example.com/c.mp4", autoplay: true }), context: ctx }))).toContain("<video");
  });
  it("are known to the block renderer", () => {
    for (const type of ["icon", "divider", "spacer", "video"]) expect(renderBlockComponent(node(type, {}), { ...ctx, mode: "editor" } as RenderContext, "b1")).not.toBeNull();
  });
});
