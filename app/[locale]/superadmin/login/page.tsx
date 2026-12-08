import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { AdminLanguageSwitcher } from "@/components/admin/admin-language-switcher";
import { SuperAdminLoginForm } from "@/components/admin/superadmin-login-form";
import { ComplaintRealtime } from "@/components/complaint-realtime";
import { getWards } from "@/lib/wards";

export const dynamic = "force-dynamic";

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

  const [t, wardTranslations, wards] = await Promise.all([
    getTranslations({ locale, namespace: "superAdmin.login" }),
    getTranslations({ locale, namespace: "wards" }),
    getWards(locale as "ta" | "en"),
  ]);

  return (
    <div className="relative flex min-h-dvh items-center justify-center bg-bg px-4 py-12">
      <ComplaintRealtime scope="wards" />
      <div className="absolute right-4 top-4">
        <AdminLanguageSwitcher locale={locale} variant="page" />
      </div>
      <div className="w-full max-w-md">
        {/* Card */}
        <div className="card-flat overflow-hidden">
          {/* Crimson header */}
          <div className="hero-band px-6 py-8 text-center">
            <div className="mb-3 inline-flex h-12 w-16 items-center justify-center rounded-[var(--radius-control)] bg-primary-dark text-lg font-bold tracking-widest text-accent">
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

        <p className="mt-6 text-center text-sm text-ink-2">
          {t("accessNote")}
        </p>

        <section className="mt-8" aria-labelledby="ward-contacts-heading">
          <span className="eyebrow">{wardTranslations("eyebrow")}</span>
          <h2
            id="ward-contacts-heading"
            className="mt-2 text-xl font-bold text-foreground"
          >
            {wardTranslations("title")}
          </h2>
          <p className="mt-1 text-sm text-ink-2">
            {wardTranslations("subtitle")}
          </p>
          <ul className="mt-4 space-y-3">
            {wards.map((ward) => (
              <li
                key={ward.id}
                className="card-flat flex items-center justify-between gap-3 p-4"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[var(--radius-control)] bg-primary/10 font-bold text-primary">
                    {ward.ward_number}
                  </span>
                  <div className="min-w-0">
                    <p className="font-bold text-foreground">{ward.name}</p>
                    <p className="text-sm text-ink-2">
                      {ward.incharge_name || wardTranslations("none")}
                    </p>
                  </div>
                </div>
                {ward.incharge_phone && (
                  <a
                    className="min-tap inline-flex shrink-0 items-center justify-center rounded-[var(--radius-control)] bg-primary px-3 text-sm font-semibold text-background hover:bg-primary-dark"
                    href={`tel:+91${ward.incharge_phone}`}
                  >
                    {wardTranslations("call")}
                  </a>
                )}
              </li>
            ))}
            {wards.length === 0 && (
              <li className="card-flat p-4 text-sm text-ink-2">
                {wardTranslations("none")}
              </li>
            )}
          </ul>
        </section>
      </div>
    </div>
  );
}
