"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import { superAdminSignIn } from "@/lib/superadmin-actions";
import { hasSupabase, isDevMode } from "@/lib/config";
import { createClient } from "@/lib/supabase/client";
import { Button, Field, TextInput } from "@/components/ui";

interface SuperAdminLoginFormProps {
  locale: string;
  unauthorizedError?: boolean;
}

export function SuperAdminLoginForm({
  locale,
  unauthorizedError,
}: SuperAdminLoginFormProps) {
  const t = useTranslations("superAdmin.login");
  const router = useRouter();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(
    unauthorizedError ? t("unauthorizedError") : null
  );
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setBusy(true);

    try {
      const result = await superAdminSignIn(email, password);
      if (!result.ok) {
        setError(
          result.error === "unauthorized" ? t("unauthorizedError") : t("error")
        );
        return;
      }
      if (!isDevMode() && hasSupabase()) {
        await createClient().auth.getSession();
      }
      router.push(`/${locale}/superadmin/dashboard`);
      router.refresh();
    } catch {
      setError(t("error"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {error && (
        <div
          role="alert"
          className="rounded-lg border border-danger/30 bg-danger/8 px-4 py-3 text-sm font-medium text-danger"
        >
          {error}
        </div>
      )}

      <Field label={t("emailLabel")} htmlFor="sa-email" required>
        <TextInput
          id="sa-email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
          aria-invalid={!!error}
          disabled={busy}
          placeholder="superadmin@example.com"
        />
      </Field>

      <Field label={t("passwordLabel")} htmlFor="sa-password" required>
        <TextInput
          id="sa-password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          required
          aria-invalid={!!error}
          disabled={busy}
          placeholder="••••••••"
        />
      </Field>

      <Button type="submit" disabled={busy} className="mt-2">
        {busy ? t("loggingIn") : t("submitBtn")}
      </Button>
    </form>
  );
}
