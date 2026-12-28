"use client";

import { useState, useTransition } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { zodResolver } from "@hookform/resolvers/zod";
import { loginAction } from "@/app/(auth)/actions";
import { FormError } from "@/components/shared/form-error";
import { FormField } from "@/components/shared/form-field";
import { PasswordInput } from "@/components/shared/password-input";
import { SubmitButton } from "@/components/shared/submit-button";
import { Input } from "@/components/ui/input";
import { loginSchema, type LoginInput } from "@/lib/validations/auth";

export function LoginForm({ next }: { next?: string }) {
  const [pending, startTransition] = useTransition();
  const [formError, setFormError] = useState<string | null>(null);
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginInput>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });

  const onSubmit = handleSubmit((values) => {
    setFormError(null);
    startTransition(async () => {
      // On success the action redirects, except on a customer's own domain, where it returns the path to load (see loginAction).
      const result = await loginAction(values, next);
      if (result && !result.ok) {
        setFormError(result.error);
        toast.error(result.error);
      } else if (result?.ok && result.data?.redirectTo) {
        const to = result.data.redirectTo;
        // A path on this same address only; a full page load, so the proxy sees the domain the browser used.
        if (to.startsWith("/") && !to.startsWith("//") && !to.includes("\\")) window.location.assign(to);
      }
    });
  });

  return (
    <form method="post" onSubmit={onSubmit} noValidate className="space-y-1">
      <FormError message={formError} />
      <FormField required id="email" label="Email" error={errors.email?.message}>
        <Input
          className="h-9 rounded-lg px-3 text-sm"
          id="email"
          type="email"
          autoComplete="email"
          placeholder="you@company.com"
          aria-invalid={!!errors.email}
          aria-describedby="email-msg"
          {...register("email")}
        />
      </FormField>
      <FormField required id="password" label="Password" error={errors.password?.message}>
        <PasswordInput
          id="password"
          autoComplete="current-password"
          className="h-9 rounded-lg px-3 text-sm"
          aria-invalid={!!errors.password}
          aria-describedby="password-msg"
          {...register("password")}
        />
      </FormField>
      <SubmitButton pending={pending} pendingText="Signing in…" className="mt-2 h-10 w-full rounded-full font-semibold">
        Sign in
      </SubmitButton>
    </form>
  );
}
