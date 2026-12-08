import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import Link from "next/link";
import { getEscalationQueue } from "@/lib/superadmin-actions";
import { ComplaintRealtime } from "@/components/complaint-realtime";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { ComplaintPipeline } from "@/components/admin/complaint-visuals";
import { ArrowRightIcon } from "@/components/icons";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "superAdmin.escalations" });
  return { title: t("title") };
}

function levelBadgeClass(level: 1 | 2 | 3): string {
  if (level === 3)
    return "bg-danger/15 text-danger font-bold ring-2 ring-danger/30";
  if (level === 2) return "bg-warning-soft text-warning";
  return "bg-accent-soft text-accent-dark";
}

export default async function EscalationsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  const result = await getEscalationQueue();
  const t = await getTranslations({ locale, namespace: "superAdmin.escalations" });
  const tCategory = await getTranslations({ locale, namespace: "categories" });
  const tp = await getTranslations({ locale, namespace: "process" });

  const all = result.ok ? result.data! : [];

  // Sort: level 3 first, then 2, then 1; within level most overdue first
  const sorted = [...all].sort((a, b) => {
    if (b.escalation_level !== a.escalation_level) {
      return b.escalation_level - a.escalation_level;
    }
    return b.overdue_hours - a.overdue_hours;
  });

  const levelCounts = { 1: 0, 2: 0, 3: 0 };
  for (const item of sorted) levelCounts[item.escalation_level] += 1;
  const levelStages = [
    { key: "L1", label: tp("level1"), count: levelCounts[1], color: "#eab308" },
    { key: "L2", label: tp("level2"), count: levelCounts[2], color: "#f97316" },
    { key: "L3", label: tp("level3"), count: levelCounts[3], color: "#d93025" },
  ];

  return (
    <div className="space-y-6">
      <ComplaintRealtime />
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>
        <p className="mt-1 text-sm text-ink-2">{t("subtitle")}</p>
      </div>

      <ComplaintPipeline
        title={tp("levelMix")}
        subtitle={tp("liveSubtitle")}
        stages={levelStages}
        total={sorted.length}
        totalLabel={tp("escalated")}
      />

      {!result.ok ? (
        <ErrorState title={t("loadError")} />
      ) : sorted.length === 0 ? (
        <EmptyState title={t("noEscalations")} />
      ) : (
        <ul className="space-y-4">
          {sorted.map((item) => {
            const wardName =
              locale === "ta" ? item.ward_name_ta : item.ward_name_en;

            // Safely translate category — fall back to raw value
            let categoryLabel: string;
            try {
              categoryLabel = tCategory(item.category as Parameters<typeof tCategory>[0]);
            } catch {
              categoryLabel = item.category;
            }

            return (
              <li key={item.id} className="card-flat p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  {/* Left: escalation badge + ticket info */}
                  <div className="flex flex-wrap items-center gap-3">
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-sm ${levelBadgeClass(
                        item.escalation_level
                      )}`}
                    >
                      {t("level")} {item.escalation_level}
                    </span>
                    <div>
                      <p className="font-bold text-foreground">
                        {item.ticket_no}
                      </p>
                      <p className="text-sm text-ink-2">
                        {categoryLabel} &middot; {t("overdueBy")}{" "}
                        <span className="font-semibold text-danger">
                          {Math.round(item.overdue_hours)} {t("hours")}
                        </span>
                      </p>
                    </div>
                  </div>

                  {/* Right: view link */}
                  <Link
                    href={`/${locale}/superadmin/complaints/${item.id}`}
                    className="min-tap inline-flex items-center justify-center rounded-[var(--radius-control)] border border-primary/30 px-4 text-sm font-semibold text-primary transition-colors hover:border-primary hover:bg-primary/5"
                  >
                    {t("viewComplaint")}
                    <ArrowRightIcon className="h-4 w-4" />
                  </Link>
                </div>

                {/* Ward + incharge row */}
                <div className="mt-4 flex flex-wrap items-center gap-4 border-t border-line pt-4">
                  <div className="text-sm text-ink-2">
                    <span className="font-semibold">
                      {item.ward_number}. {wardName}
                    </span>
                  </div>

                  <div className="flex flex-1 flex-wrap items-center justify-between gap-3">
                    <div className="text-sm text-ink-2">
                      <span className="font-medium">{t("incharge")}: </span>
                      {item.incharge_name ?? (
                        <span className="text-ink-3 italic">—</span>
                      )}
                    </div>

                    {item.incharge_phone ? (
                      <a
                        href={`tel:${item.incharge_phone}`}
                        className="min-tap inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-success px-5 text-sm font-bold text-white transition-colors hover:bg-success/85"
                      >
                        {t("call")} {item.incharge_phone}
                      </a>
                    ) : (
                      <span className="text-xs text-ink-3 italic">
                        {t("noPhone")}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
