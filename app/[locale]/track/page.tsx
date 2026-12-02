import { getTranslations } from "next-intl/server";
import { TrackForm } from "@/components/track-form";

export const dynamic = "force-dynamic";

export default async function TrackPage() {
  const t = await getTranslations("track");

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:py-14">
      <span className="eyebrow">{t("eyebrow")}</span>
      <h1 className="mt-2 text-2xl font-bold text-foreground sm:text-3xl">
        {t("title")}
      </h1>
      <p className="mt-1 text-sm text-zinc-600">{t("subtitle")}</p>

      <TrackForm />
    </div>
  );
}