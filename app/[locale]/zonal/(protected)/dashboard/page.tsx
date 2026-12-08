import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { Metadata } from "next";
import {
  getZoneDashboardStats,
  getZoneWardStats,
} from "@/lib/zonal-actions";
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
  MapPinIcon,
} from "@/components/icons";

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
  const tc = await getTranslations({ locale, namespace: "categories" });

  const stats = statsResult.ok ? statsResult.data : null;
  const wardStats = wardStatsResult.ok ? wardStatsResult.data : [];

  if (!stats) {
    const isNoZone =
      !statsResult.ok && statsResult.error === "noZone";
    return (
      <div className="mx-auto max-w-lg space-y-4 py-16">
        <ComplaintRealtime />
        <h1 className="text-center text-xl font-bold text-foreground">
          {t("title")}
        </h1>
        <ErrorState title={isNoZone ? t("noZone") : t("loadError")} />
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

  const openOnTrack = Math.max(
    0,
    stats.newCount + stats.assignedCount + stats.inProgressCount - stats.overdueCount
  );
  const categoryItems = stats.byCategory.map((item) => ({
    key: item.category,
    label: tc(item.category as Parameters<typeof tc>[0]),
    value: item.count,
  }));
  const wardRiskItems = [...wardStats]
    .filter((ward) => ward.overdueCount > 0)
    .sort((a, b) => b.overdueCount - a.overdueCount)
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
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>
        <p className="mt-1 text-sm text-ink-2">{t("subtitle")}</p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-6">
        <StatCard
          label={t("wardsCovered")}
          value={wardStats.length}
          icon={<MapPinIcon className="h-5 w-5" />}
        />
        <StatCard
          label={tp("total")}
          value={stats.total}
          icon={<FileTextIcon className="h-5 w-5" />}
        />
        <StatCard
          label={t("newCount")}
          value={stats.newCount}
          icon={<InboxIcon className="h-5 w-5" />}
        />
        <StatCard
          label={t("inProgressCount")}
          value={stats.assignedCount + stats.inProgressCount}
          tone="warning"
          icon={<ClockIcon className="h-5 w-5" />}
        />
        <StatCard
          label={t("overdueCount")}
          value={stats.overdueCount}
          tone={stats.overdueCount > 0 ? "danger" : "success"}
          icon={<AlertTriangleIcon className="h-5 w-5" />}
        />
        <StatCard
          label={t("resolvedToday")}
          value={stats.resolvedToday}
          tone="success"
          icon={<CheckCircleIcon className="h-5 w-5" />}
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
          withinSla={openOnTrack}
          breached={stats.overdueCount}
          completed={stats.resolvedCount + stats.closedCount}
          rejected={stats.rejectedCount}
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

      <section>
        <h2 className="mb-3 text-lg font-bold text-foreground">
          {t("wardPerformance")}
        </h2>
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
                        className="border-b border-line last:border-0 transition-colors hover:bg-primary-soft/30"
                      >
                        <td className="px-4 py-3">
                          <div className="font-semibold text-foreground">
                            {ward.ward_number}.{" "}
                            {locale === "ta" ? ward.name_ta : ward.name_en}
                          </div>
                          {ward.incharge_name && (
                            <div className="mt-0.5 text-xs text-ink-3">
                              {ward.incharge_name}
                              {ward.incharge_phone && (
                                <>
                                  {" · "}
                                  <a
                                    href={`tel:${ward.incharge_phone}`}
                                    className="inline-flex min-h-11 items-center text-primary hover:underline"
                                  >
                                    {ward.incharge_phone}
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
                            <span className="text-ink-3">0</span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right tabular-nums text-ink-2">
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
        </div>
      </section>

      <div>
        <Link
          href={`/${locale}/zonal/complaints`}
          className="min-tap inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-dark"
        >
          {t("viewComplaints")}
          <ArrowRightIcon className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
