"use client";

import { useTranslations } from "next-intl";

export function DevBanner() {
  const t = useTranslations("dev");
  if (process.env.NEXT_PUBLIC_TVK_DEV_MODE !== "true") return null;

  return (
    <div className="border-b border-accent/60 bg-accent/20 px-4 py-2 text-center text-sm font-semibold text-primary-dark">
      {t("banner")}
    </div>
  );
}