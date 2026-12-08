import type { BlockDefinition } from "../../engine/descriptors";

export const dividerBlock: BlockDefinition = {
  type: "divider",
  name: "Divider",
  settings: [
    { id: "lineStyle", type: "segmented", label: "Line", default: "solid", options: [{ label: "Solid", value: "solid" }, { label: "Dashed", value: "dashed" }, { label: "Dotted", value: "dotted" }] },
    { id: "thickness", type: "range", label: "Thickness", default: 1, min: 1, max: 8, unit: "px" },
    { id: "width", type: "range", label: "Width", default: 100, min: 10, max: 100, step: 5, unit: "%" },
    { id: "color", type: "color", label: "Colour", default: "#cbd5e1" },
  ],
};
