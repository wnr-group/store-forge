import { describe, expect, it } from "vitest";
import { historyShortcut, isTextEntry } from "@/lib/themes/editor/shortcuts";

const keys = (key: string, mods: Partial<{ ctrlKey: boolean; metaKey: boolean; altKey: boolean; shiftKey: boolean }> = {}) => ({ key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false, ...mods });

describe("historyShortcut", () => {
  it("Ctrl or Cmd + Z undoes", () => {
    expect(historyShortcut(keys("z", { ctrlKey: true }))).toBe("undo");
    expect(historyShortcut(keys("Z", { metaKey: true }))).toBe("undo");
  });

  it("Ctrl or Cmd + Shift + Z and Ctrl + Y redo", () => {
    expect(historyShortcut(keys("z", { ctrlKey: true, shiftKey: true }))).toBe("redo");
    expect(historyShortcut(keys("Z", { metaKey: true, shiftKey: true }))).toBe("redo");
    expect(historyShortcut(keys("y", { ctrlKey: true }))).toBe("redo");
  });

  it("ignores plain keys, Alt combinations and other letters", () => {
    expect(historyShortcut(keys("z"))).toBeNull();
    expect(historyShortcut(keys("z", { ctrlKey: true, altKey: true }))).toBeNull();
    expect(historyShortcut(keys("x", { ctrlKey: true }))).toBeNull();
    expect(historyShortcut(keys("y", { ctrlKey: true, shiftKey: true }))).toBeNull();
  });
});

describe("isTextEntry", () => {
  it("is true where the browser undoes typed text itself", () => {
    expect(isTextEntry({ tagName: "INPUT", type: "text" })).toBe(true);
    expect(isTextEntry({ tagName: "INPUT", type: "number" })).toBe(true);
    expect(isTextEntry({ tagName: "TEXTAREA" })).toBe(true);
    expect(isTextEntry({ tagName: "DIV", isContentEditable: true })).toBe(true);
  });

  it("is false for controls with no text to undo, so the shortcuts keep working after using them", () => {
    for (const type of ["checkbox", "radio", "range", "color", "button", "file"]) expect(isTextEntry({ tagName: "INPUT", type })).toBe(false);
    expect(isTextEntry({ tagName: "SELECT" })).toBe(false);
    expect(isTextEntry({ tagName: "BUTTON" })).toBe(false);
    expect(isTextEntry({ tagName: "BODY" })).toBe(false);
  });

  it("is false for read-only or disabled fields and for non-elements", () => {
    expect(isTextEntry({ tagName: "INPUT", type: "text", readOnly: true })).toBe(false);
    expect(isTextEntry({ tagName: "TEXTAREA", disabled: true })).toBe(false);
    expect(isTextEntry(null)).toBe(false);
    expect(isTextEntry(undefined)).toBe(false);
    expect(isTextEntry("x")).toBe(false);
  });
});
