"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { adminSignIn } from "@/lib/admin-actions";
import { hasSupabase, isDevMode } from "@/lib/config";
import { createClient } from "@/lib/supabase/client";
import { Button, Field, TextInput } from "@/components/ui";

interface AdminLoginFormProps {
  locale: string;
  unauthorizedError?: boolean;
  namespace?: string;
  showSuperAdminLink?: boolean;
}

export function AdminLoginForm({
  locale,
  unauthorizedError,
  namespace = "admin.login",
  showSuperAdminLink = true,
}: AdminLoginFormProps) {
  const t = useTranslations(namespace);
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
      const result = await adminSignIn(email, password);
      if (!result.ok) {
        setError(t("error"));
        return;
      }
      if (!isDevMode() && hasSupabase()) {
        await createClient().auth.getSession();
      }
      router.push(`/${locale}${result.data.homePath}`);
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

      <Field
        label={t("emailLabel")}
        htmlFor="email"
        required
      >
        <TextInput
          id="email"
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          autoComplete="email"
          required
          aria-invalid={!!error}
          disabled={busy}
          placeholder="admin@example.com"
        />
      </Field>

      <Field
        label={t("passwordLabel")}
        htmlFor="password"
        required
      >
        <TextInput
          id="password"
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

      {showSuperAdminLink && (
        <p className="text-center text-sm text-muted-foreground">
          {t("superAdminLink.prefix")}
          <Link
            href="/superadmin/login"
            className="font-medium text-accent hover:underline"
          >
            {t("superAdminLink.label")}
          </Link>
        </p>
      )}
    </form>
  );
}
