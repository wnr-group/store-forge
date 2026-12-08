import type { BlockDefinition } from "../../engine/descriptors";

export const videoBlock: BlockDefinition = {
  type: "video",
  name: "Video",
  settings: [
    { id: "url", type: "url", label: "Video address", default: "", help: "A YouTube or Vimeo link, or a direct https link to an .mp4 or .webm file." },
    { id: "poster", type: "image", label: "Cover picture", default: null, help: "Shown before a video file plays." },
    { id: "ratio", type: "select", label: "Shape", default: "16/9", options: [{ label: "Widescreen (16:9)", value: "16/9" }, { label: "Standard (4:3)", value: "4/3" }, { label: "Square (1:1)", value: "1/1" }, { label: "Portrait (9:16)", value: "9/16" }] },
    { id: "autoplay", type: "toggle", label: "Play on its own (muted, in a loop)", default: false, help: "Only for video files. YouTube and Vimeo players start when the shopper presses play." },
    { id: "controls", type: "toggle", label: "Show player controls", default: true },
  ],
};
