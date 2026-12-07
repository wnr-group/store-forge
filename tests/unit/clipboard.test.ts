import { afterEach, describe, expect, it, vi } from "vitest";
import { absoluteUrl, copyText } from "@/lib/clipboard";

/** A tiny stand-in for the browser pieces the fallback touches. */
function fakeDocument(copyResult: boolean | "throws", inDialog = false) {
  const appended: { host: string; field: Record<string, unknown> }[] = [];
  const field: Record<string, unknown> = {
    style: {},
    attrs: {} as Record<string, string>,
    setAttribute(k: string, v: string) {
      (this.attrs as Record<string, string>)[k] = v;
    },
    focus: vi.fn(),
    select: vi.fn(),
    setSelectionRange: vi.fn(),
    remove: vi.fn(),
  };
  const body = { name: "body", appendChild: (f: Record<string, unknown>) => appended.push({ host: "body", field: f }) };
  const dialog = { name: "dialog", appendChild: (f: Record<string, unknown>) => appended.push({ host: "dialog", field: f }) };
  const button = { closest: () => (inDialog ? dialog : null), focus: vi.fn() };
  const execCommand = vi.fn(() => {
    if (copyResult === "throws") throw new Error("not allowed");
    return copyResult;
  });
  const doc = {
    createElement: () => field,
    body,
    activeElement: button,
    getSelection: () => null,
    execCommand,
  };
  return { doc, field, appended, execCommand, button };
}

afterEach(() => vi.unstubAllGlobals());

describe("copyText", () => {
  it("uses the clipboard API on a secure page", async () => {
    const writeText = vi.fn(async () => undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    vi.stubGlobal("window", { isSecureContext: true });
    const { doc, execCommand } = fakeDocument(true);
    vi.stubGlobal("document", doc);
    expect(await copyText("https://shop.example.com")).toBe(true);
    expect(writeText).toHaveBeenCalledWith("https://shop.example.com");
    expect(execCommand).not.toHaveBeenCalled();
  });

  it("falls back to selecting the text when the page is not secure (the clipboard API is missing)", async () => {
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("window", { isSecureContext: false });
    const { doc, field, execCommand, appended } = fakeDocument(true);
    vi.stubGlobal("document", doc);
    expect(await copyText("http://shop.localtest.me:3000")).toBe(true);
    expect(execCommand).toHaveBeenCalledWith("copy");
    expect(field.value).toBe("http://shop.localtest.me:3000");
    expect(field.select).toHaveBeenCalled();
    expect(field.remove).toHaveBeenCalled();
    expect(appended[0]!.host).toBe("body");
  });

  it("falls back when the browser refuses the clipboard write", async () => {
    vi.stubGlobal("navigator", { clipboard: { writeText: vi.fn(async () => { throw new Error("NotAllowedError"); }) } });
    vi.stubGlobal("window", { isSecureContext: true });
    const { doc, execCommand } = fakeDocument(true);
    vi.stubGlobal("document", doc);
    expect(await copyText("x")).toBe(true);
    expect(execCommand).toHaveBeenCalledTimes(1);
  });

  it("puts the fallback field inside an open dialog, which would not let it take focus anywhere else", async () => {
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("window", { isSecureContext: false });
    const { doc, appended, button } = fakeDocument(true, true);
    vi.stubGlobal("document", doc);
    expect(await copyText("x")).toBe(true);
    expect(appended[0]!.host).toBe("dialog");
    expect(button.focus).toHaveBeenCalled();
  });

  it("reports failure, never throws, when nothing can copy", async () => {
    vi.stubGlobal("navigator", {});
    vi.stubGlobal("window", { isSecureContext: false });
    vi.stubGlobal("document", fakeDocument(false).doc);
    expect(await copyText("x")).toBe(false);
    vi.stubGlobal("document", fakeDocument("throws").doc);
    expect(await copyText("x")).toBe(false);
  });

  it("reports failure when there is no page at all", async () => {
    vi.stubGlobal("navigator", undefined);
    vi.stubGlobal("document", undefined);
    expect(await copyText("x")).toBe(false);
  });
});

describe("absoluteUrl", () => {
  it("puts this site's address in front of a path, and leaves full addresses alone", () => {
    vi.stubGlobal("window", { location: { origin: "http://localhost:3000" } });
    expect(absoluteUrl("/s/my-store")).toBe("http://localhost:3000/s/my-store");
    expect(absoluteUrl("https://my-store.example.com")).toBe("https://my-store.example.com");
    expect(absoluteUrl("//cdn.example.com/x")).toBe("//cdn.example.com/x");
  });
});
