import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { Metadata } from "next";
import { getWardDashboardStats } from "@/lib/admin-actions";
import type { DashboardStats } from "@/lib/admin-actions";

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

  const result = await getWardDashboardStats();

  if (!result.ok) {
    const isNoWard = result.error === "noWard";
    return (
      <div className="mx-auto max-w-lg py-16 text-center">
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

  return (
    <div className="space-y-8">
      {/* Page heading */}
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>
      </div>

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

      {/* Quick-access summary */}
      <div className="card p-5">
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6 text-center">
          {(
            [
              ["Total", stats.total],
              ["New", stats.newCount],
              ["Assigned", stats.assignedCount],
              ["In progress", stats.inProgressCount],
              ["Resolved", stats.resolvedCount],
              ["Closed", stats.closedCount],
            ] as [string, number][]
          ).map(([label, val]) => (
            <div key={label}>
              <dd className="text-2xl font-bold tabular-nums text-foreground">
                {val}
              </dd>
              <dt className="text-xs font-medium text-zinc-500">{label}</dt>
            </div>
          ))}
        </dl>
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
