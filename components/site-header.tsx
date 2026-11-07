"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

export function SiteHeader({ locale }: { locale: string }) {
  const t = useTranslations("header");
  const tCommon = useTranslations("common");
  const pathname = usePathname();

  const nav = [
    { href: "/", label: t("nav.home") },
    { href: "/file", label: t("nav.file") },
    { href: "/track", label: t("nav.track") },
    { href: "/wards", label: t("nav.wards") },
  ];

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const otherLocale = locale === "ta" ? "en" : "ta";

  return (
    <header className="sticky top-0 z-20 border-b border-primary/15 bg-primary text-background shadow-md">
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-3">
        <Link href="/" className="flex min-w-0 items-baseline gap-2">
          <span className="grid h-9 w-9 min-h-[36px] min-w-[36px] place-items-center rounded-md bg-accent text-base font-bold text-primary-dark">
            TVK
          </span>
          <span className="truncate">
            <span className="block text-base font-bold leading-tight">
              {t("brand")}
            </span>
            <span className="block text-xs tracking-wide text-background/80">
              {t("tagline")}
            </span>
          </span>
        </Link>

        <nav className="hidden items-center gap-1 md:flex" aria-label="Main">
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className={`min-tap flex items-center rounded-lg px-3 text-sm font-medium transition-colors hover:bg-primary-dark/60 ${
                isActive(item.href)
                  ? "bg-primary-dark/60 text-background"
                  : "text-background/90"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <Link
          href="/"
          locale={otherLocale}
          className="min-tap flex items-center rounded-lg border border-background/30 px-3 text-sm font-semibold text-background transition-colors hover:bg-primary-dark/60"
        >
          {tCommon("languageName")}
        </Link>

        <Link
          href="/admin/login"
          className="min-tap flex items-center rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-primary-dark transition-colors hover:bg-accent/80"
        >
          {t("nav.login")}
        </Link>
      </div>

      <nav className="flex justify-around border-t border-primary/15 md:hidden">
        {nav.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            className={`min-tap flex flex-1 items-center justify-center px-1 text-[13px] font-medium ${
              isActive(item.href) ? "bg-primary-dark/60" : ""
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}