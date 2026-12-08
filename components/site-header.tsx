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
  ];

  const isActive = (href: string) =>
    href === "/" ? pathname === "/" : pathname.startsWith(href);

  const isPortal =
    pathname.startsWith("/admin") ||
    pathname.startsWith("/zonal") ||
    pathname.startsWith("/superadmin");

  if (isPortal) return null;

  const otherLocale = locale === "ta" ? "en" : "ta";
  const targetName = tCommon(`languageNames.${otherLocale}`);

  return (
    <header className="sticky top-0 z-30 border-b border-primary-dark/40 bg-primary text-background shadow-[0_1px_0_rgba(255,255,255,0.07),0_14px_30px_-26px_rgba(0,0,0,0.8)]">
      <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2.5 sm:gap-3 sm:py-3">
        <Link
          href="/"
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-[var(--radius-control)] sm:flex-none"
        >
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[var(--radius-control)] bg-accent text-sm font-extrabold tracking-tight text-primary-dark shadow-[inset_0_1px_0_rgba(255,255,255,0.35),0_2px_6px_rgba(0,0,0,0.25)]">
            TVK
          </span>
          <span className="min-w-0">
            <span className="block truncate text-base font-bold leading-tight">
              {t("tagline")}
            </span>
            <span className="block truncate text-xs font-medium tracking-wide text-background/80">
              {t("brand")}
            </span>
          </span>
        </Link>

        <nav
          className="hidden items-center gap-0.5 md:flex"
          aria-label={tCommon("mainNavigation")}
        >
          {nav.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`min-tap flex items-center rounded-[var(--radius-control)] px-3.5 text-sm font-semibold transition-colors duration-[var(--dur)] ${
                isActive(item.href)
                  ? "bg-primary-dark/55 text-background"
                  : "text-background/85 hover:bg-primary-dark/35 hover:text-background"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <Link
            href={pathname}
            locale={otherLocale}
            aria-label={tCommon("switchLanguage", { language: targetName })}
            className="min-tap flex items-center gap-1.5 rounded-[var(--radius-control)] border border-background/25 px-2.5 text-xs font-semibold text-background transition-colors duration-[var(--dur)] hover:border-background/50 hover:bg-primary-dark/40 sm:px-3 sm:text-sm"
          >
            <span aria-hidden="true" className="text-accent-bright">
              அ
            </span>
            {targetName}
          </Link>

          <Link
            href="/admin/login"
            className="min-tap hidden items-center rounded-[var(--radius-control)] bg-accent px-3.5 text-sm font-bold text-primary-dark transition-colors duration-[var(--dur)] hover:bg-accent/85 sm:flex"
          >
            {t("nav.login")}
          </Link>
        </div>
      </div>

      <nav
        aria-label={tCommon("mobileNavigation")}
        className="flex border-t border-background/10 md:hidden"
      >
        {nav.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={isActive(item.href) ? "page" : undefined}
            className={`min-tap flex flex-1 items-center justify-center whitespace-nowrap px-2 text-sm font-semibold transition-colors duration-[var(--dur)] ${
              isActive(item.href)
                ? "border-b-2 border-accent text-background"
                : "border-b-2 border-transparent text-background/80"
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </header>
  );
}
