import Image from "next/image";
import { Link } from "@/i18n/navigation";
import { getTranslations } from "next-intl/server";

export default async function HomePage() {
  const t = await getTranslations("home");

  return (
    <div>
      <section className="relative isolate w-full overflow-hidden bg-primary-dark sm:aspect-[2000/753]">
        <Image
          src="/hero.png"
          alt=""
          width={2000}
          height={753}
          sizes="100vw"
          className="relative block h-auto w-full object-contain object-center sm:absolute sm:inset-0 sm:h-full"
          priority
        />
        <div className="relative z-10 flex items-center justify-center bg-primary-dark p-4 sm:absolute sm:inset-0 sm:bg-primary-dark/65 sm:p-8">
          <div className="mx-auto max-w-5xl px-4 py-16 text-center sm:rounded-2xl sm:bg-primary-dark/85 sm:px-10 sm:py-8 sm:shadow-2xl">
            <span className="text-sm font-bold tracking-widest text-accent-bright">
              {t("eyebrow")}
            </span>
            <h1 className="mt-4 max-w-2xl text-3xl font-bold leading-tight text-background sm:text-5xl">
              {t("heroTitle")}
            </h1>
            <p className="mt-4 max-w-xl text-lg text-background/85">
              {t("heroBody")}
            </p>

            <div className="mt-8 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
              <Link
                href="/file"
                className="min-tap inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] bg-accent px-6 py-2.5 text-lg font-bold text-primary-dark transition-colors hover:bg-accent/85"
              >
                {t("fileCta")}
              </Link>
              <Link
                href="/track"
                className="min-tap inline-flex min-h-12 items-center justify-center rounded-[var(--radius-control)] border border-background/40 px-6 py-2.5 text-lg font-semibold text-background transition-colors hover:border-background/70 hover:bg-background/10"
              >
                {t("trackCta")}
              </Link>
            </div>
            <p className="mt-4 text-sm text-background/75">{t("phoneHint")}</p>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-5xl px-4 py-12 sm:py-16">
        <span className="eyebrow">{t("howWorks")}</span>
        <h2 className="mt-2 text-2xl font-bold text-foreground sm:text-3xl">
          {t("slaTitle")}
        </h2>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-3">
          {[
            { title: t("sla1Title"), desc: t("sla1Desc") },
            { title: t("sla2Title"), desc: t("sla2Desc") },
            { title: t("sla3Title"), desc: t("sla3Desc") },
          ].map((step, i) => (
            <div key={i} className="card p-6">
              <span className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-lg font-bold text-primary">
                {i + 1}
              </span>
              <h3 className="mt-4 text-lg font-bold text-foreground">
                {step.title}
              </h3>
              <p className="mt-1 text-sm text-ink-2">{step.desc}</p>
            </div>
          ))}
        </div>

        <p className="mt-8 rounded-lg border border-primary/15 bg-primary/5 px-4 py-3 text-sm text-primary-dark">
          {t("privacyNote")}
        </p>
      </section>
    </div>
  );
}
