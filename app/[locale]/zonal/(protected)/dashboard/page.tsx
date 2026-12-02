import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { Metadata } from "next";
import {
  getZoneDashboardStats,
  getZoneWardStats,
} from "@/lib/zonal-actions";
import { ComplaintRealtime } from "@/components/complaint-realtime";
import {
  ComplaintPipeline,
  StatusDonut,
  STATUS_COLORS,
} from "@/components/admin/complaint-visuals";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "zonal.dashboard" });
  return { title: t("title") };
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

export default async function ZonalDashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  const [statsResult, wardStatsResult] = await Promise.all([
    getZoneDashboardStats(),
    getZoneWardStats(),
  ]);

  const t = await getTranslations({ locale, namespace: "zonal.dashboard" });
  const tp = await getTranslations({ locale, namespace: "process" });

  const stats = statsResult.ok ? statsResult.data : null;
  const wardStats = wardStatsResult.ok ? wardStatsResult.data : [];

  if (!stats) {
    const isNoZone =
      !statsResult.ok && statsResult.error === "noZone";
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <ComplaintRealtime />
        <p className="text-4xl mb-4" aria-hidden="true">🏛️</p>
        <h1 className="text-xl font-bold text-foreground mb-2">{t("title")}</h1>
        <p className="text-sm text-zinc-500">
          {isNoZone
            ? "No zone is assigned to your account. Contact a super admin."
            : "Unable to load dashboard stats. Please try again."}
        </p>
      </div>
    );
  }

  const stages = [
    { key: "NEW", label: tp("stageFiled"), count: stats.newCount, color: STATUS_COLORS.NEW },
    { key: "ASSIGNED", label: tp("stageAssigned"), count: stats.assignedCount, color: STATUS_COLORS.ASSIGNED },
    { key: "IN_PROGRESS", label: tp("stageProgress"), count: stats.inProgressCount, color: STATUS_COLORS.IN_PROGRESS },
    { key: "RESOLVED", label: tp("stageResolved"), count: stats.resolvedCount, color: STATUS_COLORS.RESOLVED },
    { key: "CLOSED", label: tp("stageClosed"), count: stats.closedCount, color: STATUS_COLORS.CLOSED },
    { key: "REJECTED", label: tp("stageRejected"), count: stats.rejectedCount, color: STATUS_COLORS.REJECTED },
  ];
  const donut = stages.map(({ key, label, count, color }) => ({
    key,
    label,
    value: count,
    color,
  }));

  return (
    <div className="space-y-8">
      <ComplaintRealtime />
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>
        <p className="mt-1 text-sm text-zinc-500">{t("subtitle")}</p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard label={t("wardsCovered")} value={wardStats.length} />
        <StatCard label={tp("total")} value={stats.total} />
        <StatCard label={t("newCount")} value={stats.newCount} />
        <StatCard
          label={t("inProgressCount")}
          value={stats.assignedCount + stats.inProgressCount}
        />
        <StatCard
          label={t("overdueCount")}
          value={stats.overdueCount}
          colorClass={stats.overdueCount > 0 ? "text-danger" : "text-success"}
        />
        <StatCard
          label={t("resolvedToday")}
          value={stats.resolvedToday}
          colorClass="text-success"
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ComplaintPipeline
          title={tp("title")}
          subtitle={tp("liveSubtitle")}
          stages={stages}
          total={stats.total}
          totalLabel={tp("total")}
        />
        <StatusDonut
          title={tp("statusMix")}
          segments={donut}
          totalLabel={tp("total")}
        />
      </div>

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
                    No ward data available.
                  </td>
                </tr>
              ) : (
                wardStats.map((ward) => {
                  const openCount = ward.newCount + ward.inProgressCount;
                  const rate =
                    ward.total > 0
                      ? Math.round(
                          ((ward.resolvedCount + ward.closedCount) /
                            ward.total) *
                            100
                        )
                      : 0;
                  return (
                    <tr
                      key={ward.ward_id}
                      className="border-b border-zinc-100 transition-colors hover:bg-zinc-50"
                    >
                      <td className="px-4 py-3">
                        <div className="font-semibold text-foreground">
                          {ward.ward_number}.{" "}
                          {locale === "ta" ? ward.name_ta : ward.name_en}
                        </div>
                        {ward.incharge_name && (
                          <div className="mt-0.5 text-xs text-zinc-400">
                            {ward.incharge_name}
                            {ward.incharge_phone && (
                              <>
                                {" · "}
                                <a
                                  href={`tel:${ward.incharge_phone}`}
                                  className="text-primary hover:underline"
                                >
                                  {ward.incharge_phone}
                                </a>
                              </>
                            )}
                          </div>
                        )}
                        <div className="mt-2 flex items-center gap-2">
                          <div className="h-1.5 w-24 overflow-hidden rounded-full bg-zinc-100">
                            <div
                              className="h-full rounded-full bg-success"
                              style={{ width: `${rate}%` }}
                            />
                          </div>
                          <span className="text-[0.65rem] font-medium tabular-nums text-zinc-400">
                            {rate}%
                          </span>
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {ward.total}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {openCount}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums">
                        {ward.overdueCount > 0 ? (
                          <span className="inline-flex items-center justify-center rounded-full bg-danger/10 px-2 py-0.5 text-xs font-bold text-danger">
                            {ward.overdueCount}
                          </span>
                        ) : (
                          <span className="text-zinc-400">0</span>
                        )}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-zinc-600">
                        {ward.avgResolutionHours != null
                          ? ward.avgResolutionHours.toFixed(1)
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

      <div>
        <Link
          href={`/${locale}/zonal/complaints`}
          className="min-tap inline-flex items-center gap-2 rounded-lg bg-primary px-6 text-base font-semibold text-white transition-colors hover:bg-primary-dark"
        >
          {t("viewComplaints")} →
        </Link>
      </div>
    </div>
  );
}
