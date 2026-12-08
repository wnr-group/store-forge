"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { INPUT } from "../checkout/checkout-ui";

/**
 * A storefront password input with a show/hide control inside it, styled like the other fields of the account pages. The
 * control is a plain button, so it never submits the form; everything else (id, value, autocomplete, error state) is the
 * input's own and is passed through.
 */
export function PasswordField({ className, ...props }: Omit<React.ComponentProps<"input">, "type">) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <div className="relative">
      <input {...props} type={visible ? "text" : "password"} autoCapitalize="none" autoCorrect="off" spellCheck={false} className={cn(INPUT, "pr-14", className)} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? "Hide password" : "Show password"}
        aria-controls={props.id}
        className="absolute inset-y-0 right-0 flex min-h-11 w-12 items-center justify-center rounded-[var(--pg-radius,0px)] text-[color:var(--sf-color-muted)] transition-colors hover:text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-primary"
      >
        <Icon className="size-[18px]" strokeWidth={1.5} aria-hidden />
      </button>
    </div>
  );
}
