"use client";

import { Palette } from "lucide-react";
import { PreviewLoader, useImagesReady } from "@/components/themes/preview-loader";
import { ThemeFrame } from "@/components/themes/theme-frame";
import type { TemplateDocument } from "@/lib/templates/document";
import type { PreviewStoreData } from "@/lib/themes/types";

export type LivePreviewDesign = {
  document: Record<string, unknown>;
  theme: Record<string, unknown> | null;
  groups: { header?: Record<string, unknown> | null; footer?: Record<string, unknown> | null; announcement?: Record<string, unknown> | null };
};

/** The store as shoppers get it now (the published design, never the draft) in a small browser frame, as on the Themes page. */
export function LiveStorePreview({ host, design, data }: { host: string; design: LivePreviewDesign | null; data: PreviewStoreData | null }) {
  const doc = design?.document as unknown as TemplateDocument | undefined;
  const [imagesRef, imagesReady] = useImagesReady(Boolean(doc && data));
  const group = (g: Record<string, unknown> | null | undefined) => (g as unknown as TemplateDocument) ?? null;

  return (
    <div className="w-full shrink-0 md:w-72">
      <div className="overflow-hidden rounded-lg border bg-card shadow-sm">
        <div className="flex items-center gap-2 border-b bg-muted/60 px-2.5 py-1.5">
          <span className="flex gap-1" aria-hidden>
            <span className="size-1.5 rounded-full bg-red-400/70" /><span className="size-1.5 rounded-full bg-amber-400/70" /><span className="size-1.5 rounded-full bg-emerald-400/70" />
          </span>
          <span className="min-w-0 flex-1 truncate rounded bg-background px-2 py-0.5 text-center font-mono text-[10px] text-muted-foreground">{host}</span>
        </div>
        <div className="relative h-40 overflow-hidden bg-white">
          {design && doc && data ? (
            <>
              <div aria-hidden inert ref={imagesRef} className="pointer-events-none">
                <ThemeFrame document={doc} theme={design.theme} groups={{ header: group(design.groups.header), footer: group(design.groups.footer), announcement: group(design.groups.announcement) }} data={data} cropHeight={160} />
              </div>
              <PreviewLoader ready={imagesReady} />
            </>
          ) : (
            <div className="flex h-full flex-col items-center justify-center gap-1.5 px-4 text-center text-xs text-muted-foreground">
              <Palette className="size-5" aria-hidden />
              {design ? "Preview unavailable" : "Nothing is deployed yet"}
            </div>
          )}
        </div>
      </div>
      <p className="mt-1.5 text-xs text-muted-foreground">{design ? "What shoppers see now" : "Publish to deploy your theme"}</p>
    </div>
  );
}
