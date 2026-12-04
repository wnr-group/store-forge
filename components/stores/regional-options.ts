import { useMemo, useSyncExternalStore } from "react";

const names = (kind: "currency" | "timeZone") => {
  try {
    return (Intl as unknown as { supportedValuesOf: (k: string) => string[] }).supportedValuesOf(kind);
  } catch {
    return [];
  }
};

// Intl.supportedValuesOf() returns different lists in Node and in the browser, so rendering it during SSR makes the <option> lists differ
// and hydration fails. The server (and the hydration pass) render only the fixed base lists; the full browser lists are added right after.
const NO_EXTRA = { currencies: [] as string[], zones: [] as string[] };
let clientExtra: typeof NO_EXTRA | undefined;
const getClientExtra = () => (clientExtra ??= { currencies: names("currency"), zones: names("timeZone") });
const getServerExtra = () => NO_EXTRA;
const subscribeNever = () => () => {};

/** Currency and timezone choices for a store form; `current` values are always included. */
export function useRegionalOptions(current: { currency: string; timezone: string }) {
  const extra = useSyncExternalStore(subscribeNever, getClientExtra, getServerExtra);
  const currencies = useMemo(() => Array.from(new Set([current.currency, "INR", "USD", "EUR", "GBP", "AED", "SGD", "AUD", "CAD", ...extra.currencies])), [current.currency, extra]);
  const zones = useMemo(() => Array.from(new Set([current.timezone, "Asia/Kolkata", "UTC", ...extra.zones])), [current.timezone, extra]);
  return { currencies, zones };
}
