/**
 * The storefront's WhatsApp button: the one place that knows how a number is checked, how the chat link is built and when the
 * button may show. Stored in the theme's `brand` group (`whatsappEnabled`, `whatsappNumber`, `whatsappMessage`). It has no
 * imports, so the settings definitions and the validation schema can use it without a cycle.
 */

export const WHATSAPP_MESSAGE_MAX = 300;

export const WHATSAPP_NUMBER_ERROR = "Enter + and your country code, then the number (8 to 15 digits), for example +91 98765 43210.";

export const WHATSAPP_MISSING_ERROR = "Add a WhatsApp number, or switch the WhatsApp button off.";

/** `+`, then 8 to 15 digits; no country code starts with 0. */
const NUMBER = /^\+[1-9]\d{7,14}$/;
/** Characters people type to group digits. */
const SEPARATORS = /[\s\-.()[\]]/g;

/**
 * The digits `wa.me` expects (country code first, no `+`), or null when the value is not a usable international number.
 * `(0)`, the trunk prefix written as in "+44 (0)20 ...", is refused rather than guessed at: keeping it would dial a wrong number.
 */
export function whatsappDigits(value: unknown): string | null {
  if (typeof value !== "string" || /\(\s*0\s*\)/.test(value)) return null;
  const compact = value.replace(SEPARATORS, "");
  return NUMBER.test(compact) ? compact.slice(1) : null;
}

/** What the editor accepts: nothing yet (the merchant is still setting up), or a usable number. */
export const isAcceptedWhatsappNumber = (value: string): boolean => value.trim() === "" || whatsappDigits(value) !== null;

/** Half of a surrogate pair, as cutting a message in the middle of an emoji leaves behind; encodeURIComponent throws on it. */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;

/** The chat link. Opening it only fills in the message; the shopper decides whether to send it. */
export function whatsappUrl(digits: string, message: string): string {
  const text = message.replace(LONE_SURROGATE, "").trim();
  return text ? `https://wa.me/${digits}?text=${encodeURIComponent(text)}` : `https://wa.me/${digits}`;
}

/** The `brand` settings of a theme document, or an empty object for anything else. */
function brandOf(theme: unknown): Record<string, unknown> {
  const settings = theme && typeof theme === "object" ? (theme as { settings?: unknown }).settings : undefined;
  const brand = settings && typeof settings === "object" ? (settings as { brand?: unknown }).brand : undefined;
  return brand && typeof brand === "object" ? (brand as Record<string, unknown>) : {};
}

/**
 * Why this theme document must not be published, or null. Checked when publishing, NOT by the draft schema: a merchant who
 * has just switched the button on is still typing, and an invalid document would pause autosave for every other change.
 */
export function whatsappPublishProblem(theme: unknown): string | null {
  const { whatsappEnabled, whatsappNumber } = brandOf(theme);
  if (whatsappEnabled !== true) return null;
  if (typeof whatsappNumber !== "string" || whatsappNumber.trim() === "") return WHATSAPP_MISSING_ERROR;
  return whatsappDigits(whatsappNumber) ? null : WHATSAPP_NUMBER_ERROR;
}

/** The link the store's button opens, or null when there must be no button. Takes a theme document and never throws. */
export function whatsappHref(theme: unknown): string | null {
  const { whatsappEnabled, whatsappNumber, whatsappMessage } = brandOf(theme);
  if (whatsappEnabled !== true) return null;
  const digits = whatsappDigits(whatsappNumber);
  if (!digits) return null;
  return whatsappUrl(digits, typeof whatsappMessage === "string" ? whatsappMessage.slice(0, WHATSAPP_MESSAGE_MAX) : "");
}
