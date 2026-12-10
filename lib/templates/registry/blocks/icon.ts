import type { BlockDefinition } from "../../engine/descriptors";
import { ICON_NAMES } from "../../blocks-media";

const label = (name: string) => name.split("-").map((w) => w[0].toUpperCase() + w.slice(1)).join(" ");

export const iconBlock: BlockDefinition = {
  type: "icon",
  name: "Icon",
  settings: [
    { id: "icon", type: "select", label: "Icon", default: "star", options: ICON_NAMES.map((n) => ({ label: label(n), value: n })) },
    { id: "size", type: "range", label: "Size", default: 32, min: 16, max: 96, step: 2, unit: "px" },
    { id: "alignment", type: "segmented", label: "Alignment", default: "left", options: [{ label: "Left", value: "left" }, { label: "Center", value: "center" }, { label: "Right", value: "right" }] },
    { id: "link", type: "url", label: "Link", default: "", help: "Where a click on the icon goes. Leave it empty for no link." },
    { id: "description", type: "text", label: "Description for screen readers", default: "", help: "Say what the icon means, for people who cannot see it. Leave it empty for a purely decorative icon." },
  ],
};
