"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

export function SiteFooter() {
  const t = useTranslations("footer");
  const p = useTranslations("privacy");
  const h = useTranslations("header");
  const pathname = usePathname();

  const isPortal =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/zonal") ||
    pathname.startsWith("/superadmin");

  if (isPortal) return null;

  return (
    <footer className="mt-10 border-t border-primary/15 bg-primary-dark text-background">
      <div className="mx-auto max-w-5xl px-4 py-8 text-sm">
        <div className="flex flex-col gap-4 text-background/85 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-xl space-y-2">
            <p className="text-base font-bold text-background">
              {h("tagline")}
            </p>
            <p className="text-xs text-background/70">{h("brand")}</p>
            <p>{t("operatedBy")}</p>
            <p>{t("notAffiliated")}</p>
            <p className="italic text-background/70">{t("disclaimer")}</p>
          </div>
          <div className="shrink-0 space-y-2 text-sm">
            <p className="font-semibold">{t("sla")}</p>
            <Link
              href="/privacy"
              className="flex min-h-11 items-center underline underline-offset-2 hover:text-background"
            >
              {p("title")}
            </Link>
            <Link
              href="/admin/login"
              className="flex min-h-11 items-center underline underline-offset-2 hover:text-background"
            >
              {t("adminLogin")}
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
