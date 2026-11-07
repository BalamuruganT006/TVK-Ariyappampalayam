import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { SuperAdminLoginForm } from "@/components/admin/superadmin-login-form";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "superAdmin.login" });
  return { title: t("title") };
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
    <div className="flex min-h-screen items-center justify-center bg-bg px-4 py-12">
      <div className="w-full max-w-md">
        {/* Card */}
        <div className="card overflow-hidden">
          {/* Crimson header */}
          <div className="hero-band px-6 py-8 text-center">
            <div className="inline-flex h-12 w-16 items-center justify-center rounded-lg bg-primary-dark font-bold tracking-widest text-accent text-lg mb-3">
              TVK
            </div>
            <h1 className="text-xl font-bold text-white">{t("title")}</h1>
          </div>

          {/* Form body */}
          <div className="px-6 py-8">
            <SuperAdminLoginForm
              locale={locale}
              unauthorizedError={unauthorizedError}
            />
          </div>
        </div>

        <p className="mt-6 text-center text-xs text-zinc-500">
          {t("accessNote")}
        </p>
      </div>
    </div>
  );
}
