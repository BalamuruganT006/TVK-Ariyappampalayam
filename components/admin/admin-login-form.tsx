"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useTranslations } from "next-intl";
import Link from "next/link";
import { toast } from "sonner";
import { adminSignIn } from "@/lib/admin-actions";
import { hasSupabase } from "@/lib/config";
import { createClient } from "@/lib/supabase/client";
import { Alert } from "@/components/alert";
import { Button, Field, TextInput } from "@/components/ui";

interface AdminLoginFormProps {
  locale: string;
  unauthorizedError?: boolean;
  namespace?: string;
  showSuperAdminLink?: boolean;
}

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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
  const [fieldErrors, setFieldErrors] = useState<{
    email?: string;
    password?: string;
  }>({});
  const [busy, setBusy] = useState(false);

  function validate() {
    const next: { email?: string; password?: string } = {};
    if (!EMAIL_PATTERN.test(email.trim())) {
      next.email = t("emailInvalid");
    }
    if (password.length < 6) {
      next.password = t("passwordShort");
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (!validate()) return;

    setBusy(true);
    try {
      const result = await adminSignIn(email.trim(), password);
      if (!result.ok) {
        const message =
          result.error === "unauthorized"
            ? t("unauthorizedError")
            : result.error === "rateLimited"
              ? t("rateLimited")
              : result.error === "serviceUnavailable"
                ? t("serviceUnavailable")
                : t("error");
        setError(message);
        toast.error(message);
        return;
      }
      if (hasSupabase()) {
        await createClient().auth.getSession();
      }
      router.push(`/${locale}${result.data.homePath}`);
      router.refresh();
    } catch {
      const message = t("serviceUnavailable");
      setError(message);
      toast.error(message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-5" noValidate>
      {error && <Alert tone="danger">{error}</Alert>}

      <Field
        label={t("emailLabel")}
        htmlFor="email"
        required
        error={fieldErrors.email}
      >
        <TextInput
          id="email"
          type="email"
          value={email}
          onChange={(e) => {
            setEmail(e.target.value);
            if (fieldErrors.email) {
              setFieldErrors((prev) => ({ ...prev, email: undefined }));
            }
          }}
          autoComplete="email"
          inputMode="email"
          autoFocus
          required
          aria-invalid={!!fieldErrors.email}
          disabled={busy}
          placeholder="admin@example.com"
        />
      </Field>

      <Field
        label={t("passwordLabel")}
        htmlFor="password"
        required
        error={fieldErrors.password}
      >
        <TextInput
          id="password"
          type="password"
          value={password}
          onChange={(e) => {
            setPassword(e.target.value);
            if (fieldErrors.password) {
              setFieldErrors((prev) => ({ ...prev, password: undefined }));
            }
          }}
          autoComplete="current-password"
          required
          aria-invalid={!!fieldErrors.password}
          disabled={busy}
          placeholder="ΓÇóΓÇóΓÇóΓÇóΓÇóΓÇóΓÇóΓÇó"
        />
      </Field>

      <Button
        type="submit"
        loading={busy}
        loadingText={t("loggingIn")}
        className="mt-2"
      >
        {t("submitBtn")}
      </Button>

      {showSuperAdminLink && (
        <p className="text-center text-sm text-ink-2">
          {t("superAdminLink.prefix")}
          <Link
            href="/superadmin/login"
            className="font-semibold text-primary hover:underline"
          >
            {t("superAdminLink.label")}
          </Link>
        </p>
      )}
    </form>
  );
}
