import { Link } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";

export default async function PrivacyPage() {
  const t = await getTranslations("privacy");

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:py-14">
      <span className="eyebrow">{t("title")}</span>
      <h1 className="mt-2 text-2xl font-bold text-foreground sm:text-3xl">
        {t("title")}
      </h1>
      <div className="card mt-6 p-6 leading-relaxed text-zinc-700">
        <p>{t("body")}</p>
      </div>
      <Link
        href="/"
        className="mt-6 inline-flex underline underline-offset-2"
      >
        {t("back")}
      </Link>
    </div>
  );
}