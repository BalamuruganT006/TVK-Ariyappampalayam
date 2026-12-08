"use client";

import { useTranslations } from "next-intl";
import { Link, usePathname } from "@/i18n/navigation";

const locales = ["ta", "en"] as const;

interface AdminLanguageSwitcherProps {
  locale: string;
  variant?: "nav" | "page";
}

export function AdminLanguageSwitcher({
  locale,
  variant = "nav",
}: AdminLanguageSwitcherProps) {
  const t = useTranslations("common");
  const pathname = usePathname();

  const styles =
    variant === "nav"
      ? {
          group: "border-white/20 bg-white/5",
          link: "text-white/75 hover:bg-white/10 hover:text-white",
          active: "bg-accent text-primary-dark shadow-sm",
        }
      : {
          group: "border-line bg-surface shadow-sm",
          link: "text-ink-2 hover:bg-bg hover:text-foreground",
          active: "bg-primary text-background shadow-sm",
        };

  return (
    <div
      role="group"
      aria-label={t("languageLabel")}
      className={`flex shrink-0 items-center rounded-[var(--radius-control)] border p-0.5 ${styles.group}`}
    >
      {locales.map((item) => {
        const active = item === locale;
        return (
          <Link
            key={item}
            href={pathname}
            locale={item}
            aria-current={active ? "true" : undefined}
            className={`min-tap inline-flex items-center justify-center rounded-[calc(var(--radius-control)-2px)] px-2 text-xs font-semibold transition-colors ${
              active ? styles.active : styles.link
            }`}
          >
            {t(`languageNames.${item}`)}
          </Link>
        );
      })}
    </div>
  );
}
