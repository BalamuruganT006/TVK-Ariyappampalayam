import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { AdminLanguageSwitcher } from "@/components/admin/admin-language-switcher";
import { SuperAdminLoginForm } from "@/components/admin/superadmin-login-form";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "superAdmin.login" });
  return {
    title: t("title"),
    robots: { index: false, follow: false },
  };
}

export default async function SuperAdminLoginPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { locale } = await params;
  const { error } = await searchParams;
  const unauthorizedError = error === "unauthorized";

  const t = await getTranslations({ locale, namespace: "superAdmin.login" });

  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-bg px-4 py-12">
      <div className="absolute right-4 top-4">
        <AdminLanguageSwitcher locale={locale} variant="page" />
      </div>
      <div className="w-full max-w-md">
        <div className="card-flat overflow-hidden">
          <div className="hero-band px-6 py-8 text-center">
            <div className="mb-3 inline-flex h-12 w-16 items-center justify-center rounded-[var(--radius-control)] bg-primary-dark text-lg font-bold tracking-widest text-accent">
              TVK
            </div>
            <h1 className="text-xl font-bold text-white">{t("title")}</h1>
          </div>

          <div className="px-6 py-8">
            <SuperAdminLoginForm
              locale={locale}
              unauthorizedError={unauthorizedError}
            />
          </div>
        </div>

        <p className="mt-6 text-center text-sm text-ink-2">
          {t("accessNote")}
        </p>
      </div>
    </div>
  );
}
