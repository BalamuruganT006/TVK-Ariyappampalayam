import { getTranslations } from "next-intl/server";
import Link from "next/link";
import { AdminLanguageSwitcher } from "./admin-language-switcher";
import { AdminNavLinks } from "./admin-nav-links";
import { SignOutButton } from "./sign-out-button";

interface AdminNavProps {
  locale: string;
  userName: string;
  wardName: string;
  role: "ward_admin" | "zonal_admin" | "super_admin";
}

type NavLink = { href: string; label: string };

async function buildNavContent(
  locale: string,
  role: AdminNavProps["role"]
): Promise<{
  links: NavLink[];
  signOutLabel: string;
  publicSiteLabel: string;
  navLabel: string;
}> {
  const common = await getTranslations({ locale, namespace: "common" });
  const navLabel = common("adminNavigation");
  if (role === "ward_admin") {
    const t = await getTranslations({ locale, namespace: "admin.nav" });
    return {
      links: [
        { href: `/${locale}/admin/dashboard`, label: t("dashboard") },
        { href: `/${locale}/admin/complaints`, label: t("complaints") },
      ],
      signOutLabel: t("signOut"),
      publicSiteLabel: t("backToPublic"),
      navLabel,
    };
  } else if (role === "zonal_admin") {
    const t = await getTranslations({ locale, namespace: "zonal.nav" });
    return {
      links: [
        { href: `/${locale}/zonal/dashboard`, label: t("dashboard") },
        { href: `/${locale}/zonal/complaints`, label: t("complaints") },
        { href: `/${locale}/zonal/escalations`, label: t("escalations") },
      ],
      signOutLabel: t("signOut"),
      publicSiteLabel: t("backToPublic"),
      navLabel,
    };
  } else {
    const t = await getTranslations({ locale, namespace: "superAdmin.nav" });
    return {
      links: [
        { href: `/${locale}/superadmin/dashboard`, label: t("dashboard") },
        { href: `/${locale}/superadmin/complaints`, label: t("complaints") },
        { href: `/${locale}/superadmin/escalations`, label: t("escalations") },
        { href: `/${locale}/superadmin/wards`, label: t("wards") },
        { href: `/${locale}/superadmin/analytics`, label: t("analytics") },
        { href: `/${locale}/superadmin/reports`, label: t("reports") },
      ],
      signOutLabel: t("signOut"),
      publicSiteLabel: t("backToPublic"),
      navLabel,
    };
  }
}

export async function AdminNav({
  locale,
  userName,
  wardName,
  role,
}: AdminNavProps) {
  const { links, signOutLabel, publicSiteLabel, navLabel } =
    await buildNavContent(locale, role);

  return (
    <header className="sticky top-0 z-30 border-b border-primary-dark/50 bg-primary text-white shadow-[0_1px_0_rgba(255,255,255,0.08)]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex min-h-14 items-center gap-2">
          <Link
            href={`/${locale}/`}
            aria-label={publicSiteLabel}
            className="flex shrink-0 items-center gap-2 rounded-[var(--radius-control)]"
          >
            <span className="grid h-8 w-12 place-items-center rounded-[var(--radius-control)] bg-primary-dark text-sm font-bold tracking-wider text-accent">
              TVK
            </span>
          </Link>

          {wardName && (
            <span
              className="min-w-0 flex-1 truncate text-sm font-semibold text-white/85"
              title={wardName}
            >
              {wardName}
            </span>
          )}

          <div className="ml-auto flex shrink-0 items-center gap-1">
            <AdminLanguageSwitcher locale={locale} />
            <Link
              href={`/${locale}/`}
              className="min-tap hidden items-center gap-1 rounded-[var(--radius-control)] px-3 text-sm text-white/75 transition-colors hover:bg-white/10 hover:text-white sm:inline-flex"
            >
              {publicSiteLabel}
              <span aria-hidden="true">↗</span>
            </Link>
            <span
              className="hidden max-w-[12rem] truncate px-2 text-sm text-white/70 lg:block"
              title={userName}
            >
              {userName}
            </span>
            <SignOutButton locale={locale} role={role} label={signOutLabel} />
          </div>
        </div>

        <AdminNavLinks links={links} ariaLabel={navLabel} />
      </div>
    </header>
  );
}
