"use client";

import { ArrowLeft, Home } from "lucide-react";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import type { StoreRoute } from "@/lib/storefront/pages";
import type { TemplateDocument } from "@/lib/templates/document";
import { isMiss, missMessage, routeOf, viewForRoute, type PreviewDocs } from "@/lib/themes/preview-pages";
import type { PreviewStoreData } from "@/lib/themes/types";
import { ThemeFrame, type Device, type ThemeFrameProps } from "./theme-frame";

type Props = Pick<ThemeFrameProps, "theme" | "groups" | "device" | "className"> & {
  docs: PreviewDocs;
  data: PreviewStoreData;
  /** Lays something over each page (a preset's colours). */
  shape?: (doc: TemplateDocument, kind: "index" | "product" | "collection") => TemplateDocument;
  /** What to show before the first click, when that is not the home page (the page being edited). */
  start?: { document: TemplateDocument; resource?: Record<string, unknown>; label: string };
};

const HOME: StoreRoute = { page: "home" };

/**
 * A theme preview that can be walked through like the live store: a click on a link opens the page it leads to (Home, a product,
 * a collection, Cart, About, Contact ...) inside the same frame. Back and Home sit above the page. Nothing is saved or navigated.
 */
export function NavigablePreview({ docs, theme, groups, data, device = "desktop", shape, start, className }: Props) {
  // `null` is the starting page; the trail holds the pages left behind, for Back.
  const [route, setRoute] = useState<StoreRoute | null>(start ? null : HOME);
  const [trail, setTrail] = useState<(StoreRoute | null)[]>([]);
  const top = useRef<HTMLDivElement>(null);
  const moved = useRef(false);

  const view = useMemo(() => {
    if (route === null && start) return start;
    const v = viewForRoute(route ?? HOME, docs, theme, data, shape);
    return isMiss(v) ? (start ?? null) : v;
  }, [route, start, docs, theme, data, shape]);

  // A link to a part of a page ("/#products", "#reviews"): scrolls the page's own window to that part.
  const scrollToAnchor = useCallback((id: string) => {
    if (!id) return;
    window.setTimeout(() => {
      const screen = top.current?.querySelector("iframe")?.contentDocument ?? document;
      let name = id;
      try { name = decodeURIComponent(id); } catch { /* keep the raw id */ }
      screen.getElementById(name)?.scrollIntoView({ block: "start", behavior: "smooth" });
    }, 120);
  }, []);

  const go = useCallback(
    (href: string) => {
      const hash = href.includes("#") ? href.slice(href.indexOf("#") + 1) : "";
      if (href.startsWith("#")) return scrollToAnchor(hash);
      const found0 = routeOf(href);
      // Most themes write their Shop link as "/#products". A preview opens the shop page for it, so the link visibly goes somewhere.
      const next: StoreRoute | null = found0?.page === "home" && hash === "products" ? { page: "products" } : found0;
      if (!next) {
        if (href && !href.startsWith("mailto:") && !href.startsWith("tel:")) toast.message(missMessage(href));
        return;
      }
      // A link to the page already open stays on it (and scrolls to the part it names).
      const here = route ?? HOME;
      if (next.page === "home" && here.page === "home" && route !== null) return scrollToAnchor(hash);
      const found = viewForRoute(next, docs, theme, data, shape);
      if (isMiss(found)) return void toast.message(found.message);
      setTrail((t) => [...t.slice(-19), route]);
      setRoute(next);
      moved.current = true;
      scrollToAnchor(next === found0 ? hash : "");
    },
    [docs, theme, data, shape, route, scrollToAnchor],
  );

  const back = () => {
    const last = trail[trail.length - 1];
    if (last === undefined) return;
    setTrail((t) => t.slice(0, -1));
    setRoute(last);
    moved.current = true;
  };
  const home = () => {
    setTrail((t) => [...t.slice(-19), route]);
    setRoute(HOME);
    moved.current = true;
  };

  // A new page opens at its top, whatever the scroll of the dialog around it.
  useEffect(() => {
    if (moved.current) top.current?.scrollIntoView({ block: "nearest" });
  }, [route]);

  if (!view) return null;
  const atStart = route === null || route.page === "home";
  return (
    <div ref={top}>
      {trail.length > 0 || !atStart ? (
        <div className="flex items-center gap-2 border-b bg-background px-3 py-1.5 text-xs">
          <Button type="button" size="sm" variant="ghost" onClick={back} disabled={trail.length === 0}><ArrowLeft aria-hidden /> Back</Button>
          <Button type="button" size="sm" variant="ghost" onClick={home} disabled={route?.page === "home"}><Home aria-hidden /> Home</Button>
          <span className="truncate text-muted-foreground" aria-live="polite">{view.label}</span>
        </div>
      ) : null}
      <ThemeFrame document={view.document} theme={theme} groups={groups} data={data} device={device as Device} mode="preview" resource={view.resource} onNavigate={go} className={className} />
    </div>
  );
}
