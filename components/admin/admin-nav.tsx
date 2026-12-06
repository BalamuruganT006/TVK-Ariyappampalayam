import { getTranslations } from "next-intl/server";
import Link from "next/link";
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
    <header className="bg-primary text-white shadow-sm">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
        {/* Brand mark */}
        <Link
          href={`/${locale}/`}
          aria-label={publicSiteLabel}
          className="flex shrink-0 items-center gap-2"
        >
          <span className="inline-flex h-8 w-12 items-center justify-center rounded bg-primary-dark font-bold tracking-wider text-accent text-sm">
            TVK
          </span>
        </Link>

        {/* Ward name badge */}
        {wardName && (
          <span className="shrink-0 rounded-full bg-white/15 px-3 py-0.5 text-xs font-semibold text-white/90">
            {wardName}
          </span>
        )}

        {/* Nav links */}
        <nav
          aria-label={navLabel}
          className="flex flex-1 flex-wrap items-center gap-0.5"
        >
          {links.map((link) => (
            <Link
              key={link.href}
              href={link.href}
              className="min-tap inline-flex items-center rounded-lg px-3 text-sm font-semibold text-white/85 transition-colors hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Right side: public link, user, sign out */}
        <div className="flex shrink-0 items-center gap-1">
          <Link
            href={`/${locale}/`}
            className="min-tap inline-flex items-center rounded-lg px-3 text-sm text-white/70 transition-colors hover:bg-white/10 hover:text-white"
          >
            ↗ {publicSiteLabel}
          </Link>
          <span
            className="hidden max-w-[12rem] truncate px-2 text-sm text-white/70 sm:block"
            title={userName}
          >
            {userName}
          </span>
          <SignOutButton locale={locale} role={role} label={signOutLabel} />
        </div>
      </div>
    </header>
  );
}
