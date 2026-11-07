import { getTranslations } from "next-intl/server";
import { getWards } from "@/lib/wards";

export default async function WardsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations("wards");
  const wards = await getWards(locale as "ta" | "en");

  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:py-14">
      <span className="eyebrow">{t("eyebrow")}</span>
      <h1 className="mt-2 text-2xl font-bold text-foreground sm:text-3xl">
        {t("title")}
      </h1>
      <p className="mt-1 text-sm text-zinc-600">{t("subtitle")}</p>

      <ul className="mt-8 space-y-4">
        {wards.length === 0 && (
          <li className="card p-6 text-sm text-zinc-600">{t("none")}</li>
        )}
        {wards.map((ward) => (
          <li key={ward.id} className="card flex items-center justify-between gap-4 p-5">
            <div className="flex items-center gap-4">
              <span className="grid h-12 w-12 shrink-0 place-items-center rounded-lg bg-primary/10 text-lg font-bold text-primary">
                {ward.ward_number}
              </span>
              <div>
                <p className="font-bold text-foreground">{ward.name}</p>
                {ward.incharge_name ? (
                  <p className="text-sm text-zinc-600">
                    {t("incharge")}: {ward.incharge_name}
                    {ward.incharge_phone
                      ? ` · ${ward.incharge_phone}`
                      : ""}
                  </p>
                ) : (
                  <p className="text-sm text-zinc-500">{t("none")}</p>
                )}
              </div>
            </div>
            {ward.incharge_phone && (
              <a
                className="min-tap inline-flex shrink-0 items-center justify-center gap-1 rounded-lg bg-primary px-4 text-sm font-semibold text-background transition-colors hover:bg-primary-dark"
                href={`tel:+91${ward.incharge_phone}`}
              >
                {t("call")}
              </a>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}