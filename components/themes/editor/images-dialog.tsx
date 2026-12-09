"use client";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { SettingDescriptor } from "@/lib/templates/engine/descriptors";
import { SettingField } from "./setting-field";

/** One picture the selected element holds. `key` is unique among the slots; `blockId` is the element inside it that really holds the picture (a hero's slide). */
export type ImageSlot = { key: string; descriptor: SettingDescriptor; value: unknown; blockId?: string };

const signature = (value: unknown): string => (value && typeof value === "object" ? JSON.stringify(value) : "none");

/**
 * The pictures of the element selected in the preview: upload a new one over the old, or remove it, without leaving the page. It is
 * the same upload control as in the settings panel (one for each picture the element holds), so a picture put here is the one saved
 * in that setting.
 */
export function ImagesDialog({ open, onClose, slots, disabled, onChange, note }: { open: boolean; onClose: () => void; slots: ImageSlot[]; disabled: boolean; onChange: (slot: ImageSlot, value: unknown) => void; note?: string }) {
  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{slots.length > 1 ? "Pictures" : "Picture"}</DialogTitle>
          <DialogDescription>{note ?? "Upload a picture, or remove the one in place. The preview changes at once."}</DialogDescription>
        </DialogHeader>
        <div className="max-h-[60dvh] space-y-4 overflow-y-auto pr-1">
          {slots.length === 0 ? <p className="text-sm text-muted-foreground">This element has no picture to change.</p> : null}
          {slots.map((slot) => (
            // Keyed by what is stored, so the control shows the picture as it is now (after a removal from the preview, for one).
            <SettingField key={`${slot.key}:${signature(slot.value)}`} descriptor={slot.descriptor} value={slot.value} disabled={disabled} onChange={(v) => onChange(slot, v)} />
          ))}
        </div>
        <DialogFooter>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
