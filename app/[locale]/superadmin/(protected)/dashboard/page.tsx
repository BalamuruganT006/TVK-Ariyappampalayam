import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { Metadata } from "next";
import { getOverallStats, getAllWardStats } from "@/lib/superadmin-actions";
import { ComplaintRealtime } from "@/components/complaint-realtime";
import { ErrorState } from "@/components/error-state";
import { StatCard } from "@/components/admin/stat-card";
import {
  CategoryBarChart,
  SlaHealthBar,
  WardRiskBars,
} from "@/components/admin/dashboard-charts";
import {
  ComplaintPipeline,
  StatusDonut,
  STATUS_COLORS,
} from "@/components/admin/complaint-visuals";
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  ClockIcon,
  FileTextIcon,
  InboxIcon,
  ShieldIcon,
} from "@/components/icons";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "superAdmin.dashboard" });
  return { title: t("title") };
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
  const tp = await getTranslations({ locale, namespace: "process" });
  const tc = await getTranslations({ locale, namespace: "categories" });

  if (!statsResult.ok || !wardStatsResult.ok) {
    return (
      <div className="space-y-6">
        <ComplaintRealtime />
        <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>
        <ErrorState title={t("loadError")} />
      </div>
    );
  }

  const stats = statsResult.data!;
  const wardStats = wardStatsResult.ok
    ? [...wardStatsResult.data!].sort((a, b) => b.overdueCount - a.overdueCount)
    : [];
  const resolutionTone =
    stats.resolutionRate >= 80
      ? "success"
      : stats.resolutionRate >= 50
        ? "warning"
        : "danger";

  const totals = wardStats.reduce(
    (acc, ward) => {
      acc.total += ward.total;
      acc.newCount += ward.newCount;
      acc.inProgressCount += ward.inProgressCount;
      acc.resolvedCount += ward.resolvedCount;
      acc.closedCount += ward.closedCount;
      acc.overdueCount += ward.overdueCount;
      return acc;
    },
    {
      total: 0,
      newCount: 0,
      inProgressCount: 0,
      resolvedCount: 0,
      closedCount: 0,
      overdueCount: 0,
    }
  );
  const rejectedCount = Math.max(
    0,
    totals.total -
      totals.newCount -
      totals.inProgressCount -
      totals.resolvedCount -
      totals.closedCount
  );

  const stages = [
    { key: "NEW", label: tp("stageFiled"), count: totals.newCount, color: STATUS_COLORS.NEW },
    { key: "IN_PROGRESS", label: tp("stageProgress"), count: totals.inProgressCount, color: STATUS_COLORS.IN_PROGRESS },
    { key: "RESOLVED", label: tp("stageResolved"), count: totals.resolvedCount, color: STATUS_COLORS.RESOLVED },
    { key: "CLOSED", label: tp("stageClosed"), count: totals.closedCount, color: STATUS_COLORS.CLOSED },
    { key: "REJECTED", label: tp("stageRejected"), count: rejectedCount, color: STATUS_COLORS.REJECTED },
  ];
  const donut = [
    { key: "NEW", label: tp("stageFiled"), value: totals.newCount, color: STATUS_COLORS.NEW },
    { key: "IN_PROGRESS", label: tp("stageProgress"), value: totals.inProgressCount, color: STATUS_COLORS.IN_PROGRESS },
    { key: "RESOLVED", label: tp("stageResolved"), value: totals.resolvedCount, color: STATUS_COLORS.RESOLVED },
    { key: "CLOSED", label: tp("stageClosed"), value: totals.closedCount, color: STATUS_COLORS.CLOSED },
    { key: "REJECTED", label: tp("stageRejected"), value: rejectedCount, color: STATUS_COLORS.REJECTED },
  ];

  const categoryItems = stats.byCategory.map((item) => ({
    key: item.category,
    label: tc(item.category as Parameters<typeof tc>[0]),
    value: item.count,
  }));
  const wardRiskItems = wardStats
    .filter((ward) => ward.overdueCount > 0)
    .slice(0, 6)
    .map((ward) => ({
      key: ward.ward_id,
      label: `${ward.ward_number}. ${locale === "ta" ? ward.name_ta : ward.name_en}`,
      value: ward.overdueCount,
      meta: `${ward.newCount + ward.inProgressCount} ${tp("open")}`,
    }));

  return (
    <div className="space-y-8">
      <ComplaintRealtime />
      <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label={t("totalComplaints")}
          value={stats.totalComplaints}
          icon={<FileTextIcon className="h-5 w-5" />}
        />
        <StatCard
          label={t("openComplaints")}
          value={stats.openComplaints}
          icon={<InboxIcon className="h-5 w-5" />}
        />
        <StatCard
          label={t("overdueComplaints")}
          value={stats.overdueComplaints}
          tone={stats.overdueComplaints > 0 ? "danger" : "success"}
          icon={<AlertTriangleIcon className="h-5 w-5" />}
        />
        <StatCard
          label={t("resolvedToday")}
          value={stats.resolvedToday}
          tone="success"
          icon={<CheckCircleIcon className="h-5 w-5" />}
        />
        <StatCard
          label={t("resolutionRate")}
          value={`${stats.resolutionRate.toFixed(1)}%`}
          tone={resolutionTone}
          icon={<ShieldIcon className="h-5 w-5" />}
        />
        <StatCard
          label={t("avgResolutionHours")}
          value={
            stats.avgResolutionHours != null
              ? stats.avgResolutionHours.toFixed(1)
              : "—"
          }
          icon={<ClockIcon className="h-5 w-5" />}
        />
      </div>

      {/* Complaint process visuals */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ComplaintPipeline
          title={tp("title")}
          subtitle={tp("liveSubtitle")}
          stages={stages}
          total={totals.total}
          totalLabel={tp("total")}
        />
        <StatusDonut
          title={tp("statusMix")}
          segments={donut}
          totalLabel={tp("total")}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <CategoryBarChart
          title={tp("categoryMix")}
          subtitle={tp("categoryMixSubtitle")}
          items={categoryItems}
          emptyLabel={tp("noCategoryData")}
        />
        <SlaHealthBar
          title={tp("slaHealth")}
          subtitle={tp("slaHealthSubtitle")}
          withinSla={Math.max(0, stats.openComplaints - stats.overdueComplaints)}
          breached={stats.overdueComplaints}
          completed={totals.resolvedCount + totals.closedCount}
          rejected={rejectedCount}
          labels={{
            withinSla: tp("withinSla"),
            breached: tp("breached"),
            completed: tp("completed"),
            rejected: tp("rejected"),
          }}
        />
      </div>

      <WardRiskBars
        title={tp("wardRisk")}
        subtitle={tp("wardRiskSubtitle")}
        items={wardRiskItems}
        emptyLabel={tp("noOverdueWards")}
      />

      {/* Ward performance table */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-bold text-foreground">
            {t("wardPerformance")}
          </h2>
          <Link
            href={`/${locale}/superadmin/complaints`}
            className="min-tap inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
          >
            {t("viewAll")}
            <ArrowRightIcon className="h-4 w-4" />
          </Link>
        </div>
        <div className="card-flat overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
              <thead>
                <tr className="border-b border-line bg-bg text-left">
                  <th className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">
                    {t("wardCol")}
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">
                    {t("totalCol")}
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">
                    {t("openCol")}
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">
                    {t("overdueCol")}
                  </th>
                  <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">
                    {t("avgCol")}
                  </th>
                </tr>
              </thead>
              <tbody>
                {wardStats.length === 0 ? (
                  <tr>
                    <td
                      colSpan={5}
                      className="px-4 py-8 text-center text-ink-3"
                    >
                      {t("noWardData")}
                    </td>
                  </tr>
                ) : (
                  wardStats.map((w) => {
                    const openCount =
                      w.newCount + w.inProgressCount;
                    const rate =
                      w.total > 0
                        ? Math.round(
                            ((w.resolvedCount + w.closedCount) / w.total) * 100
                          )
                        : 0;
                    return (
                      <tr
                        key={w.ward_id}
                        className="border-b border-line last:border-0 transition-colors hover:bg-primary-soft/30"
                      >
                        <td className="px-4 py-3">
                          <Link
                            href={`/${locale}/superadmin/complaints?ward=${w.ward_id}`}
                            className="inline-flex min-h-11 items-center font-semibold text-foreground hover:text-primary hover:underline"
                          >
                            {w.ward_number}.{" "}
                            {locale === "ta" ? w.name_ta : w.name_en}
                          </Link>
                          {w.incharge_name && (
                            <div className="mt-0.5 text-xs text-ink-3">
                              {w.incharge_name}
                              {w.incharge_phone && (
                                <>
                                  {" · "}
                                  <a
                                    href={`tel:${w.incharge_phone}`}
                                    className="inline-flex min-h-11 items-center text-primary hover:underline"
                                  >
                                    {w.incharge_phone}
                                  </a>
                                </>
                              )}
                            </div>
                          )}
                          <div className="mt-2 flex items-center gap-2">
                            <div className="h-1.5 w-24 overflow-hidden rounded-full bg-bg">
                              <div
                                className="h-full rounded-full bg-success"
                                style={{ width: `${rate}%` }}
                              />
                            </div>
                            <span className="text-xs font-medium tabular-nums text-ink-3">
                              {rate}%
                            </span>
                          </div>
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
                            <span className="text-ink-3">0</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-ink-2">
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
        </div>
      </section>
    </div>
  );
}
