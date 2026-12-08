import { Link } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";

export default async function PrivacyPage() {
  const t = await getTranslations("privacy");

  return (
    <div className="mx-auto max-w-2xl px-4 py-10 sm:py-14">
      <span className="eyebrow">{t("eyebrow")}</span>
      <h1 className="mt-2 text-2xl font-bold text-foreground sm:text-3xl">
        {t("title")}
      </h1>
      <div className="card mt-6 p-6 leading-relaxed text-ink-2">
        <p>{t("body")}</p>
      </div>
      <Link
        href="/"
        className="min-tap mt-6 inline-flex items-center text-sm font-medium text-primary underline underline-offset-2 hover:text-primary-dark"
      >
        {t("back")}
      </Link>
    </div>
  );
}