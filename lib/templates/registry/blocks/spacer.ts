import type { BlockDefinition } from "../../engine/descriptors";

export const spacerBlock: BlockDefinition = {
  type: "spacer",
  name: "Spacer",
  settings: [
    { id: "height", type: "range", label: "Height", default: 32, min: 4, max: 200, step: 4, unit: "px" },
    { id: "mobileHeight", type: "range", label: "Height on phones", default: 0, min: 0, max: 200, step: 4, unit: "px", help: "0 keeps the same height as on larger screens." },
  ],
};
