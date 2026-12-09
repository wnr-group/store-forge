"use client";

import { DndContext, DragOverlay, KeyboardSensor, PointerSensor, closestCenter, pointerWithin, useSensor, useSensors, type CollisionDetection, type DragEndEvent, type DragStartEvent, type Modifier } from "@dnd-kit/core";
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, BookmarkPlus, ChevronDown, ChevronRight, ClipboardCopy, ClipboardPaste, Copy, Eye, EyeOff, GripVertical, Library, Lock, MoreHorizontal, Plus, Trash2, Unlock } from "lucide-react";
import { useId, useMemo, useState, useSyncExternalStore } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import type { ComponentNode, TemplateDocument } from "@/lib/templates/document";
import { cardKindOf } from "@/lib/templates/card-parts";
import { LIMITS } from "@/lib/templates/limits";
import { getRegistry } from "@/lib/templates/registry/index";
import { findNode } from "@/lib/templates/engine/tree";
import { isLocked } from "@/lib/editor/lock";
import { clipboard, type Clip } from "@/lib/themes/editor/clipboard";
import { readLibrary, removeFromLibrary, type SavedItem } from "@/lib/themes/editor/library";
import { parentOf, planDrop } from "@/lib/themes/editor/drop";
import { sectionTypesFor } from "@/lib/themes/editor/catalog";
import type { EditorState } from "@/lib/themes/editor/state";
import type { ThemeKind } from "@/lib/themes/types";
import { cn } from "@/lib/utils";
import { CardElements, type CardContext } from "./card-elements";

const registry = getRegistry();

/** What an element says, in a few words (its label or text), so a list of links reads "Home, Shop, Contact" and not "Link, Link, Link". */
function captionOf(node: ComponentNode | undefined): string {
  const settings = node?.settings ?? {};
  for (const key of ["label", "title", "text", "heading", "content", "quote", "name"]) {
    const value = settings[key];
    if (typeof value === "string") {
      const plain = value.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();
      if (plain) return plain.length > 34 ? `${plain.slice(0, 33)}\u2026` : plain;
    }
  }
  return "";
}

type MenuEntry = { label: string; icon: React.ReactNode; run: () => void; off?: boolean; danger?: boolean; separatorBefore?: boolean };

/** The row's actions in one small menu, so a row shows its name first and not a wall of buttons. */
function RowMenu({ label, entries, className }: { label: string; entries: MenuEntry[]; className?: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" size="icon-xs" aria-label={label} className={className} />}>
        <MoreHorizontal aria-hidden />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="min-w-44">
        {entries.map((entry) => (
          <div key={entry.label}>
            {entry.separatorBefore ? <DropdownMenuSeparator /> : null}
            <DropdownMenuItem disabled={entry.off} onClick={entry.run} className={entry.danger ? "text-destructive focus:text-destructive" : undefined}>
              {entry.icon}
              {entry.label}
            </DropdownMenuItem>
          </div>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export type SectionActions = {
  select: (docId: string, sectionId: string, blockId?: string) => void;
  toggle: (docId: string, sectionId: string) => void;
  duplicate: (docId: string, sectionId: string) => void;
  remove: (docId: string, sectionId: string) => void;
  move: (docId: string, sectionId: string, toIndex: number) => void;
  add: (docId: string, type: string, index?: number) => void;
  addBlock: (docId: string, sectionId: string, type: string) => void;
  removeBlock: (docId: string, sectionId: string, blockId: string) => void;
  duplicateBlock: (docId: string, sectionId: string, blockId: string) => void;
  /** Saves a section or element in this browser's library of templates, under a name. */
  saveTemplate: (docId: string, nodeId: string, name: string) => void;
  /** Inserts a saved template: a section at the end of the page, or an element into `targetId`. */
  insertTemplate: (docId: string, clip: Clip, targetId: string | null) => void;
  /** Locks or unlocks a section or element: a locked one cannot be moved, hidden or removed. */
  toggleLock: (docId: string, nodeId: string) => void;
  copyStyle: (docId: string, nodeId: string) => void;
  pasteStyle: (docId: string, nodeId: string) => void;
  /** Copies a section or a block so it can be pasted (here or on another page). */
  copy: (docId: string, nodeId: string) => void;
  /** Pastes what was copied: a section at the end of the page, or a block into `targetId`. */
  paste: (docId: string, targetId: string | null) => void;
  moveBlock: (docId: string, sectionId: string, blockId: string, toIndex: number) => void;
  /** Sets (or, with undefined, clears) one setting of a section. */
  setSetting: (docId: string, sectionId: string, key: string, value: unknown) => void;
};

type Region = { label: string; docId: string | null; kind: ThemeKind; editable: boolean };

type Props = {
  state: EditorState;
  /** template ids of the shared groups, by kind (null when the store has none). */
  groupIds: { announcement: string | null; header: string | null; footer: string | null };
  pageKind: ThemeKind;
  actions: SectionActions;
  disabled: boolean;
  /** What the theme means for product cards (which elements exist, what the description does by default). */
  cardContext: CardContext;
  /** Names this store's templates in the browser (the store's slug). Without it the template library is not offered. */
  libraryKey?: string;
};

/** The page outline: announcement, header, the page's own (re-orderable) sections, and footer. */
export function SectionsPanel({ state, groupIds, pageKind, actions, disabled, cardContext, libraryKey }: Props) {
  const regions: Region[] = [
    { label: "Announcement bar", docId: groupIds.announcement, kind: "group_announcement", editable: false },
    { label: "Header", docId: groupIds.header, kind: "group_header", editable: false },
    { label: "Page", docId: state.pageId, kind: pageKind, editable: true },
    { label: "Footer", docId: groupIds.footer, kind: "group_footer", editable: false },
  ];
  return (
    <div className="space-y-5 p-3 sm:p-3.5">
      {regions.map((r) => (r.docId && state.docs[r.docId] ? <Region key={r.kind} region={r} state={state} actions={actions} disabled={disabled} cardContext={cardContext} libraryKey={libraryKey} /> : null))}
    </div>
  );
}

/** The dragged row only moves up and down, so it never wobbles sideways over the panel. */
const verticalOnly: Modifier = ({ transform }) => ({ ...transform, x: 0 });

/** What the floating copy of a dragged row says: a section's name, or an element's text (else its type). */
function dragLabel(doc: TemplateDocument, id: string): string {
  const section = doc.sections[id];
  if (section) return registry.sections[section.type]?.name ?? section.type;
  const node = findNode(doc, id)?.node;
  return (node ? captionOf(node) || registry.blocks[node.type]?.name : "") || "Element";
}

function Region({ region, state, actions, disabled, cardContext, libraryKey }: { region: Region; state: EditorState; actions: SectionActions; disabled: boolean; cardContext: CardContext; libraryKey?: string }) {
  const docId = region.docId!;
  const doc = state.docs[docId].document as unknown as TemplateDocument;
  const order = doc.order ?? [];
  const [adding, setAdding] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  // Sections picked together (Shift or Ctrl/Cmd + click on a name) to act on all of them at once.
  const [picked, setPicked] = useState<string[]>([]);
  const pickedHere = picked.filter((id) => order.includes(id));
  const togglePick = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
  // dnd-kit numbers its aria ids from a global counter, which differs between the server and the browser and breaks hydration.
  const dndId = useId();
  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 4 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));

  const [dragging, setDragging] = useState<string | null>(null);
  // A section row can be far taller than an element row (its elements sit inside it), so "nearest centre" picks the wrong row. A
  // section is only compared with sections; an element is dropped on whatever row the pointer is over, nearest centre as a fallback.
  const collide: CollisionDetection = (args) => {
    const sectionDrag = order.includes(String(args.active.id));
    const droppableContainers = sectionDrag ? args.droppableContainers.filter((c) => order.includes(String(c.id))) : args.droppableContainers;
    const next = { ...args, droppableContainers };
    const within = pointerWithin(next);
    return within.length > 0 ? within : closestCenter(next);
  };
  const onDragStart = (event: DragStartEvent) => setDragging(String(event.active.id));

  const onDragEnd = (event: DragEndEvent) => {
    setDragging(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    // Dropped on an element below its own place in the same list, it goes after it; otherwise it takes that place.
    const mine = parentOf(doc, activeId);
    const theirs = parentOf(doc, overId);
    const down = mine && theirs && mine.parentId === theirs.parentId && (findNode(doc, mine.parentId)?.node.block_order ?? []).indexOf(activeId) < (findNode(doc, theirs.parentId)?.node.block_order ?? []).indexOf(overId);
    const plan = planDrop(doc, activeId, overId, down || (order.includes(activeId) && order.indexOf(activeId) < order.indexOf(overId)) ? "after" : "before", registry);
    if (plan.kind === "section") actions.move(docId, activeId, plan.toIndex);
    else if (plan.kind === "block") actions.moveBlock(docId, plan.parentId, activeId, plan.toIndex);
    else if (plan.reason) toast.message(plan.reason);
  };
  const clip = useSyncExternalStore(clipboard.subscribe, clipboard.get, () => null);
  const sel = state.selection;
  const selectedHere = sel !== null && "sectionId" in sel && sel.docId === docId ? sel : null;
  const pasteTarget = clip?.kind === "block" ? (selectedHere ? (selectedHere.blockId ?? selectedHere.sectionId) : null) : null;
  const canPaste = Boolean(clip) && region.editable && (clip?.kind === "section" || pasteTarget !== null);

  const atLimit = order.length >= LIMITS.maxSectionsPerTemplate;

  return (
    <section aria-label={region.label}>
      <h3 className="mb-1.5 px-1.5 text-[10px] font-semibold tracking-[0.08em] text-muted-foreground uppercase">{region.label}</h3>
      {pickedHere.length > 0 && region.editable ? (
        <div role="toolbar" aria-label="Actions for the picked sections" className="mb-1.5 flex flex-wrap items-center gap-1 rounded-lg border bg-card p-1 text-xs">
          <span className="px-1.5 font-medium">{pickedHere.length} picked</span>
          <Button size="xs" variant="ghost" disabled={disabled} onClick={() => pickedHere.forEach((id) => actions.duplicate(docId, id))}><Copy aria-hidden /> Duplicate</Button>
          <Button size="xs" variant="ghost" disabled={disabled} onClick={() => pickedHere.forEach((id) => actions.toggle(docId, id))}><EyeOff aria-hidden /> Hide or show</Button>
          <Button size="xs" variant="ghost" disabled={disabled} onClick={() => pickedHere.forEach((id) => actions.toggleLock(docId, id))}><Lock aria-hidden /> Lock or unlock</Button>
          <Button size="xs" variant="ghost" disabled={disabled} className="hover:text-destructive" onClick={() => { pickedHere.forEach((id) => actions.remove(docId, id)); setPicked([]); }}><Trash2 aria-hidden /> Remove</Button>
          <Button size="xs" variant="ghost" onClick={() => setPicked([])}>Clear</Button>
        </div>
      ) : null}
      <DndContext id={dndId} sensors={sensors} collisionDetection={collide} modifiers={[verticalOnly]} onDragStart={onDragStart} onDragCancel={() => setDragging(null)} onDragEnd={onDragEnd}>
        <SortableContext items={order} strategy={verticalListSortingStrategy} disabled={!region.editable || disabled}>
          <ul className="space-y-0.5">
            {order.map((id) => (
              <SectionRow key={id} id={id} picked={pickedHere.includes(id)} onPick={() => togglePick(id)} node={doc.sections[id]} docId={docId} state={state} actions={actions} sortable={region.editable} canRemove={region.editable} disabled={disabled} cardContext={cardContext} />
            ))}
          </ul>
        </SortableContext>
        {/* The row you hold is a light copy that follows the pointer; the real one stays in the list as a faded gap. */}
        <DragOverlay dropAnimation={{ duration: 180, easing: "cubic-bezier(0.2, 0, 0, 1)" }}>
          {dragging ? <div className="flex cursor-grabbing items-center gap-2 rounded-lg bg-card px-2.5 py-2 text-sm font-medium shadow-xl ring-1 ring-primary/50"><GripVertical className="size-4 text-muted-foreground" aria-hidden />{dragLabel(doc, dragging)}</div> : null}
        </DragOverlay>
      </DndContext>
      {order.length === 0 ? <p className="px-1 py-2 text-xs text-muted-foreground">Nothing here yet.</p> : null}
      {region.editable ? (
        <>
          <Button variant="outline" size="lg" className="mt-2 w-full border-dashed bg-transparent text-muted-foreground shadow-none hover:border-primary/50 hover:bg-primary/5 hover:text-primary" disabled={disabled || atLimit} onClick={() => setAdding(true)}>
            <Plus aria-hidden /> Add section
          </Button>
          {libraryKey ? (
            <Button variant="ghost" size="sm" className="mt-1 w-full justify-start text-muted-foreground" disabled={disabled} onClick={() => setLibraryOpen(true)}>
              <Library aria-hidden /> Saved templates
            </Button>
          ) : null}
          {libraryKey ? <LibraryDialog open={libraryOpen} store={libraryKey} selected={pasteTarget} onClose={() => setLibraryOpen(false)} onInsert={(clip) => { actions.insertTemplate(docId, clip, clip.kind === "section" ? null : pasteTarget); setLibraryOpen(false); }} /> : null}
          {clip ? (
            <Button variant="ghost" size="sm" className="mt-1 w-full justify-start text-muted-foreground" disabled={disabled || !canPaste} onClick={() => actions.paste(docId, pasteTarget)}>
              <ClipboardPaste aria-hidden /> {clip.kind === "section" ? "Paste section" : pasteTarget ? "Paste element into the selection" : "Select a section to paste the element into"}
            </Button>
          ) : null}
          {atLimit ? <p className="mt-1 px-1 text-xs text-muted-foreground">A page can have up to {LIMITS.maxSectionsPerTemplate} sections.</p> : null}
          <AddSectionDialog open={adding} kind={region.kind} onClose={() => setAdding(false)} onPick={(type) => { actions.add(docId, type); setAdding(false); }} />
        </>
      ) : null}
    </section>
  );
}

function SectionRow({ id, picked, onPick, node, docId, state, actions, sortable, canRemove, disabled, cardContext }: { id: string; picked: boolean; onPick: () => void; node: ComponentNode | undefined; docId: string; state: EditorState; actions: SectionActions; sortable: boolean; canRemove: boolean; disabled: boolean; cardContext: CardContext }) {
  const locked = isLocked(node);
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id, disabled: !sortable || disabled || locked });
  const sel = state.selection;
  const selected = sel !== null && "sectionId" in sel && sel.docId === docId && sel.sectionId === id;
  const [open, setOpen] = useState(false);
  const def = node ? registry.sections[node.type] : undefined;
  const name = def?.name ?? node?.type ?? id;
  const blocks = node?.block_order ?? [];
  const cardKind = cardKindOf(node?.type);
  const hasCards = cardKind !== null;
  const expanded = selected || open;
  const hidden = Boolean(node?.disabled);
  const acceptable = useMemo(() => (def?.accepts ?? []).filter((t) => registry.blocks[t]), [def]);
  const [addBlockOpen, setAddBlockOpen] = useState(false);
  const ic = { "aria-hidden": true } as const;
  const sectionEntries: MenuEntry[] = [
    ...(canRemove ? [
      { label: "Duplicate", icon: <Copy {...ic} />, run: () => actions.duplicate(docId, id), off: disabled },
      { label: "Copy", icon: <ClipboardCopy {...ic} />, run: () => actions.copy(docId, id), off: disabled },
      { label: "Save as template\u2026", icon: <BookmarkPlus {...ic} />, run: () => { const label = window.prompt("Name this template", name); if (label !== null) actions.saveTemplate(docId, id, label); }, off: disabled },
    ] : []),
    { label: locked ? "Unlock" : "Lock", icon: locked ? <Lock {...ic} /> : <Unlock {...ic} />, run: () => actions.toggleLock(docId, id), off: disabled, separatorBefore: canRemove },
    ...(canRemove ? [{ label: "Remove", icon: <Trash2 {...ic} />, run: () => actions.remove(docId, id), off: disabled || locked, danger: true }] : []),
  ];

  if (!node) return null;
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn("group/row rounded-lg transition-colors", picked && "ring-2 ring-primary/60", selected ? "bg-primary/10" : "hover:bg-muted/70", isDragging && "opacity-40")}>
      <div className="relative flex items-center gap-0.5 p-1">
        {sortable ? (
          <button type="button" className="flex size-6 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground/60 hover:bg-muted hover:text-foreground active:cursor-grabbing disabled:cursor-not-allowed" aria-label={`Drag ${name} to reorder`} disabled={disabled} {...attributes} {...listeners}>
            <GripVertical className="size-4" aria-hidden />
          </button>
        ) : (
          <span className="w-1.5" />
        )}
        <button type="button" onClick={(e) => (e.shiftKey || e.ctrlKey || e.metaKey ? onPick() : actions.select(docId, id))} aria-pressed={picked} title={name} className={cn("min-w-0 flex-1 truncate whitespace-nowrap rounded px-1.5 py-1.5 text-left text-sm leading-snug outline-none focus-visible:ring-2 focus-visible:ring-ring", selected ? "font-medium text-primary" : "text-foreground/90", hidden && "text-muted-foreground line-through")} aria-current={selected || undefined}>
          {name}
        </button>
        {!sortable ? <span className="shrink-0 rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">Global</span> : blocks.length > 0 ? <span className={cn("shrink-0 px-1 text-[10px] text-muted-foreground", expanded && "hidden")}>{blocks.length}</span> : null}
        {blocks.length > 0 || hasCards ? (
          <button type="button" onClick={() => setOpen(!open)} aria-expanded={expanded} aria-label={expanded ? `Hide ${name} blocks` : `Show ${name} blocks`} className="flex size-6 items-center justify-center rounded text-muted-foreground hover:bg-muted">
            {expanded ? <ChevronDown className="size-4" aria-hidden /> : <ChevronRight className="size-4" aria-hidden />}
          </button>
        ) : null}
        {locked ? <Lock className="size-3 shrink-0 text-muted-foreground" aria-label="Locked" /> : null}
        <div className="flex shrink-0 items-center transition-opacity lg:absolute lg:top-1/2 lg:right-1 lg:-translate-y-1/2 lg:rounded-md lg:bg-card lg:shadow-sm lg:ring-1 lg:ring-border lg:pointer-events-none lg:opacity-0 lg:group-hover/row:pointer-events-auto lg:group-hover/row:opacity-100 lg:group-focus-within/row:pointer-events-auto lg:group-focus-within/row:opacity-100 [@media(hover:none)]:pointer-events-auto [@media(hover:none)]:opacity-100">
          <Button size="icon-xs" variant="ghost" aria-label={hidden ? `Show ${name}` : `Hide ${name}`} aria-pressed={hidden} disabled={disabled || locked} onClick={() => actions.toggle(docId, id)}>
            {hidden ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
          </Button>
          <RowMenu label={`Actions for ${name}`} entries={sectionEntries} />
        </div>
      </div>
      {expanded && (blocks.length > 0 || acceptable.length > 0 || hasCards) ? (
        <div className="mb-1 ml-5 border-l pr-1 pb-1 pl-1.5">
          {cardKind ? <CardElements kind={cardKind} className="mb-1.5" settings={node.settings} context={cardContext} disabled={disabled} onChange={(key, value) => actions.setSetting(docId, id, key, value)} /> : null}
          <SortableContext id={`blocks-${id}`} items={blocks} strategy={verticalListSortingStrategy} disabled={disabled}>
            <ul className="space-y-0.5">
              {blocks.map((blockId, index) => (
                <BlockRow key={blockId} blockId={blockId} index={index} count={blocks.length} node={node} sectionLocked={locked} sectionId={id} docId={docId} selected={sel !== null && "blockId" in sel && sel.blockId === blockId} actions={actions} disabled={disabled} />
              ))}
            </ul>
          </SortableContext>
          {acceptable.length > 0 ? (
            <div className="mt-1">
              <Button size="xs" variant="ghost" className="w-full justify-start" disabled={disabled} onClick={() => setAddBlockOpen(!addBlockOpen)} aria-expanded={addBlockOpen}>
                <Plus aria-hidden /> Add block
              </Button>
              {addBlockOpen ? (
                <ul className="mt-1 grid grid-cols-2 gap-1">
                  {acceptable.map((type) => (
                    <li key={type}>
                      <Button size="xs" variant="outline" className="w-full" onClick={() => { actions.addBlock(docId, id, type); setAddBlockOpen(false); }}>
                        {registry.blocks[type].name}
                      </Button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/** One element of a section: drag it by the handle (within its section or into another that takes it), or use the buttons. */
function BlockRow({ blockId, index, count, node, sectionLocked, sectionId, docId, selected, actions, disabled }: { blockId: string; index: number; count: number; node: ComponentNode; sectionLocked: boolean; sectionId: string; docId: string; selected: boolean; actions: SectionActions; disabled: boolean }) {
  const block = node.blocks[blockId];
  const own = isLocked(block);
  const locked = sectionLocked || own;
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: blockId, disabled: disabled || locked });
  const typeName = registry.blocks[block?.type ?? ""]?.name ?? block?.type ?? "Element";
  const caption = captionOf(block);
  const ic = { "aria-hidden": true } as const;
  const entries: MenuEntry[] = [
    { label: "Move up", icon: <ArrowUp {...ic} />, run: () => actions.moveBlock(docId, sectionId, blockId, index - 1), off: disabled || locked || index === 0 },
    { label: "Move down", icon: <ArrowDown {...ic} />, run: () => actions.moveBlock(docId, sectionId, blockId, index + 1), off: disabled || locked || index === count - 1 },
    { label: "Duplicate", icon: <Copy {...ic} />, run: () => actions.duplicateBlock(docId, sectionId, blockId), off: disabled, separatorBefore: true },
    { label: "Copy", icon: <ClipboardCopy {...ic} />, run: () => actions.copy(docId, blockId), off: disabled },
    { label: "Save as template\u2026", icon: <BookmarkPlus {...ic} />, run: () => { const label = window.prompt("Name this template", caption || typeName); if (label !== null) actions.saveTemplate(docId, blockId, label); }, off: disabled },
    { label: sectionLocked && !own ? "Locked by its section" : own ? "Unlock" : "Lock", icon: locked ? <Lock {...ic} /> : <Unlock {...ic} />, run: () => actions.toggleLock(docId, blockId), off: disabled || (sectionLocked && !own), separatorBefore: true },
    { label: "Remove", icon: <Trash2 {...ic} />, run: () => actions.removeBlock(docId, sectionId, blockId), off: disabled || locked, danger: true },
  ];
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition }} className={cn("group/block flex items-center gap-0.5 rounded-md px-1", selected ? "bg-primary/15 text-primary" : "hover:bg-muted", isDragging && "opacity-40")}>
      <button type="button" className="flex size-5 shrink-0 cursor-grab touch-none items-center justify-center rounded text-muted-foreground/50 hover:text-foreground active:cursor-grabbing disabled:cursor-not-allowed disabled:opacity-40" aria-label={`Drag ${caption || typeName} to reorder or move to another section`} disabled={disabled || locked} {...attributes} {...listeners}>
        <GripVertical className="size-3.5" aria-hidden />
      </button>
      <button type="button" onClick={() => actions.select(docId, sectionId, blockId)} className="flex min-w-0 flex-1 flex-col py-1 text-left leading-tight outline-none focus-visible:ring-2 focus-visible:ring-ring" aria-current={selected || undefined}>
        <span className="truncate text-[13px] font-medium">{caption || typeName}</span>
        {caption ? <span className="truncate text-[10px] font-normal text-muted-foreground">{typeName}</span> : null}
      </button>
      {locked ? <Lock className="size-3 shrink-0 text-muted-foreground" aria-label="Locked" /> : null}
      <RowMenu label={`Actions for ${caption || typeName}`} entries={entries} className="shrink-0 opacity-0 transition-opacity group-hover/block:opacity-100 focus-visible:opacity-100 data-[popup-open]:opacity-100 [@media(hover:none)]:opacity-100" />
    </li>
  );
}

/** The templates this merchant saved in this browser: pick one to insert it, or remove it. */
function LibraryDialog({ open, store, selected, onClose, onInsert }: { open: boolean; store: string; selected: string | null; onClose: () => void; onInsert: (clip: Clip) => void }) {
  const [items, setItems] = useState<SavedItem[]>([]);
  const [shown, setShown] = useState(false);
  // Read when the dialog opens (the browser's storage is not there on the server).
  if (open && !shown) {
    setShown(true);
    setItems(readLibrary(store));
  }
  if (!open && shown) setShown(false);
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Saved templates</DialogTitle>
          <DialogDescription>Sections and elements you saved from this editor. A section is added at the end of the page; an element goes into the section you have selected.</DialogDescription>
        </DialogHeader>
        {items.length === 0 ? <p className="text-sm text-muted-foreground">Nothing saved yet. Use the bookmark button on a section or an element to save it here.</p> : null}
        <ul className="max-h-[50dvh] space-y-1.5 overflow-y-auto">
          {items.map((item) => (
            <li key={item.id} className="flex items-center gap-2 rounded-md border p-2">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium">{item.name}</span>
                <span className="block text-xs text-muted-foreground">{item.kind === "section" ? "Section" : "Element"} · {registry.sections[item.node.type]?.name ?? registry.blocks[item.node.type]?.name ?? item.node.type}</span>
              </span>
              <Button size="sm" variant="outline" disabled={item.kind === "block" && !selected} title={item.kind === "block" && !selected ? "Select a section first" : undefined} onClick={() => onInsert({ kind: item.kind, node: item.node })}>Insert</Button>
              <Button size="icon-xs" variant="ghost" aria-label={`Remove ${item.name}`} className="hover:text-destructive" onClick={() => setItems(removeFromLibrary(store, item.id))}><Trash2 aria-hidden /></Button>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

function AddSectionDialog({ open, kind, onClose, onPick }: { open: boolean; kind: ThemeKind; onClose: () => void; onPick: (type: string) => void }) {
  const groups = useMemo(() => {
    const byCategory = new Map<string, { type: string; name: string; description?: string }[]>();
    for (const type of sectionTypesFor(kind)) {
      const def = registry.sections[type];
      if (!def) continue;
      const category = def.category ?? "Other";
      byCategory.set(category, [...(byCategory.get(category) ?? []), { type, name: def.name, description: def.description }]);
    }
    return [...byCategory.entries()];
  }, [kind]);
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Add a section</DialogTitle>
          <DialogDescription>Sections are the building blocks of your page. You can change everything about them afterwards.</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60dvh] space-y-4 overflow-y-auto pr-1">
          {groups.map(([category, items]) => (
            <div key={category}>
              <h4 className="mb-1.5 text-xs font-semibold text-muted-foreground">{category}</h4>
              <ul className="grid gap-1.5 sm:grid-cols-2">
                {items.map((s) => (
                  <li key={s.type}>
                    <button type="button" onClick={() => onPick(s.type)} className="w-full rounded-md border bg-card p-2.5 text-left transition-colors outline-none hover:border-primary focus-visible:ring-2 focus-visible:ring-ring">
                      <span className="block text-sm font-medium">{s.name}</span>
                      {s.description ? <span className="mt-0.5 line-clamp-2 block text-xs text-muted-foreground">{s.description}</span> : null}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
