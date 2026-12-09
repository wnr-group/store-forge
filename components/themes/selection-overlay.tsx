"use client";

import { ArrowDown, ArrowUp, ClipboardCopy, ClipboardPaste, Copy, Eye, EyeOff, GripVertical, ImageOff, ImagePlus, Lock, Paintbrush, Plus, Trash2, Unlock } from "lucide-react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { HEADER_PARTS, PART_ORDER_LIMIT, isHeaderPart } from "@/lib/editor/parts";
import type { Placement } from "@/lib/themes/editor/drop";

export type Pick = { sectionId: string; blockId?: string; /** A part of a header (logo, search, account, cart, wishlist). */ part?: string };
type Box = { top: number; left: number; width: number; height: number };

/**
 * The product card picked on the page, and what its + menu offers. `index` is the card's position among the cards of its section.
 * `items` are the elements a card can show, `on` says which it shows now; `onToggle` adds (true) or removes (false) one.
 */
export type CardTools = {
  sectionId: string;
  index: number;
  disabled: boolean;
  items: { key: string; label: string; help: string; on: boolean; /** What the card shows for it now (the name, the price ...). */ value?: string; /** The field of the product this element edits; none for an element that is only shown or hidden. */ edit?: string }[];
  onToggle: (key: string, on: boolean) => void;
  /** Opens the product's own details (name, price, picture ...) with this field first. */
  onEdit: (field: string) => void;
  /** What the card is called ("Product card", "Collection card") and what the menu heads ("Edit product" ...). */
  title: string;
  menuTitle: string;
  /** Adds a new one to the store ("Add a new product"); left out where adding is not possible (demo, no access). */
  addLabel?: string;
  onAdd?: () => void;
};

/**
 * What a selected section or element of the page can do from the preview itself: move (by dragging the handle, or a step up or
 * down), duplicate, copy, hide and remove. `sectionIds` are the sections of the page being edited, the only places a drag may land;
 * `onDrop` receives where the drop would land and the editor decides (and says why not).
 */
export type ElementTools = {
  label: string;
  sectionIds: string[];
  disabled: boolean;
  hidden: boolean;
  canUp: boolean;
  canDown: boolean;
  /** Only sections are hidden here; an element is hidden with its style controls. */
  canHide: boolean;
  /** A shared section (the header, the footer): it cannot be duplicated, copied or removed, only changed and hidden. */
  global: boolean;
  /** The element, or something around it, is locked: it cannot be moved, hidden or removed until it is unlocked. */
  locked: boolean;
  /** The lock is on this very element (not only on a section around it): only then can it be taken off here. */
  lockedOwn: boolean;
  canPaste: boolean;
  canPasteStyle: boolean;
  onPaste: () => void;
  onToggleLock: () => void;
  /** A part of a header was dragged to a new place among the parts around it: the order each part now has. */
  onPartOrder: (orders: Record<string, number>) => void;
  /** The pictures the element holds (its image settings), and whether each has one. Empty when it holds none. */
  images: { key: string; label: string; has: boolean }[];
  /** Opens the upload control for the element's pictures. */
  onOpenImages: () => void;
  /** Takes the picture out of one of its image settings. */
  onRemoveImage: (key: string) => void;
  onCopyStyle: () => void;
  onPasteStyle: () => void;
  /** The element can be sized (its style has a maximum width and a minimum height): resize handles show on it. */
  canResize: boolean;
  onResize: (patch: { maxWidth?: number; minHeight?: number }) => void;
  onStep: (direction: -1 | 1) => void;
  onDuplicate: () => void;
  onCopy: () => void;
  onToggleHidden: () => void;
  onRemove: () => void;
  onDrop: (activeId: string, overId: string, placement: Placement) => void;
  /** The kinds of element that can be added next to the selection (heading, text ...), and the call that adds one where it is dropped. */
  addTypes: { type: string; name: string }[];
  onInsert: (type: string, overId: string, placement: Placement) => void;
};

const BLUE = "#2563eb";
const DROP_EASE = "top 90ms ease-out, left 90ms ease-out, width 90ms ease-out, height 90ms ease-out";

/** The element of a header part that is on screen (a part can be drawn twice: in the bar and in a phone menu). */
export function partElement(frame: HTMLElement, sectionId: string, part: string): HTMLElement | null {
  const parts = Array.from(frame.querySelectorAll<HTMLElement>(`[data-sf-section="${CSS.escape(sectionId)}"] [data-sf-part="${CSS.escape(part)}"], [data-sf-part="${CSS.escape(part)}"]`));
  // A wrapper with no box of its own (it only groups its children) is measured by the first child that has one.
  for (const el of parts) {
    if (el.getBoundingClientRect().width > 0) return el;
    const inner = Array.from(el.querySelectorAll<HTMLElement>("*")).find((c) => c.getBoundingClientRect().width > 0);
    if (inner) return inner;
  }
  return null;
}

function elementFor(frame: HTMLElement, pick: Pick | null): HTMLElement | null {
  if (!pick) return null;
  if (pick.part) {
    return partElement(frame, pick.sectionId, pick.part);
  }
  const byBlock = pick.blockId ? frame.querySelector<HTMLElement>(`[data-sf-block="${CSS.escape(pick.blockId)}"]`) : null;
  return byBlock ?? frame.querySelector<HTMLElement>(`[data-sf-section="${CSS.escape(pick.sectionId)}"]`);
}

const same = (a: Box | null, b: Box | null) => (a === null || b === null ? a === b : a.top === b.top && a.left === b.left && a.width === b.width && a.height === b.height);

/**
 * Draws the selection and hover borders on top of the preview, like a page builder: a solid blue border and a name tag on the
 * selected element, a lighter border on the one under the pointer. They are measured from the real elements and drawn in a layer
 * above the page, so no section's overflow can clip them and they never change the page's own layout. The layer sits in the
 * preview window, which scrolls as one page, so a box only needs measuring again when something resizes or moves.
 */
export function SelectionOverlay({ frame, selected, hover, labelFor, card, tools, menuAt, onMenuClose, press, scale = 1 }: { frame: React.RefObject<HTMLElement | null>; selected: Pick | null; hover: Pick | null; tools?: ElementTools | null; /** Where the right-click menu opens (the pointer, in the preview window), and how it closes. */ menuAt?: { x: number; y: number } | null; onMenuClose?: () => void; /** Where and on what the pointer was pressed on the page: a press that moves drags the selected element. */ press?: React.RefObject<PressPoint | null>; labelFor?: (pick: Pick) => string; card?: CardTools | null; /** How much the preview is scaled (1 = 100%). The tags and the + bar are drawn at 1 / scale so they stay readable when the page is shrunk to fit. */ scale?: number }) {
  // One screen pixel in the preview's own pixels.
  const u = 1 / Math.max(0.1, scale);
  const layer = useRef<HTMLDivElement>(null);
  const [boxes, setBoxes] = useState<{ selected: Box | null; hover: Box | null; card: Box | null }>({ selected: null, hover: null, card: null });
  const [layerWidth, setLayerWidth] = useState(0);
  const cardKey = card ? `${card.sectionId}/${card.index}` : "";

  const selectedKey = selected ? `${selected.sectionId}/${selected.blockId ?? ""}/${selected.part ?? ""}` : "";
  const hoverKey = hover ? `${hover.sectionId}/${hover.blockId ?? ""}/${hover.part ?? ""}` : "";

  useEffect(() => {
    const frameEl = frame.current;
    const layerEl = layer.current;
    if (!frameEl || !layerEl) return;
    const win = frameEl.ownerDocument.defaultView;
    const [sectionId, blockId, part] = selectedKey.split("/");
    const [hoverSection, hoverBlock, hoverPart] = hoverKey.split("/");
    const sel: Pick | null = selectedKey ? { sectionId, blockId: blockId || undefined, part: part || undefined } : null;
    const hov: Pick | null = hoverKey && hoverKey !== selectedKey ? { sectionId: hoverSection, blockId: hoverBlock || undefined, part: hoverPart || undefined } : null;
    const [cardSection, cardIndex] = cardKey.split("/");

    const measure = () => {
      const origin = layerEl.getBoundingClientRect();
      const boxOf = (pick: Pick | null): Box | null => {
        const el = elementFor(frameEl, pick);
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return { top: Math.round(r.top - origin.top), left: Math.round(r.left - origin.left), width: Math.round(r.width), height: Math.round(r.height) };
      };
      let cardBox: Box | null = null;
      if (cardKey) {
        const el = frameEl.querySelectorAll<HTMLElement>(`[data-sf-section="${CSS.escape(cardSection)}"] [data-sf-card]`)[Number(cardIndex)];
        if (el) {
          const r = el.getBoundingClientRect();
          cardBox = { top: Math.round(r.top - origin.top), left: Math.round(r.left - origin.left), width: Math.round(r.width), height: Math.round(r.height) };
        }
      }
      setLayerWidth(Math.round(origin.width));
      const next = { selected: boxOf(sel), hover: boxOf(hov), card: cardBox };
      setBoxes((prev) => (same(prev.selected, next.selected) && same(prev.hover, next.hover) && same(prev.card, next.card) ? prev : next));
    };
    let raf = requestAnimationFrame(measure);
    const schedule = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(measure);
    };
    // Anything that can move or resize an element: the page itself, pictures arriving, scrolling (a sticky header), the window.
    const resize = new ResizeObserver(schedule);
    resize.observe(frameEl);
    const mutations = new MutationObserver(schedule);
    mutations.observe(frameEl, { subtree: true, childList: true, attributes: true, characterData: true });
    frameEl.addEventListener("load", schedule, true);
    win?.addEventListener("scroll", schedule, { passive: true });
    win?.addEventListener("resize", schedule);
    return () => {
      cancelAnimationFrame(raf);
      resize.disconnect();
      mutations.disconnect();
      frameEl.removeEventListener("load", schedule, true);
      win?.removeEventListener("scroll", schedule);
      win?.removeEventListener("resize", schedule);
    };
  }, [frame, selectedKey, hoverKey, cardKey]);

  const outline = (box: Box | null, pick: Pick | null, kind: "selected" | "hover") => {
    if (!box || !pick || box.width === 0 || box.height === 0) return null;
    const isSelected = kind === "selected";
    const label = labelFor?.(pick);
    const above = box.top >= 26 * u;
    return (
      <div
        key={kind}
        style={{
          position: "absolute",
          top: box.top,
          left: box.left,
          width: box.width,
          height: box.height,
          boxSizing: "border-box",
          border: `${(isSelected ? 2 : 1) * u}px solid ${isSelected ? BLUE : "rgba(37,99,235,.65)"}`,
          boxShadow: isSelected ? `0 0 0 ${u}px rgba(255,255,255,.7), inset 0 0 0 ${u}px rgba(255,255,255,.35)` : undefined,
          background: isSelected ? "transparent" : "rgba(37,99,235,.06)",
          transition: "top 90ms ease-out, left 90ms ease-out, width 90ms ease-out, height 90ms ease-out",
        }}
      >
        {label && (isSelected || above) ? (
          <span
            style={{
              position: "absolute",
              left: -2 * u,
              ...(above ? { bottom: "100%" } : { top: 0 }),
              transform: `scale(${u})`,
              transformOrigin: above ? "left bottom" : "left top",
              maxWidth: Math.max(96, box.width * scale + 40),
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              padding: "0 9px",
              font: "600 13px/24px system-ui, -apple-system, 'Segoe UI', sans-serif",
              color: "#fff",
              background: isSelected ? BLUE : "rgba(37,99,235,.8)",
              borderRadius: above ? "4px 4px 4px 0" : "0 0 4px 0",
            }}
          >
            {label}
          </span>
        ) : null}
      </div>
    );
  };

  return (
    <div ref={layer} aria-hidden style={{ position: "absolute", inset: 0, pointerEvents: "none", zIndex: 2147483000 }}>
      {outline(boxes.hover, hover, "hover")}
      {outline(boxes.selected, selected, "selected")}
      {tools && selected && menuAt && onMenuClose ? <ContextMenu at={menuAt} tools={tools} frame={frame} layer={layer} onClose={onMenuClose} u={u} /> : null}
      {tools && selected && !card && boxes.selected && boxes.selected.width > 0 ? <ElementBar box={boxes.selected} selected={selected} tools={tools} frame={frame} layer={layer} press={press} u={u} /> : null}
      {card && boxes.card && boxes.card.width > 0 ? <CardToolbar key={cardKey} box={boxes.card} layerWidth={layerWidth} tools={card} frame={frame} u={u} /> : null}
    </div>
  );
}

/** A pointer press on the page, kept until it is released: where it started, and the element under it. */
export type PressPoint = { x: number; y: number; target: Element };

type DropAt = { overId: string; placement: Placement; rect: DOMRect };

type Edges = { left: number; top: number; right: number; bottom: number };

/** Where the bar and its menu may be drawn: the overlay's own box, cut to the preview window (both in the page's own pixels). */
function fitEdges(layer: HTMLElement | null, el: HTMLElement): Edges {
  const win = el.ownerDocument.defaultView;
  const r = (layer ?? el.ownerDocument.documentElement).getBoundingClientRect();
  return { left: Math.max(0, r.left), top: Math.max(0, r.top), right: Math.min(win?.innerWidth ?? r.right, r.right), bottom: Math.min(win?.innerHeight ?? r.bottom, r.bottom) };
}

/**
 * Over the selected section or element: a small bar to move it (drag the handle onto another place of the page, or step it up or
 * down), duplicate, copy, hide and remove it, without going to the list. While dragging, a blue line (or a dashed box, for "inside")
 * shows where it would land. Only the bar takes clicks; the rest of the overlay lets them through.
 */
function ElementBar({ box, selected, tools, frame, layer, press, u }: { box: Box; selected: Pick; tools: ElementTools; frame: React.RefObject<HTMLElement | null>; layer: React.RefObject<HTMLDivElement | null>; press?: React.RefObject<PressPoint | null>; u: number }) {
  const [at, setAt] = useState<{ box: Box; line: "top" | "bottom" | "into" | "bar" } | null>(null);
  // The small tag that follows the pointer while something is dragged, and the menu of elements that can be added.
  const [ghost, setGhost] = useState<{ x: number; y: number; label: string } | null>(null);
  const [adding, setAdding] = useState(false);
  // Where the "+" menu sits so that all of it is on screen: nudged sideways, opened upwards, or scrolled when the window is short.
  const menuRef = useRef<HTMLDivElement>(null);
  // The toolbar is kept inside what can be seen: pushed in from the edge it would run over, and wrapped onto a second row when the
  // visible area is narrower than all its buttons. `h` is its height on the page, so a taller (wrapped) bar still sits clear above the element.
  const barRef = useRef<HTMLDivElement>(null);
  const [barFit, setBarFit] = useState({ dx: 0, maxW: 0, h: 0 });
  const [menuFit, setMenuFit] = useState({ dx: 0, up: false, maxH: 0, maxW: 0 });
  const activeId = selected.blockId ?? selected.sectionId;
  const isSection = !selected.blockId;

  /** Picks up the selected element, or (with `newType`) a new element of that type that is not on the page yet. */
  const begin = (newType?: string) => {
    if (tools.disabled || (!newType && tools.locked)) return;
    const frameEl = frame.current;
    const layerEl = layer.current;
    if (!frameEl || !layerEl) return;
    const doc = frameEl.ownerDocument;
    const win = doc.defaultView;
    const asSection = isSection && !newType;
    const mine = newType ? null : frameEl.querySelector<HTMLElement>(asSection ? `[data-sf-section="${CSS.escape(activeId)}"]` : `[data-sf-block="${CSS.escape(activeId)}"]`);
    const label = newType ? (tools.addTypes.find((t) => t.type === newType)?.name ?? "Element") : tools.label;
    let last: DropAt | null = null;
    let pointer: { x: number; y: number } | null = null;
    let raf = 0;
    // The element you hold fades where it stands, so you see what is moving and where it was.
    const faded = mine ? { opacity: mine.style.opacity, transition: mine.style.transition } : null;
    if (mine) {
      mine.style.transition = "opacity 120ms ease-out";
      mine.style.opacity = "0.35";
    }
    doc.documentElement.style.cursor = "grabbing";

    const locate = (x: number, y: number): DropAt | null => {
      // The page lives in the preview's own window, so its elements are not `instanceof` this window's HTMLElement.
      for (const el of doc.elementsFromPoint(x, y) as HTMLElement[]) {
        if (typeof el.closest !== "function" || !frameEl.contains(el)) continue;
        // Never onto itself or something inside it.
        if (mine && mine.contains(el)) return null;
        const section = el.closest<HTMLElement>("[data-sf-section]");
        const sectionId = section?.getAttribute("data-sf-section");
        if (!section || !sectionId || !tools.sectionIds.includes(sectionId)) continue;
        const blockEl = asSection ? null : el.closest<HTMLElement>("[data-sf-block]");
        const target = blockEl && section.contains(blockEl) ? blockEl : section;
        const overId = (target === section ? sectionId : target.getAttribute("data-sf-block")) ?? sectionId;
        const rect = target.getBoundingClientRect();
        const placement: Placement = !asSection && target === section ? "into" : y < rect.top + rect.height / 2 ? "before" : "after";
        return { overId, placement, rect };
      }
      return null;
    };

    const refresh = () => {
      if (!pointer) return;
      last = locate(pointer.x, pointer.y);
      const origin = layerEl.getBoundingClientRect();
      setGhost({ x: Math.round(pointer.x - origin.left), y: Math.round(pointer.y - origin.top), label });
      if (!last) return setAt(null);
      const r = last.rect;
      setAt({ box: { top: Math.round(r.top - origin.top), left: Math.round(r.left - origin.left), width: Math.round(r.width), height: Math.round(r.height) }, line: last.placement === "into" ? "into" : last.placement === "before" ? "top" : "bottom" });
    };
    const move = (e: PointerEvent) => {
      pointer = { x: e.clientX, y: e.clientY };
      refresh();
    };
    // Near the top or bottom of the window the page scrolls by itself (faster the closer to the edge), so a far place is reachable in one drag.
    const EDGE = 72;
    const tick = () => {
      if (pointer && win) {
        const h = win.innerHeight;
        const speed = pointer.y < EDGE ? -(1 - Math.max(0, pointer.y) / EDGE) : pointer.y > h - EDGE ? 1 - Math.max(0, h - pointer.y) / EDGE : 0;
        if (speed !== 0) {
          win.scrollBy(0, Math.round(speed * 22));
          refresh();
        }
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    const finish = (apply: boolean) => {
      cancelAnimationFrame(raf);
      doc.removeEventListener("pointermove", move, true);
      doc.removeEventListener("pointerup", up, true);
      doc.removeEventListener("pointercancel", cancel, true);
      doc.removeEventListener("keydown", key, true);
      win?.removeEventListener("blur", cancel);
      doc.documentElement.style.cursor = "";
      if (mine && faded) {
        mine.style.opacity = faded.opacity;
        mine.style.transition = faded.transition;
      }
      setAt(null);
      setGhost(null);
      if (apply && last) {
        if (newType) tools.onInsert(newType, last.overId, last.placement);
        else tools.onDrop(activeId, last.overId, last.placement);
      }
    };
    const up = () => finish(true);
    const cancel = () => finish(false);
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish(false);
    };
    doc.addEventListener("pointermove", move, true);
    doc.addEventListener("pointerup", up, true);
    doc.addEventListener("pointercancel", cancel, true);
    doc.addEventListener("keydown", key, true);
    win?.addEventListener("blur", cancel);
  };
  // Dragging a part of a header (the logo, search, account, cart or wishlist) to another place in its row. The new places are worked out
  // from where the parts are on screen now and handed over as CSS `order`s (see lib/editor/parts.ts), so no theme has to change.
  const beginPart = () => {
    if (tools.disabled || !selected.part) return;
    const frameEl = frame.current;
    const layerEl = layer.current;
    if (!frameEl || !layerEl) return;
    const doc = frameEl.ownerDocument;
    const key = selected.part;
    const sectionEl = frameEl.querySelector<HTMLElement>(`[data-sf-section="${CSS.escape(selected.sectionId)}"]`);
    const rowOf = (el: HTMLElement): HTMLElement | null => {
      let p = el.parentElement;
      while (p && p.ownerDocument.defaultView?.getComputedStyle(p).display === "contents") p = p.parentElement;
      return p;
    };
    const mine = partElement(frameEl, selected.sectionId, key);
    const myRow = mine ? rowOf(mine) : null;
    const group = () => HEADER_PARTS.map((p) => ({ key: p.key as string, el: partElement(frameEl, selected.sectionId, p.key) })).filter((p): p is { key: string; el: HTMLElement } => p.el !== null && p.key !== "logo" && rowOf(p.el) === myRow);
    let drop: { orders: Record<string, number>; mark: { top: number; left: number; height: number } } | null = null;

    const move = (e: PointerEvent) => {
      drop = null;
      const origin = layerEl.getBoundingClientRect();
      if (key === "logo") {
        // The logo goes to the start or the end of the header's row, by the side of the header the pointer is on.
        const r = sectionEl?.getBoundingClientRect();
        if (!r) return setAt(null);
        const left = e.clientX < r.left + r.width / 2;
        drop = { orders: { logo: left ? -PART_ORDER_LIMIT : PART_ORDER_LIMIT }, mark: { top: r.top - origin.top, left: (left ? r.left : r.right - 3 * u) - origin.left, height: r.height } };
      } else {
        for (const el of doc.elementsFromPoint(e.clientX, e.clientY) as HTMLElement[]) {
          if (typeof el.closest !== "function" || !frameEl.contains(el)) continue;
          const targetKey = el.closest<HTMLElement>("[data-sf-part]")?.dataset.sfPart;
          if (!targetKey || targetKey === key || !isHeaderPart(targetKey)) continue;
          const members = group();
          const target = members.find((m) => m.key === targetKey);
          if (!target || !members.some((m) => m.key === key)) continue;
          const rect = target.el.getBoundingClientRect();
          const after = e.clientX > rect.left + rect.width / 2;
          const ordered = members.slice().sort((a, b) => a.el.getBoundingClientRect().left - b.el.getBoundingClientRect().left).map((m) => m.key).filter((k) => k !== key);
          ordered.splice(ordered.indexOf(targetKey) + (after ? 1 : 0), 0, key);
          drop = { orders: Object.fromEntries(ordered.map((k, i) => [k, i - ordered.length])), mark: { top: rect.top - origin.top, left: (after ? rect.right : rect.left - 3 * u) - origin.left, height: rect.height } };
          break;
        }
      }
      if (!drop) return setAt(null);
      setAt({ box: { top: drop.mark.top, left: drop.mark.left, width: 3 * u, height: drop.mark.height }, line: "bar" });
    };
    const finish = (apply: boolean) => {
      doc.removeEventListener("pointermove", move, true);
      doc.removeEventListener("pointerup", up, true);
      doc.removeEventListener("keydown", keyDown, true);
      setAt(null);
      if (apply && drop) tools.onPartOrder(drop.orders);
    };
    const up = () => finish(true);
    const keyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") finish(false);
    };
    doc.addEventListener("pointermove", move, true);
    doc.addEventListener("pointerup", up, true);
    doc.addEventListener("keydown", keyDown, true);
  };
  const startDrag = (event: React.PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (selected.part) beginPart();
    else begin();
  };
  useLayoutEffect(() => {
    const menu = menuRef.current;
    if (!adding) {
      setMenuFit((f) => (f.dx === 0 && !f.up && f.maxH === 0 && f.maxW === 0 ? f : { dx: 0, up: false, maxH: 0, maxW: 0 }));
      return;
    }
    if (!menu) return;
    // The bar is drawn at 1 / scale, so a length in the bar's own pixels is `u` page pixels.
    const m = 10 * u;
    const view = fitEdges(layer.current, menu);
    const rect = menu.getBoundingClientRect();
    const trigger = menu.parentElement?.getBoundingClientRect();
    // Narrower than the menu: the menu gets as wide as there is room for. It stays tied to the button's right edge.
    const width = Math.min(rect.width, view.right - view.left - 2 * m);
    const right = rect.right;
    const dxPage = right > view.right - m ? view.right - m - right : right - width < view.left + m ? view.left + m - (right - width) : 0;
    const roomBelow = view.bottom - m - rect.top;
    const roomAbove = trigger ? trigger.top - 6 * u - m - view.top : 0;
    const up = rect.height > roomBelow && roomAbove > roomBelow;
    setMenuFit({ dx: dxPage / u, up, maxH: Math.max(96, (up ? roomAbove : roomBelow) / u), maxW: Math.max(120, width / u) });
  }, [adding, u, layer]);

  useLayoutEffect(() => {
    const bar = barRef.current;
    if (!bar) return;
    const m = 8 * u;
    const view = fitEdges(layer.current, bar);
    const maxW = Math.max(150, (view.right - view.left - 2 * m) / u);
    const rect = bar.getBoundingClientRect();
    // Where its right edge would be without the push (`dx` is already applied to what was measured).
    const natural = rect.right - barFit.dx;
    const right = Math.min(Math.max(natural, view.left + m + rect.width), view.right - m);
    const next = { dx: Math.round(right - natural), maxW: Math.round(maxW), h: Math.round(rect.height) };
    if (next.dx !== barFit.dx || next.maxW !== barFit.maxW || next.h !== barFit.h) setBarFit(next);
  }, [u, layer, barFit, box.left, box.top, box.width, box.height, tools.images.length, tools.addTypes.length, tools.canHide, tools.sectionIds.length, selected.part]);

  // A press on an entry of the "+" menu: a click adds it next to the selection, a drag carries it to any place on the page.
  const pressAdd = (type: string) => (event: React.PointerEvent) => {
    event.preventDefault();
    event.stopPropagation();
    const x = event.clientX;
    const y = event.clientY;
    const doc = event.currentTarget.ownerDocument;
    const stop = () => {
      doc.removeEventListener("pointermove", onMove, true);
      doc.removeEventListener("pointerup", onUp, true);
    };
    const onMove = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - x, e.clientY - y) < 6) return;
      stop();
      setAdding(false);
      begin(type);
    };
    const onUp = () => {
      stop();
      setAdding(false);
      tools.onInsert(type, activeId, isSection ? "into" : "after");
    };
    doc.addEventListener("pointermove", onMove, true);
    doc.addEventListener("pointerup", onUp, true);
  };

  // Dragging the element itself: a press on it that moves a few pixels starts the same drag as the handle, so a nav item (or any
  // section or element) is picked up where it is, without going to the handle first.
  const beginRef = useRef(begin);
  beginRef.current = selected.part ? beginPart : begin;
  const idRef = useRef({ activeId, isSection, part: selected.part, sectionId: selected.sectionId });
  idRef.current = { activeId, isSection, part: selected.part, sectionId: selected.sectionId };
  useEffect(() => {
    const frameEl = frame.current;
    if (!frameEl || !press || tools.disabled || tools.locked) return;
    const doc = frameEl.ownerDocument;
    const onMove = (e: PointerEvent) => {
      const p = press.current;
      if (!p || (e.buttons & 1) === 0 || Math.hypot(e.clientX - p.x, e.clientY - p.y) < 6) return;
      const { activeId: id, isSection: section, part, sectionId } = idRef.current;
      const mine = part ? partElement(frameEl, sectionId, part) : frameEl.querySelector(section ? `[data-sf-section="${CSS.escape(id)}"]` : `[data-sf-block="${CSS.escape(id)}"]`);
      if (!mine || !mine.contains(p.target)) return;
      press.current = null;
      beginRef.current();
    };
    doc.addEventListener("pointermove", onMove, true);
    return () => doc.removeEventListener("pointermove", onMove, true);
  }, [frame, press, tools.disabled, tools.locked]);

  const above = box.top >= (barFit.h || 30 * u) + 4 * u;
  // At the top of the page there is no room above, and inside a short element (the header) the bar would cover its items: put it just under.
  const below = !above && box.height < 240 * u;
  const button = (label: string, onClick: () => void, icon: React.ReactNode, opts: { off?: boolean; danger?: boolean; keepOn?: boolean } = {}) => (
    <button key={label} type="button" aria-label={label} title={label} disabled={tools.disabled || opts.off} onClick={(e) => { e.stopPropagation(); onClick(); }} style={{ display: "grid", placeItems: "center", width: 26, height: 26, border: 0, borderRadius: 6, background: "transparent", color: opts.danger ? "#fecaca" : "#fff", opacity: tools.disabled || opts.off ? 0.35 : 1, cursor: tools.disabled || opts.off ? "not-allowed" : "pointer" }}>
      {icon}
    </button>
  );
  const ic = { size: 15, "aria-hidden": true } as const;
  return (
    <>
      <div ref={barRef} style={{ position: "absolute", top: above ? box.top - ((barFit.h || 30 * u) + 4 * u) : below ? box.top + box.height + 6 * u : box.top + 6 * u, left: box.left + box.width + barFit.dx, transform: `translateX(-100%) scale(${u})`, transformOrigin: "100% 0", pointerEvents: "auto", display: "flex", flexWrap: "wrap", justifyContent: "flex-end", maxWidth: barFit.maxW || undefined, boxSizing: "border-box", alignItems: "center", gap: 1, padding: 2, background: BLUE, borderRadius: 8, boxShadow: "0 4px 14px rgba(0,0,0,.25)" }} onPointerDown={(e) => e.stopPropagation()} onClick={(e) => e.stopPropagation()}>
        {tools.sectionIds.length > 0 || selected.part ? <button type="button" aria-label={`Drag ${tools.label} to another place`} title={tools.locked ? "Locked" : "Drag to move"} disabled={tools.disabled || tools.locked} onPointerDown={startDrag} style={{ display: "grid", placeItems: "center", width: 26, height: 26, border: 0, borderRadius: 6, background: "rgba(255,255,255,.18)", color: "#fff", cursor: tools.disabled ? "not-allowed" : "grab", touchAction: "none" }}>
          <GripVertical {...ic} />
        </button> : null}
        {tools.addTypes.length > 0 && !selected.part ? (
          <span style={{ position: "relative", display: "inline-flex" }}>
            <button type="button" aria-label="Add an element" aria-expanded={adding} title="Add a heading, text or other element" disabled={tools.disabled} onClick={(e) => { e.stopPropagation(); setAdding((v) => !v); }} style={{ display: "grid", placeItems: "center", width: 26, height: 26, border: 0, borderRadius: 6, background: adding ? "rgba(255,255,255,.28)" : "transparent", color: "#fff", cursor: tools.disabled ? "not-allowed" : "pointer" }}>
              <Plus {...ic} />
            </button>
            {adding ? (
              <div ref={menuRef} role="menu" aria-label="Add an element" style={{ position: "absolute", ...(menuFit.up ? { bottom: "calc(100% + 6px)" } : { top: "calc(100% + 6px)" }), right: 0, transform: `translateX(${menuFit.dx}px)`, maxHeight: menuFit.maxH || undefined, overflowY: "auto", overscrollBehavior: "contain", zIndex: 1, width: 220, maxWidth: menuFit.maxW || undefined, boxSizing: "border-box", padding: 4, background: "#fff", color: "#0f172a", borderRadius: 10, boxShadow: "0 12px 32px rgba(0,0,0,.28)", font: "500 13px/1 system-ui, -apple-system, 'Segoe UI', sans-serif" }}>
                <div style={{ padding: "4px 8px 6px", font: "600 11px/1 system-ui, sans-serif", color: "#64748b" }}>Click to add here, or drag onto the page</div>
                {tools.addTypes.map((t) => (
                  <button key={t.type} type="button" role="menuitem" onPointerDown={pressAdd(t.type)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setAdding(false); tools.onInsert(t.type, activeId, isSection ? "into" : "after"); } }} style={{ display: "flex", alignItems: "center", gap: 8, width: "100%", padding: "8px 8px", border: 0, borderRadius: 6, background: "transparent", color: "inherit", textAlign: "left", cursor: "grab", touchAction: "none", font: "inherit" }} onMouseEnter={(e) => (e.currentTarget.style.background = "#eff6ff")} onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}>
                    <GripVertical size={13} aria-hidden style={{ color: "#94a3b8" }} />
                    {t.name}
                  </button>
                ))}
              </div>
            ) : null}
          </span>
        ) : null}
        {tools.images.length > 0 ? button(tools.images.length > 1 ? "Change pictures" : "Change picture", tools.onOpenImages, <ImagePlus {...ic} />, { off: tools.locked }) : null}
        {tools.images.length === 1 && tools.images[0].has ? button("Remove picture", () => tools.onRemoveImage(tools.images[0].key), <ImageOff {...ic} />, { danger: true, off: tools.locked }) : null}
        {button("Move up", () => tools.onStep(-1), <ArrowUp {...ic} />, { off: !tools.canUp || tools.locked })}
        {button("Move down", () => tools.onStep(1), <ArrowDown {...ic} />, { off: !tools.canDown || tools.locked })}
        {button("Duplicate", tools.onDuplicate, <Copy {...ic} />, { off: tools.global })}
        {button("Copy", tools.onCopy, <ClipboardCopy {...ic} />, { off: tools.global })}
        {tools.canHide ? button(tools.hidden ? "Show" : "Hide", tools.onToggleHidden, tools.hidden ? <EyeOff {...ic} /> : <Eye {...ic} />, { off: tools.locked }) : null}
        {tools.sectionIds.length > 0 ? (<button type="button" aria-pressed={tools.locked} aria-label={tools.locked ? "Unlock" : "Lock"} title={tools.locked && !tools.lockedOwn ? "Locked by the section around it. Unlock that section first." : tools.locked ? "Unlock" : "Lock"} disabled={tools.disabled || (tools.locked && !tools.lockedOwn)} onClick={(e) => { e.stopPropagation(); tools.onToggleLock(); }} style={{ display: "grid", placeItems: "center", width: 26, height: 26, border: 0, borderRadius: 6, background: tools.locked ? "rgba(255,255,255,.28)" : "transparent", color: "#fff", opacity: tools.disabled || (tools.locked && !tools.lockedOwn) ? 0.5 : 1, cursor: tools.disabled || (tools.locked && !tools.lockedOwn) ? "not-allowed" : "pointer" }}>
          {tools.locked ? <Lock {...ic} /> : <Unlock {...ic} />}
        </button>) : null}
        {button("Remove", tools.onRemove, <Trash2 {...ic} />, { danger: true, off: tools.locked || tools.global })}
      </div>
      {ghost ? (
        <div style={{ position: "absolute", top: ghost.y + 14 * u, left: ghost.x + 14 * u, transform: `scale(${u})`, transformOrigin: "0 0", padding: "5px 11px", background: BLUE, color: "#fff", borderRadius: 999, boxShadow: "0 8px 22px rgba(0,0,0,.3)", whiteSpace: "nowrap", font: "600 12px/16px system-ui, -apple-system, 'Segoe UI', sans-serif" }}>{ghost.label}</div>
      ) : null}
      {tools.canResize ? <ResizeHandles box={box} tools={tools} frame={frame} u={u} /> : null}
      {at ? (
        at.line === "bar" ? (
          <div style={{ position: "absolute", top: at.box.top, left: at.box.left, width: 3 * u, height: at.box.height, background: BLUE, borderRadius: 2 * u, boxShadow: `0 0 0 ${u}px rgba(255,255,255,.8)` }} />
        ) : at.line === "into" ? (
          <div style={{ position: "absolute", top: at.box.top, left: at.box.left, width: at.box.width, height: at.box.height, boxSizing: "border-box", border: `${2 * u}px dashed ${BLUE}`, background: "rgba(37,99,235,.08)", transition: DROP_EASE }} />
        ) : (
          <div style={{ position: "absolute", top: (at.line === "top" ? at.box.top : at.box.top + at.box.height) - 1.5 * u, left: at.box.left, width: at.box.width, height: 3 * u, background: BLUE, borderRadius: 2 * u, boxShadow: `0 0 0 ${u}px rgba(255,255,255,.8), 0 0 ${8 * u}px rgba(37,99,235,.55)`, transition: DROP_EASE }} />
        )
      ) : null}
    </>
  );
}

/**
 * Drag handles on the right edge and the bottom edge of the selected element: the right one sets its maximum width, the bottom one its
 * minimum height, on the device being previewed (the same two style controls as in the Style tab, so a drag and a typed number agree).
 */
function ResizeHandles({ box, tools, frame, u }: { box: Box; tools: ElementTools; frame: React.RefObject<HTMLElement | null>; u: number }) {
  // Guides at a quarter, half, three quarters and the full width of the page; a width within a few pixels of one snaps to it.
  const [guides, setGuides] = useState<{ x: number; snapped: boolean }[]>([]);
  const start = (axis: "x" | "y") => (event: React.PointerEvent) => {
    if (tools.disabled) return;
    event.preventDefault();
    event.stopPropagation();
    const doc = frame.current?.ownerDocument;
    if (!doc) return;
    const from = axis === "x" ? event.clientX : event.clientY;
    const size = axis === "x" ? box.width : box.height;
    const frameBox = frame.current?.getBoundingClientRect();
    const layerBox = frame.current?.parentElement?.getBoundingClientRect();
    const snapTo = frameBox && axis === "x" ? [0.25, 0.5, 0.75, 1].map((f) => Math.round(frameBox.width * f)) : [];
    const move = (e: PointerEvent) => {
      let next = Math.round(size + ((axis === "x" ? e.clientX : e.clientY) - from));
      const near = snapTo.find((g) => Math.abs(g - next) <= 8);
      if (near !== undefined) next = near;
      if (frameBox && layerBox && axis === "x") setGuides(snapTo.map((g) => ({ x: Math.round(frameBox.left - layerBox.left) + g, snapped: g === near })));
      tools.onResize(axis === "x" ? { maxWidth: Math.max(120, Math.min(1920, next)) } : { minHeight: Math.max(0, Math.min(1200, next)) });
    };
    const done = () => {
      doc.removeEventListener("pointermove", move, true);
      doc.removeEventListener("pointerup", done, true);
      setGuides([]);
    };
    doc.addEventListener("pointermove", move, true);
    doc.addEventListener("pointerup", done, true);
  };
  const handle = (label: string, axis: "x" | "y", style: React.CSSProperties) => (
    <button key={axis} type="button" aria-label={label} title={label} disabled={tools.disabled} onPointerDown={start(axis)} style={{ position: "absolute", pointerEvents: "auto", width: 12 * u, height: 12 * u, padding: 0, background: "#fff", border: `${2 * u}px solid ${BLUE}`, borderRadius: 3 * u, cursor: axis === "x" ? "ew-resize" : "ns-resize", touchAction: "none", ...style }} />
  );
  return (
    <>
      {guides.map((g) => (
        <div key={g.x} style={{ position: "absolute", top: 0, bottom: 0, left: g.x, width: g.snapped ? 2 * u : u, background: g.snapped ? BLUE : "rgba(37,99,235,.35)", pointerEvents: "none" }} />
      ))}
      {handle("Drag to set the maximum width", "x", { top: box.top + box.height / 2 - 6 * u, left: box.left + box.width - 6 * u })}
      {handle("Drag to set the minimum height", "y", { top: box.top + box.height - 6 * u, left: box.left + box.width / 2 - 6 * u })}
    </>
  );
}

/**
 * The right-click menu of the selected section or element: the same actions as the bar, plus paste, copying a style onto another
 * element and the lock. It opens where the pointer is, closes on a click elsewhere or Escape, and only draws inside the preview.
 */
function ContextMenu({ at, tools, frame, layer, onClose, u }: { at: { x: number; y: number }; tools: ElementTools; frame: React.RefObject<HTMLElement | null>; layer: React.RefObject<HTMLDivElement | null>; onClose: () => void; u: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const doc = frame.current?.ownerDocument;
    if (!doc) return;
    const away = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) onClose();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    doc.addEventListener("pointerdown", away, true);
    doc.addEventListener("keydown", key, true);
    return () => {
      doc.removeEventListener("pointerdown", away, true);
      doc.removeEventListener("keydown", key, true);
    };
  }, [frame, onClose]);
  const origin = layer.current?.getBoundingClientRect();
  if (!origin) return null;
  const ic = { size: 14, "aria-hidden": true } as const;
  const items: { label: string; icon: React.ReactNode; run: () => void; off?: boolean; danger?: boolean; divider?: boolean }[] = [
    ...(tools.images.length > 0 ? [{ label: tools.images.length > 1 ? "Change pictures\u2026" : "Change picture\u2026", icon: <ImagePlus {...ic} />, run: tools.onOpenImages, off: tools.locked }] : []),
    ...(tools.images.length === 1 && tools.images[0].has ? [{ label: "Remove picture", icon: <ImageOff {...ic} />, run: () => tools.onRemoveImage(tools.images[0].key), danger: true, off: tools.locked }] : []),
    { label: "Move up", icon: <ArrowUp {...ic} />, run: () => tools.onStep(-1), off: !tools.canUp || tools.locked },
    { label: "Move down", icon: <ArrowDown {...ic} />, run: () => tools.onStep(1), off: !tools.canDown || tools.locked },
    { label: "Duplicate", icon: <Copy {...ic} />, run: tools.onDuplicate, off: tools.global, divider: true },
    { label: "Copy", icon: <ClipboardCopy {...ic} />, run: tools.onCopy, off: tools.global },
    { label: "Paste", icon: <ClipboardPaste {...ic} />, run: tools.onPaste, off: !tools.canPaste },
    { label: "Copy style", icon: <Paintbrush {...ic} />, run: tools.onCopyStyle, divider: true },
    { label: "Paste style", icon: <Paintbrush {...ic} />, run: tools.onPasteStyle, off: !tools.canPasteStyle },
    ...(tools.canHide ? [{ label: tools.hidden ? "Show" : "Hide", icon: tools.hidden ? <EyeOff {...ic} /> : <Eye {...ic} />, run: tools.onToggleHidden, off: tools.locked, divider: true }] : []),
    { label: tools.locked && !tools.lockedOwn ? "Locked by its section" : tools.locked ? "Unlock" : "Lock", icon: tools.locked ? <Lock {...ic} /> : <Unlock {...ic} />, run: tools.onToggleLock, off: tools.locked && !tools.lockedOwn, divider: !tools.canHide },
    { label: "Remove", icon: <Trash2 {...ic} />, run: tools.onRemove, off: tools.locked || tools.global, danger: true },
  ];
  return (
    <div ref={wrap} role="menu" aria-label={`${tools.label} actions`} style={{ position: "absolute", top: at.y - origin.top, left: at.x - origin.left, transform: `scale(${u})`, transformOrigin: "0 0", pointerEvents: "auto", width: 190, padding: 4, background: "#fff", color: "#111827", borderRadius: 8, boxShadow: "0 10px 30px rgba(0,0,0,.25)", border: "1px solid #e5e7eb", font: "500 13px/1.2 system-ui, -apple-system, 'Segoe UI', sans-serif" }}>
      {items.map((item) => (
        <div key={item.label}>
          {item.divider ? <div style={{ height: 1, background: "#e5e7eb", margin: "4px 2px" }} /> : null}
          <button type="button" role="menuitem" disabled={tools.disabled || item.off} onClick={() => { item.run(); onClose(); }} style={{ display: "flex", width: "100%", alignItems: "center", gap: 8, padding: "7px 8px", border: 0, borderRadius: 6, background: "transparent", color: item.danger ? "#b91c1c" : "inherit", opacity: tools.disabled || item.off ? 0.4 : 1, cursor: tools.disabled || item.off ? "not-allowed" : "pointer", textAlign: "left" }}>
            {item.icon}
            {item.label}
          </button>
        </div>
      ))}
    </div>
  );
}

const MENU_W = 244;

/**
 * Over the selected product card: a blue border and, above it, a small bar with a + button. The + opens a list of the card's
 * elements (name, price, picture ...); picking one adds it to the card, picking a shown one takes it away. Drawn in the overlay,
 * so it never changes the page's own layout; only the bar and the menu take clicks.
 */
function CardToolbar({ box, layerWidth, tools, frame, u }: { box: Box; layerWidth: number; tools: CardTools; frame: React.RefObject<HTMLElement | null>; /** One screen pixel in the preview's own pixels. */ u: number }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const doc = frame.current?.ownerDocument;
    if (!doc) return;
    const away = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    doc.addEventListener("pointerdown", away, true);
    doc.addEventListener("keydown", key);
    return () => {
      doc.removeEventListener("pointerdown", away, true);
      doc.removeEventListener("keydown", key);
    };
  }, [open, frame]);

  // Positions are in the preview's pixels, sizes on screen: the bar and the menu are scaled by u (see SelectionOverlay).
  const barTop = box.top >= 46 * u ? box.top - 40 * u : box.top + 8 * u;
  const centre = box.left + box.width / 2;
  const menuLeft = Math.max(8 * u, Math.min(centre - (MENU_W * u) / 2, (layerWidth || centre * 2) - MENU_W * u - 8 * u));
  const font = "system-ui, -apple-system, 'Segoe UI', sans-serif";

  return (
    <>
      <div style={{ position: "absolute", top: box.top, left: box.left, width: box.width, height: box.height, boxSizing: "border-box", border: `${2 * u}px solid ${BLUE}`, boxShadow: `0 0 0 ${u}px rgba(255,255,255,.7)` }} />
      <div ref={wrap} style={{ pointerEvents: "auto", font: `500 12px/1 ${font}` }}>
        <div style={{ position: "absolute", top: barTop, left: centre, transform: `translateX(-50%) scale(${u})`, transformOrigin: "50% 0", display: "flex", alignItems: "center", gap: 6, padding: "4px 4px 4px 12px", background: BLUE, color: "#fff", borderRadius: 999, boxShadow: "0 4px 14px rgba(37,99,235,.35)", whiteSpace: "nowrap" }}>
          <span style={{ font: `600 13px/24px ${font}` }}>{tools.title}</span>
          <button
            type="button"
            aria-label={`Edit this and choose what the ${tools.title.toLowerCase()} shows`}
            aria-expanded={open}
            title={`Edit this and choose what the ${tools.title.toLowerCase()} shows`}
            onClick={() => setOpen((v) => !v)}
            style={{ display: "grid", placeItems: "center", width: 28, height: 28, border: 0, borderRadius: 999, background: "#fff", color: BLUE, font: `700 20px/1 ${font}`, cursor: "pointer", paddingBottom: 1 }}
          >
            {open ? "\u00d7" : "+"}
          </button>
        </div>
        {open ? (
          <div role="menu" aria-label={`${tools.title} elements`} style={{ position: "absolute", top: barTop + 38 * u, left: menuLeft, width: MENU_W, transform: `scale(${u})`, transformOrigin: "0 0", padding: 6, background: "#fff", color: "#111827", border: "1px solid rgba(17,24,39,.12)", borderRadius: 12, boxShadow: "0 14px 40px rgba(17,24,39,.22)" }}>
            <div style={{ padding: "6px 8px 6px", font: `600 10px/1 ${font}`, letterSpacing: ".08em", textTransform: "uppercase", color: "#6b7280" }}>{tools.menuTitle}</div>
            {tools.items.map((item) => {
              const row = { display: "flex", alignItems: "center", gap: 2, borderRadius: 8 } as const;
              const main = { display: "block", minWidth: 0, flex: 1, padding: "8px", border: 0, borderRadius: 8, background: "transparent", textAlign: "left", cursor: "pointer", font: `400 13px/1.25 ${font}`, color: "inherit" } as const;
              return (
                <div key={item.key} style={row} onMouseEnter={(e) => { e.currentTarget.style.background = "#f3f4f6"; }} onMouseLeave={(e) => { e.currentTarget.style.background = "transparent"; }}>
                  <button
                    type="button"
                    role="menuitem"
                    disabled={!item.edit && tools.disabled}
                    onClick={() => {
                      if (!item.edit) return tools.onToggle(item.key, !item.on);
                      setOpen(false);
                      tools.onEdit(item.edit);
                    }}
                    style={{ ...main, opacity: item.on ? 1 : 0.55, cursor: !item.edit && tools.disabled ? "not-allowed" : "pointer" }}
                  >
                    <span style={{ display: "block", fontWeight: 600 }}>{item.label}</span>
                    <span style={{ display: "block", marginTop: 2, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: "#6b7280", fontSize: 11.5 }}>
                      {item.edit ? (item.value ? item.value : "Click to edit") : item.on ? "Shown on the card" : item.help}
                    </span>
                  </button>
                  {item.edit ? <span aria-hidden style={{ color: BLUE, fontSize: 11, fontWeight: 600, paddingRight: 2 }}>Edit</span> : null}
                  <button
                    type="button"
                    aria-pressed={item.on}
                    aria-label={`${item.on ? "Hide" : "Show"} ${item.label} on the card`}
                    title={item.on ? "Shown on the card. Click to hide." : "Hidden. Click to show on the card."}
                    disabled={tools.disabled}
                    onClick={() => tools.onToggle(item.key, !item.on)}
                    style={{ display: "grid", placeItems: "center", flex: "none", width: 30, height: 30, margin: "0 4px 0 0", border: 0, borderRadius: 8, background: "transparent", color: item.on ? BLUE : "#9ca3af", cursor: tools.disabled ? "not-allowed" : "pointer", opacity: tools.disabled ? 0.55 : 1 }}
                  >
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
                      <path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7-10-7-10-7Z" />
                      <circle cx="12" cy="12" r="3" />
                      {item.on ? null : <path d="M3 3l18 18" />}
                    </svg>
                  </button>
                </div>
              );
            })}
            {tools.onAdd ? (
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  tools.onAdd?.();
                }}
                style={{ display: "flex", width: "100%", alignItems: "center", justifyContent: "center", gap: 6, margin: "6px 0 2px", padding: "9px 8px", border: `1px dashed ${BLUE}`, borderRadius: 8, background: "rgba(37,99,235,.05)", color: BLUE, cursor: "pointer", font: `600 12.5px/1 ${font}` }}
              >
                <span aria-hidden style={{ font: "700 16px/1 system-ui" }}>+</span> {tools.addLabel}
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </>
  );
}
