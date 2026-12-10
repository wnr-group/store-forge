/**
 * The data behind the icon and video blocks: a closed list of icons (a merchant picks a name, never markup) and the rules for the
 * address of a video. Plain data and functions, so the editor, the renderer and the tests read the same thing.
 */

export const ICON_NAMES = [
  "star", "heart", "shield-check", "truck", "package", "refresh-cw", "phone", "mail", "map-pin", "clock", "gift", "leaf",
  "award", "credit-card", "lock", "sparkles", "percent", "thumbs-up", "smile", "globe", "zap", "users", "headphones", "badge-check",
] as const;
export type IconName = (typeof ICON_NAMES)[number];
export const isIconName = (v: unknown): v is IconName => typeof v === "string" && (ICON_NAMES as readonly string[]).includes(v);

export type VideoSource = { kind: "youtube" | "vimeo"; src: string } | { kind: "file"; src: string } | null;

const YOUTUBE_ID = /^[A-Za-z0-9_-]{11}$/;
const VIMEO_ID = /^\d{6,12}$/;

/**
 * Where a video address leads: a YouTube or Vimeo page (shown in that service's own player, on its privacy-friendly host) or a
 * direct https link to a video file. Anything else, including any other host or a `javascript:` address, is not a video.
 */
export function videoSourceOf(raw: unknown): VideoSource {
  if (typeof raw !== "string") return null;
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol !== "https:") return null;
  const host = url.hostname.replace(/^www\./, "").toLowerCase();
  if (host === "youtube.com" || host === "m.youtube.com" || host === "youtube-nocookie.com") {
    const id = url.pathname.startsWith("/embed/") ? url.pathname.slice(7) : (url.searchParams.get("v") ?? "");
    return YOUTUBE_ID.test(id) ? { kind: "youtube", src: `https://www.youtube-nocookie.com/embed/${id}` } : null;
  }
  if (host === "youtu.be") {
    const id = url.pathname.slice(1);
    return YOUTUBE_ID.test(id) ? { kind: "youtube", src: `https://www.youtube-nocookie.com/embed/${id}` } : null;
  }
  if (host === "vimeo.com" || host === "player.vimeo.com") {
    const id = url.pathname.split("/").filter(Boolean).pop() ?? "";
    return VIMEO_ID.test(id) ? { kind: "vimeo", src: `https://player.vimeo.com/video/${id}` } : null;
  }
  if (/\.(mp4|webm|mov)$/i.test(url.pathname)) return { kind: "file", src: url.toString() };
  return null;
}
