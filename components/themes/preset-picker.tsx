"use client";

import { useRouter } from "next/navigation";
import { motion } from "framer-motion";
import { Check, Laptop, Loader2 } from "lucide-react";
import { useMemo, useState } from "react";
import { toast } from "sonner";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Skeleton } from "@/components/ui/skeleton";
import { ROUTES } from "@/config/app";
import type { TemplateDocument } from "@/lib/templates/document";
import type { PreviewData } from "@/lib/themes/preview-data";
import { withPresetTokens, withSectionColors } from "@/lib/themes/presets";
import { ActionError, useApplyPreset, usePresets, useThemeDetail } from "@/lib/themes/queries";
import type { ThemePreset, ThemeSummary } from "@/lib/themes/types";
import { cn } from "@/lib/utils";
import { DEVICES, presetGroups } from "./preview-shared";
import { PreviewLoader, useImagesReady } from "./preview-loader";
import { NavigablePreview } from "./preview-pages";
import { ThemeFrame, type Device } from "./theme-frame";

type Props = { theme: ThemeSummary; canManage: boolean; data: PreviewData };

/** The colours a preset is drawn from, in the order that tells its story: the page, the ink, the brand and the accent. */
const SWATCH_ORDER = ["background", "text", "primary", "secondary", "accent"] as const;

/**
 * Online Store > Themes > Style presets: the ready-made looks designed for the store's current theme. Each card previews the
 * theme with the preset's colours, fonts and button shape laid over it. Apply saves it to the DRAFT only (the live store does
 * not change) and opens the editor, where every value can be adjusted before publishing.
 */
export function PresetPicker({ theme, canManage, data }: Props) {
  const router = useRouter();
  const presets = usePresets(theme.id);
  const detail = useThemeDetail(theme.slug);
  const apply = useApplyPreset();
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  const items = presets.data ?? [];
  const confirming = items.find((p) => p.id === confirmId) ?? null;
  const previewing = items.find((p) => p.id === previewId) ?? null;

  const doApply = async (preset: ThemePreset) => {
    try {
      await apply.mutateAsync({ presetId: preset.id });
      setConfirmId(null);
      setPreviewId(null);
      toast.success(`${preset.name} is ready to customize`, { description: "It is saved as a draft. Nothing changes on your live store until you publish." });
      router.push(ROUTES.themeEditor);
    } catch (error) {
      setConfirmId(null);
      toast.error(error instanceof ActionError ? error.message : "Could not apply the preset. Please try again.");
    }
  };

  if (presets.isLoading) return <PresetSkeleton />;
  if (presets.isError)
    return (
      <Alert variant="destructive">
        <AlertDescription className="flex items-center justify-between gap-3">
          {presets.error instanceof ActionError ? presets.error.message : "Style presets could not be loaded."}
          <Button size="sm" variant="outline" onClick={() => presets.refetch()}>Try again</Button>
        </AlertDescription>
      </Alert>
    );
  // A theme without presets simply has no section.
  if (items.length === 0) return null;

  return (
    <section aria-labelledby="style-presets" className="space-y-3">
      <div>
        <h2 id="style-presets" className="text-base font-semibold">Style presets</h2>
        <p className="text-sm text-muted-foreground">
          {items.length} looks designed for {theme.name}. Colours, fonts and button shape change; your pages and content do not.
        </p>
      </div>
      <ul className="grid gap-5 md:grid-cols-3">
        {items.map((preset) => (
          <li key={preset.id}>
            <PresetCard preset={preset} theme={detail.data} data={data} canManage={canManage} onPreview={() => setPreviewId(preset.id)} onApply={() => setConfirmId(preset.id)} />
          </li>
        ))}
      </ul>

      <PresetPreviewDialog preset={previewing} themeDetail={detail.data} data={data} canManage={canManage} applying={apply.isPending} onClose={() => setPreviewId(null)} onApply={(p) => setConfirmId(p.id)} />

      <AlertDialog open={confirming !== null} onOpenChange={(open) => { if (!open) setConfirmId(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Apply {confirming?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              This replaces the colours, fonts, button shape and page width in your draft with this preset. Your pages, sections and content are kept, and your live store stays exactly as it is until you publish. You can keep adjusting everything in the editor.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={apply.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction disabled={apply.isPending} onClick={(e) => { e.preventDefault(); if (confirming) void doApply(confirming); }}>
              {apply.isPending ? <Loader2 className="animate-spin" aria-hidden /> : null} Apply preset
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

function Swatches({ preset }: { preset: ThemePreset }) {
  return (
    <div className="flex items-center gap-1" role="img" aria-label={`${preset.name} colours`}>
      {SWATCH_ORDER.filter((k) => preset.swatches[k]).map((k) => (
        <span key={k} className="size-5 rounded-full border border-black/10" style={{ backgroundColor: preset.swatches[k] }} />
      ))}
    </div>
  );
}

function PresetCard({ preset, theme, data, canManage, onPreview, onApply }: { preset: ThemePreset; theme: ReturnType<typeof useThemeDetail>["data"]; data: PreviewData; canManage: boolean; onPreview: () => void; onApply: () => void }) {
  const doc = useMemo(() => withSectionColors(theme?.documents.index as unknown as TemplateDocument | undefined, "index", preset.sectionColors), [theme, preset.sectionColors]);
  const styled = useMemo(() => withPresetTokens(theme?.documents.theme_settings, preset.tokens), [theme, preset.tokens]);
  const groups = useMemo(() => (theme ? presetGroups(theme.documents, preset.sectionColors) : undefined), [theme, preset.sectionColors]);
  const [imagesRef, imagesReady] = useImagesReady(Boolean(doc));
  return (
    <motion.article initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.15 }} className={cn("group flex h-full flex-col overflow-hidden rounded-lg border bg-card shadow-xs transition-shadow hover:shadow-md", preset.isSelected && "ring-2 ring-foreground")}>
      {/* The live frame holds the storefront's own buttons, so it is inert and a sibling button covers it. */}
      <div className="relative w-full overflow-hidden border-b bg-muted">
        <div inert aria-hidden="true" ref={imagesRef}>
          {doc ? <ThemeFrame document={doc} theme={styled} groups={groups} data={data} cropHeight={260} className="pointer-events-none" /> : <div className="h-[260px] w-full" />}
        </div>
        <PreviewLoader ready={imagesReady} />
        <button type="button" onClick={onPreview} aria-label={`Preview ${preset.name}`} className="absolute inset-0 flex items-end justify-center bg-gradient-to-t from-black/30 to-transparent pb-3 opacity-0 outline-none transition-opacity hover:opacity-100 focus-visible:opacity-100 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset">
          <span className="rounded-md bg-white/95 px-3 py-1.5 text-xs font-medium text-neutral-900 shadow-sm">Preview preset</span>
        </button>
      </div>
      <div className="flex flex-1 flex-col gap-3 p-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="truncate text-sm font-semibold">{preset.name}</h3>
            {preset.isSelected ? <Badge variant="secondary"><Check className="size-3" aria-hidden /> Applied</Badge> : null}
          </div>
          <Swatches preset={preset} />
          <p className="line-clamp-3 text-xs text-muted-foreground">{preset.description}</p>
        </div>
        <div className="mt-auto flex gap-2">
          <Button size="sm" variant="outline" className="flex-1" onClick={onPreview}>Preview</Button>
          {canManage ? <Button size="sm" className="flex-1" onClick={onApply}>{preset.isSelected ? "Apply again" : "Apply preset"}</Button> : null}
        </div>
      </div>
    </motion.article>
  );
}

function PresetPreviewDialog({ preset, themeDetail, data, canManage, applying, onClose, onApply }: { preset: ThemePreset | null; themeDetail: ReturnType<typeof useThemeDetail>["data"]; data: PreviewData; canManage: boolean; applying: boolean; onClose: () => void; onApply: (preset: ThemePreset) => void }) {
  const [device, setDevice] = useState<Device>("desktop");
  const doc = useMemo(() => (preset ? withSectionColors(themeDetail?.documents.index as unknown as TemplateDocument | undefined, "index", preset.sectionColors) : undefined), [themeDetail, preset]);
  const styled = useMemo(() => (preset ? withPresetTokens(themeDetail?.documents.theme_settings, preset.tokens) : null), [themeDetail, preset]);
  const groups = useMemo(() => (preset && themeDetail ? presetGroups(themeDetail.documents, preset.sectionColors) : undefined), [themeDetail, preset]);
  // Every page a link can open carries the preset's colours, as the home page does.
  const docs = useMemo(() => ({ index: doc, product: preset ? withSectionColors(themeDetail?.documents.product as unknown as TemplateDocument | undefined, "product", preset.sectionColors) : undefined, collection: preset ? withSectionColors(themeDetail?.documents.collection as unknown as TemplateDocument | undefined, "collection", preset.sectionColors) : undefined }), [themeDetail, preset, doc]);
  const [imagesRef, imagesReady] = useImagesReady(Boolean(doc && preset), 9000);
  return (
    <Dialog open={preset !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="flex h-[calc(100dvh-2rem)] max-w-none flex-col gap-0 p-0 duration-150 [--tw-enter-scale:1]! [--tw-exit-scale:1]! sm:max-w-[min(1400px,calc(100%-2rem))]">
        <DialogHeader className="flex flex-row flex-wrap items-center justify-between gap-3 border-b p-4 pr-12">
          <div className="min-w-0 space-y-1">
            <DialogTitle>{preset?.name ?? "Preset preview"}</DialogTitle>
            <DialogDescription className="line-clamp-1">{preset?.description}</DialogDescription>
            {preset ? <Swatches preset={preset} /> : null}
          </div>
          <div className="flex items-center gap-2">
            <div className="flex rounded-md border p-0.5" role="group" aria-label="Preview size">
              {DEVICES.map(({ id, label, icon: Icon }) => (
                <Button key={id} size="icon-sm" variant={device === id ? "secondary" : "ghost"} onClick={() => setDevice(id)} aria-label={label} aria-pressed={device === id}>
                  <Icon aria-hidden />
                </Button>
              ))}
            </div>
            {canManage && preset ? (
              <Button onClick={() => onApply(preset)} disabled={applying}>
                {applying ? <Loader2 className="animate-spin" aria-hidden /> : null} Apply preset
              </Button>
            ) : null}
          </div>
        </DialogHeader>
        <div className="min-h-0 flex-1 overflow-auto bg-muted/60 p-4">
          {doc && styled && themeDetail ? (
            <div className={cn("relative mx-auto overflow-hidden rounded-md border bg-white shadow-sm", device === "desktop" ? "w-full" : device === "tablet" ? "w-[820px] max-w-full" : "w-[390px] max-w-full")}>
              <div ref={imagesRef}>
                <NavigablePreview docs={docs} theme={styled} groups={groups} data={data} device={device} />
              </div>
              <PreviewLoader ready={imagesReady} />
            </div>
          ) : (
            <div className="flex h-60 items-center justify-center text-sm text-muted-foreground"><Laptop className="mr-2 size-4" aria-hidden /> Loading the preview</div>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function PresetSkeleton() {
  return (
    <div className="space-y-3" aria-busy="true" aria-label="Loading style presets">
      <Skeleton className="h-5 w-32" />
      <div className="grid gap-5 md:grid-cols-3">
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="overflow-hidden rounded-lg border bg-card">
            <Skeleton className="h-[260px] w-full rounded-none" />
            <div className="space-y-2 p-4"><Skeleton className="h-4 w-1/3" /><Skeleton className="h-3 w-full" /><Skeleton className="h-8 w-full" /></div>
          </div>
        ))}
      </div>
    </div>
  );
}
