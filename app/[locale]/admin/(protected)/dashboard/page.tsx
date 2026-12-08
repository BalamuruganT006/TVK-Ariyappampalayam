import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { Metadata } from "next";
import {
  getWardDashboardStats,
  listUnreadWardNotifications,
} from "@/lib/admin-actions";
import type { DashboardStats } from "@/lib/admin-actions";
import { ComplaintRealtime } from "@/components/complaint-realtime";
import { ErrorState } from "@/components/error-state";
import { WardNotifications } from "@/components/admin/ward-notifications";
import { StatCard } from "@/components/admin/stat-card";
import {
  CategoryBarChart,
  SlaHealthBar,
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
} from "@/components/icons";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "admin.dashboard" });
  return { title: t("title") };
}

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "admin.dashboard" });
  const tp = await getTranslations({ locale, namespace: "process" });
  const tc = await getTranslations({ locale, namespace: "categories" });

  const [result, notificationsResult] = await Promise.all([
    getWardDashboardStats(),
    listUnreadWardNotifications(),
  ]);
  const notifications = notificationsResult.ok ? notificationsResult.data : [];

  if (!result.ok) {
    const isNoWard = result.error === "noWard";
    return (
      <div className="mx-auto max-w-lg space-y-4 py-16">
        <ComplaintRealtime />
        <h1 className="text-center text-xl font-bold text-foreground">
          {t("title")}
        </h1>
        <ErrorState title={isNoWard ? t("noWard") : t("loadError")} />
      </div>
    );
  }

  const stats: DashboardStats = result.data;

  const stages = [
    {
      key: "NEW",
      label: tp("stageFiled"),
      count: stats.newCount,
      color: STATUS_COLORS.NEW,
    },
    {
      key: "ASSIGNED",
      label: tp("stageAssigned"),
      count: stats.assignedCount,
      color: STATUS_COLORS.ASSIGNED,
    },
    {
      key: "IN_PROGRESS",
      label: tp("stageProgress"),
      count: stats.inProgressCount,
      color: STATUS_COLORS.IN_PROGRESS,
    },
    {
      key: "RESOLVED",
      label: tp("stageResolved"),
      count: stats.resolvedCount,
      color: STATUS_COLORS.RESOLVED,
    },
    {
      key: "CLOSED",
      label: tp("stageClosed"),
      count: stats.closedCount,
      color: STATUS_COLORS.CLOSED,
    },
  ];

  const donut = [
    { key: "NEW", label: tp("stageFiled"), value: stats.newCount, color: STATUS_COLORS.NEW },
    { key: "ASSIGNED", label: tp("stageAssigned"), value: stats.assignedCount, color: STATUS_COLORS.ASSIGNED },
    { key: "IN_PROGRESS", label: tp("stageProgress"), value: stats.inProgressCount, color: STATUS_COLORS.IN_PROGRESS },
    { key: "RESOLVED", label: tp("stageResolved"), value: stats.resolvedCount, color: STATUS_COLORS.RESOLVED },
    { key: "CLOSED", label: tp("stageClosed"), value: stats.closedCount, color: STATUS_COLORS.CLOSED },
    { key: "REJECTED", label: tp("stageRejected"), value: stats.rejectedCount, color: STATUS_COLORS.REJECTED },
  ];

  const openOnTrack = Math.max(
    0,
    stats.newCount + stats.assignedCount + stats.inProgressCount - stats.overdueCount
  );

  const categoryItems = stats.byCategory.map((item) => ({
    key: item.category,
    label: tc(item.category as Parameters<typeof tc>[0]),
    value: item.count,
  }));

  return (
    <div className="space-y-8">
      <ComplaintRealtime />
      {/* Page heading */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>
      </div>

      <WardNotifications notifications={notifications} locale={locale} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={t("newCount")}
          value={stats.newCount}
          icon={<FileTextIcon className="h-5 w-5" />}
        />
        <StatCard
          label={t("inProgressCount")}
          value={stats.inProgressCount}
          tone="warning"
          icon={<ClockIcon className="h-5 w-5" />}
        />
        <StatCard
          label={t("overdueCount")}
          value={stats.overdueCount}
          tone="danger"
          icon={<AlertTriangleIcon className="h-5 w-5" />}
        />
        <StatCard
          label={t("resolvedToday")}
          value={stats.resolvedToday}
          tone="success"
          icon={<CheckCircleIcon className="h-5 w-5" />}
        />
      </div>

      {/* Complaint process visuals */}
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

      <div>
        <Link
          href={`/${locale}/admin/complaints`}
          className="min-tap inline-flex items-center gap-2 rounded-[var(--radius-control)] bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-dark"
        >
          {t("viewAll")}
          <ArrowRightIcon className="h-4 w-4" />
        </Link>
      </div>
    </div>
  );
}
