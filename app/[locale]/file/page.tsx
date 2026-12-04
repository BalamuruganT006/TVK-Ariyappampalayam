import { getTranslations } from "next-intl/server";
import { hasServiceRole } from "@/lib/config";
import { getWards } from "@/lib/wards";
import { ComplaintForm } from "@/components/complaint-form";
import { ComplaintRealtime } from "@/components/complaint-realtime";

export const dynamic = "force-dynamic";

export default async function FilePage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations("file");
  const wards = await getWards(locale as "ta" | "en");

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:py-14">
      <ComplaintRealtime scope="wards" />
      <span className="eyebrow">{t("eyebrow")}</span>
      <h1 className="mt-2 text-2xl font-bold text-foreground sm:text-3xl">
        {t("title")}
      </h1>
      <p className="mt-1 text-sm text-zinc-600">{t("subtitle")}</p>

      <ComplaintForm wards={wards} configured={hasServiceRole()} />
    </div>
  );
}