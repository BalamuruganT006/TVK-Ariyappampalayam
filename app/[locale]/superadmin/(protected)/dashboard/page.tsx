import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { getOverallStats, getAllWardStats } from "@/lib/superadmin-actions";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "superAdmin.dashboard" });
  return { title: t("title") };
}

function resolutionRateColor(rate: number): string {
  if (rate >= 80) return "text-success";
  if (rate >= 50) return "text-amber-600";
  return "text-danger";
}

interface StatCardProps {
  label: string;
  value: string | number;
  colorClass?: string;
}

function StatCard({ label, value, colorClass = "text-primary" }: StatCardProps) {
  return (
    <div className="card flex flex-col items-center gap-1 px-4 py-5 text-center">
      <span className={`text-3xl font-bold tabular-nums ${colorClass}`}>
        {value}
      </span>
      <span className="text-xs font-medium text-zinc-500">{label}</span>
    </div>
  );
}

export default async function SuperAdminDashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  const [statsResult, wardStatsResult] = await Promise.all([
    getOverallStats(),
    getAllWardStats(),
  ]);

  const t = await getTranslations({ locale, namespace: "superAdmin.dashboard" });

  const stats = statsResult.ok ? statsResult.data! : null;
  const wardStats = wardStatsResult.ok
    ? [...wardStatsResult.data!].sort((a, b) => b.overdueCount - a.overdueCount)
    : [];

  return (
    <div className="space-y-8">
      <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>

      {/* Summary cards */}
      {stats ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
          <StatCard label={t("totalComplaints")} value={stats.totalComplaints} />
          <StatCard label={t("openComplaints")} value={stats.openComplaints} />
          <StatCard
            label={t("overdueComplaints")}
            value={stats.overdueComplaints}
            colorClass={stats.overdueComplaints > 0 ? "text-danger" : "text-success"}
          />
          <StatCard
            label={t("resolvedToday")}
            value={stats.resolvedToday}
            colorClass="text-success"
          />
          <StatCard
            label={t("resolutionRate")}
            value={`${stats.resolutionRate.toFixed(1)}%`}
            colorClass={resolutionRateColor(stats.resolutionRate)}
          />
          <StatCard
            label={t("avgResolutionHours")}
            value={
              stats.avgResolutionHours != null
                ? stats.avgResolutionHours.toFixed(1)
                : "—"
            }
          />
        </div>
      ) : (
        <div className="card px-6 py-5 text-sm text-zinc-500">
          Could not load overall stats.
        </div>
      )}

      {/* Ward performance table */}
      <section>
        <h2 className="mb-3 text-lg font-bold text-foreground">
          {t("wardPerformance")}
        </h2>
        <div className="card overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-left">
                <th className="px-4 py-3 font-semibold text-zinc-600">
                  {t("wardCol")}
                </th>
                <th className="px-4 py-3 font-semibold text-zinc-600 text-right">
                  {t("totalCol")}
                </th>
                <th className="px-4 py-3 font-semibold text-zinc-600 text-right">
                  {t("openCol")}
                </th>
                <th className="px-4 py-3 font-semibold text-zinc-600 text-right">
                  {t("overdueCol")}
                </th>
                <th className="px-4 py-3 font-semibold text-zinc-600 text-right">
                  {t("avgCol")}
                </th>
              </tr>
            </thead>
            <tbody>
              {wardStats.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-4 py-8 text-center text-zinc-400"
                  >
                    🏙️ No ward data available.
                  </td>
                </tr>
              ) : (
                wardStats.map((w) => {
                  const openCount =
                    w.newCount + w.inProgressCount;
                  return (
                    <tr
                      key={w.ward_id}
                      className="border-b border-zinc-100 hover:bg-zinc-50 transition-colors"
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">
                          {w.ward_number}.{" "}
                          {locale === "ta" ? w.name_ta : w.name_en}
                        </div>
                        {w.incharge_name && (
                          <div className="mt-0.5 text-xs text-zinc-400">
                            {w.incharge_name}
                            {w.incharge_phone && (
                              <>
                                {" · "}
                                <a
                                  href={`tel:${w.incharge_phone}`}
                                  className="text-primary hover:underline"
                                >
                                  {w.incharge_phone}
                                </a>
                              </>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {w.total}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {openCount}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {w.overdueCount > 0 ? (
                          <span className="inline-flex items-center justify-center rounded-full bg-danger/10 px-2 py-0.5 text-xs font-bold text-danger">
                            {w.overdueCount}
                          </span>
                        ) : (
                          <span className="text-zinc-400">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-zinc-600">
                        {w.avgResolutionHours != null
                          ? w.avgResolutionHours.toFixed(1)
                          : "—"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
