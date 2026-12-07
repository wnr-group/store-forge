"use client";

import { createContext, useContext } from "react";
import { APP_NAME } from "@/config/app";

const PlatformNameContext = createContext<string>(APP_NAME);

/** Carries the platform name from Platform Settings to client components (the storefront footer's "Powered by"). */
export function PlatformNameProvider({ name, children }: { name: string; children: React.ReactNode }) {
  return <PlatformNameContext.Provider value={name}>{children}</PlatformNameContext.Provider>;
}

/** The current platform name; the built-in default when no provider is above (tests, isolated renders). */
export const usePlatformName = () => useContext(PlatformNameContext);
