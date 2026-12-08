"use client";

import { useEffect } from "react";
import { useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";

export default function LocaleErrorPage({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  const t = useTranslations("common");

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center">
      <div className="card space-y-5 p-8">
        <h1 className="text-2xl font-bold text-foreground">{t("error")}</h1>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => retry()}
            className="min-tap inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] bg-primary px-6 font-semibold text-background transition-colors hover:bg-primary-dark"
          >
            {t("retry")}
          </button>
          <Link
            href="/"
            className="min-tap inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] border border-line bg-surface px-6 font-semibold text-foreground transition-colors hover:bg-bg"
          >
            {t("backHome")}
          </Link>
        </div>
      </div>
    </div>
  );
}
