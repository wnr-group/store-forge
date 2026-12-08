import { AppError } from "@/lib/errors";

/** The store settings the API carries from the current draft into a new theme, by the names the editor shows. */
const KEPT_SETTINGS: Record<string, string> = {
  favicon: "Favicon",
  shareImage: "Social sharing image",
  whatsappEnabled: "WhatsApp button",
  whatsappNumber: "WhatsApp number",
  whatsappMessage: "WhatsApp message",
  allowSearchIndexing: "Show store in search engines",
};

const BRAND_FIELD = /^theme_settings\.settings\.brand\.([A-Za-z]+)/;

/**
 * Words a refused theme switch for the merchant. The API answers `TEMPLATE_DOCUMENT_INVALID` when a kept setting does not fit
 * the new design, and rolls the whole switch back. Any other error is returned unchanged.
 */
export function applyThemeError(error: unknown): unknown {
  if (!(error instanceof AppError) || error.apiCode !== "TEMPLATE_DOCUMENT_INVALID") return error;
  const names = Object.keys(error.fieldErrors ?? {}).flatMap((field) => {
    const key = BRAND_FIELD.exec(field)?.[1];
    return key && Object.hasOwn(KEPT_SETTINGS, key) ? [KEPT_SETTINGS[key]] : [];
  });
  const message = names.length
    ? `The theme was not switched and nothing changed. Check these under Customize, Theme settings, Brand, then try again: ${[...new Set(names)].join(", ")}.`
    : "The theme was not switched and nothing changed, because its design could not be saved. Please try again or choose another theme.";
  return new AppError("VALIDATION", message, error.fieldErrors, error.apiCode);
}
