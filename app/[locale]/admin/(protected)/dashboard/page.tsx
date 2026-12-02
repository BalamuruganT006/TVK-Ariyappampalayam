import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { Metadata } from "next";
import {
  getWardDashboardStats,
  listUnreadWardNotifications,
} from "@/lib/admin-actions";
import type { DashboardStats } from "@/lib/admin-actions";
import { ComplaintRealtime } from "@/components/complaint-realtime";
import { WardNotifications } from "@/components/admin/ward-notifications";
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
  const t = await getTranslations({ locale, namespace: "admin.dashboard" });
  return { title: t("title") };
}

interface StatCardProps {
  label: string;
  value: number;
  variant?: "default" | "danger" | "success";
  icon: string;
}

function StatCard({ label, value, variant = "default", icon }: StatCardProps) {
  const valueColour =
    variant === "danger"
      ? "text-danger"
      : variant === "success"
        ? "text-success"
        : "text-primary";

  return (
    <div className="card flex items-start gap-4 p-5">
      <span
        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-2xl ${
          variant === "danger"
            ? "bg-danger/10"
            : variant === "success"
              ? "bg-success/10"
              : "bg-primary/10"
        }`}
        aria-hidden="true"
      >
        {icon}
      </span>
      <div className="min-w-0">
        <p className="text-sm font-medium text-zinc-500 truncate">{label}</p>
        <p className={`text-3xl font-bold tabular-nums ${valueColour}`}>{value}</p>
      </div>
    </div>
  );
}

export default async function DashboardPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "admin.dashboard" });
  const tp = await getTranslations({ locale, namespace: "process" });

  const [result, notificationsResult] = await Promise.all([
    getWardDashboardStats(),
    listUnreadWardNotifications(),
  ]);
  const notifications = notificationsResult.ok ? notificationsResult.data : [];

  if (!result.ok) {
    const isNoWard = result.error === "noWard";
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
        <ComplaintRealtime />
        <p className="text-4xl mb-4" aria-hidden="true">🏛️</p>
        <h1 className="text-xl font-bold text-foreground mb-2">{t("title")}</h1>
        <p className="text-sm text-zinc-500">
          {isNoWard
            ? "No ward is assigned to your account. Contact a super admin."
            : "Unable to load dashboard stats. Please try again."}
        </p>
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

  return (
    <div className="space-y-8">
      <ComplaintRealtime />
      {/* Page heading */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>
      </div>

      <WardNotifications notifications={notifications} locale={locale} />

      {/* Stat cards grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          icon="📋"
          label={t("newCount")}
          value={stats.newCount}
          variant="default"
        />
        <StatCard
          icon="⚙️"
          label={t("inProgressCount")}
          value={stats.inProgressCount}
          variant="default"
        />
        <StatCard
          icon="⚠️"
          label={t("overdueCount")}
          value={stats.overdueCount}
          variant="danger"
        />
        <StatCard
          icon="✅"
          label={t("resolvedToday")}
          value={stats.resolvedToday}
          variant="success"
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

      {/* CTA */}
      <div>
        <Link
          href={`/${locale}/admin/complaints`}
          className="min-tap inline-flex items-center gap-2 rounded-lg bg-primary px-6 text-base font-semibold text-white transition-colors hover:bg-primary-dark"
        >
          {t("viewAll")} →
        </Link>
      </div>
    </div>
  );
}
