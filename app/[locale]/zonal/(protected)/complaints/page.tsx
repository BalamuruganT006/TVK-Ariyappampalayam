import { getTranslations } from "next-intl/server";
import Link from "next/link";
import type { Metadata } from "next";
import {
  getZoneDashboardStats,
  getZoneWardStats,
  listZoneComplaints,
} from "@/lib/zonal-actions";
import type { ZonalComplaintListItem } from "@/lib/zonal-actions";
import { complaintStatuses, type ComplaintStatus } from "@/lib/constants";
import { statusBadge } from "@/components/ui";
import { EmptyState } from "@/components/empty-state";
import { ErrorState } from "@/components/error-state";
import { ComplaintRealtime } from "@/components/complaint-realtime";
import {
  ComplaintPipeline,
  StatusDonut,
  STATUS_COLORS,
} from "@/components/admin/complaint-visuals";
import { ArrowRightIcon } from "@/components/icons";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "zonal.complaints" });
  return { title: t("title") };
}

const VALID_STATUSES = new Set<string>(complaintStatuses);

function formatDate(dateStr: string, locale: string) {
  return new Intl.DateTimeFormat(locale === "ta" ? "ta-IN" : "en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(dateStr));
}

function buildQuery(
  base: URLSearchParams,
  overrides: Record<string, string | undefined>
): string {
  const p = new URLSearchParams(base);
  for (const [key, val] of Object.entries(overrides)) {
    if (val === undefined) {
      p.delete(key);
    } else {
      p.set(key, val);
    }
  }
  const qs = p.toString();
  return qs ? `?${qs}` : "";
}

export default async function ZonalComplaintsPage({
  params,
  searchParams,
}: {
  params: Promise<{ locale: string }>;
  searchParams: Promise<{ status?: string; ward?: string; page?: string }>;
}) {
  const { locale } = await params;
  const sp = await searchParams;

  const t = await getTranslations({ locale, namespace: "zonal.complaints" });
  const tStatus = await getTranslations({ locale, namespace: "status" });
  const tCat = await getTranslations({ locale, namespace: "categories" });
  const tp = await getTranslations({ locale, namespace: "process" });

  const statusFilter =
    sp.status && VALID_STATUSES.has(sp.status)
      ? (sp.status as ComplaintStatus)
      : undefined;
  const wardFilter = sp.ward ?? undefined;
  const page = Math.max(1, parseInt(sp.page ?? "1", 10) || 1);

  const [result, statsResult, wardStatsResult] = await Promise.all([
    listZoneComplaints({
      status: statusFilter ?? "ALL",
      wardId: wardFilter,
      page,
    }),
    getZoneDashboardStats(),
    getZoneWardStats(),
  ]);

  const currentParams = new URLSearchParams({
    ...(sp.status ? { status: sp.status } : {}),
    ...(sp.ward ? { ward: sp.ward } : {}),
    ...(sp.page ? { page: sp.page } : {}),
  });

  const items: ZonalComplaintListItem[] = result.ok
    ? result.data.items
    : [];
  const totalPages: number = result.ok ? result.data.totalPages : 1;

  const stats = statsResult.ok ? statsResult.data : null;
  const wardStats = wardStatsResult.ok ? wardStatsResult.data : [];

  const stages = stats
    ? [
        { key: "NEW", label: tp("stageFiled"), count: stats.newCount, color: STATUS_COLORS.NEW },
        { key: "ASSIGNED", label: tp("stageAssigned"), count: stats.assignedCount, color: STATUS_COLORS.ASSIGNED },
        { key: "IN_PROGRESS", label: tp("stageProgress"), count: stats.inProgressCount, color: STATUS_COLORS.IN_PROGRESS },
        { key: "RESOLVED", label: tp("stageResolved"), count: stats.resolvedCount, color: STATUS_COLORS.RESOLVED },
        { key: "CLOSED", label: tp("stageClosed"), count: stats.closedCount, color: STATUS_COLORS.CLOSED },
        { key: "REJECTED", label: tp("stageRejected"), count: stats.rejectedCount, color: STATUS_COLORS.REJECTED },
      ]
    : [];
  const donut = stages.map(({ key, label, count, color }) => ({
    key,
    label,
    value: count,
    color,
  }));

  const tabs: { key: string; label: string }[] = [
    { key: "ALL", label: t("filterAll") },
    ...complaintStatuses.map((s) => ({ key: s, label: tStatus(s) })),
  ];
  const activeTab = sp.status ?? "ALL";

  return (
    <div className="space-y-6">
      <ComplaintRealtime />

      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>
        <p className="mt-1 text-sm text-ink-3">{t("subtitle")}</p>
      </div>

      {stats && (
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
      )}

      <div
        role="tablist"
        aria-label={t("filterLabel")}
        className="flex flex-wrap gap-1"
      >
        {tabs.map(({ key, label }) => {
          const isActive = key === activeTab;
          const href =
            `/${locale}/zonal/complaints` +
            buildQuery(currentParams, {
              status: key === "ALL" ? undefined : key,
              page: undefined,
            });
          return (
            <Link
              key={key}
              href={href}
              role="tab"
              aria-selected={isActive}
              className={`min-tap inline-flex items-center rounded-[var(--radius-control)] px-4 text-sm font-semibold transition-colors ${
                isActive
                  ? "bg-primary text-white"
                  : "bg-surface border border-line text-ink-2 hover:border-primary/50 hover:text-primary"
              }`}
            >
              {label}
            </Link>
          );
        })}
      </div>

      <div className="flex flex-wrap gap-1">
        <Link
          href={
            `/${locale}/zonal/complaints` +
            buildQuery(currentParams, { ward: undefined, page: undefined })
          }
          className={`min-tap inline-flex items-center rounded-[var(--radius-control)] px-4 text-sm font-semibold transition-colors ${
            !wardFilter
              ? "bg-primary-dark text-white"
              : "bg-surface border border-line text-ink-2 hover:border-primary/50 hover:text-primary"
          }`}
        >
          {t("allWards")}
        </Link>
        {wardStats.map((ward) => (
          <Link
            key={ward.ward_id}
            href={
              `/${locale}/zonal/complaints` +
              buildQuery(currentParams, {
                ward: ward.ward_id,
                page: undefined,
              })
            }
            className={`min-tap inline-flex items-center rounded-[var(--radius-control)] px-4 text-sm font-semibold transition-colors ${
              wardFilter === ward.ward_id
                ? "bg-primary-dark text-white"
                : "bg-surface border border-line text-ink-2 hover:border-primary/50 hover:text-primary"
            }`}
          >
            {ward.ward_number}.{" "}
            {locale === "ta" ? ward.name_ta : ward.name_en}
          </Link>
        ))}
      </div>

      {!result.ok && <ErrorState title={t("loadError")} />}

      {result.ok && items.length === 0 && <EmptyState title={t("noResults")} />}

      {items.length > 0 && (
        <div className="card-flat overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line bg-bg text-left text-xs font-semibold uppercase tracking-wide text-ink-3">
                  <th className="px-4 py-3">{t("ticket")}</th>
                  <th className="px-4 py-3 hidden sm:table-cell">
                    {t("ward")}
                  </th>
                  <th className="px-4 py-3 hidden md:table-cell">
                    {tCat("label")}
                  </th>
                  <th className="px-4 py-3">{t("citizen")}</th>
                  <th className="px-4 py-3">{t("status")}</th>
                  <th className="px-4 py-3 hidden md:table-cell">
                    {t("due")}
                  </th>
                  <th className="px-4 py-3 sr-only">{t("viewDetails")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className={`transition-colors hover:bg-primary-soft/30 ${
                      item.overdue ? "bg-danger/5" : ""
                    }`}
                  >
                    <td className="px-4 py-3 font-mono text-sm font-semibold text-ink-2">
                      {item.ticket_no}
                    </td>
                    <td className="px-4 py-3 hidden sm:table-cell text-ink-2">
                      {item.ward_number}.{" "}
                      {locale === "ta"
                        ? item.ward_name_ta
                        : item.ward_name_en}
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell text-ink-2">
                      {tCat(item.category as Parameters<typeof tCat>[0])}
                    </td>
                    <td className="px-4 py-3 text-ink-2">
                      {item.citizen_name}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadge[item.status]}`}
                        >
                          {tStatus(item.status)}
                        </span>
                        {item.overdue && (
                          <span className="inline-flex items-center rounded-full bg-danger px-2 py-0.5 text-xs font-bold text-white">
                            {t("overdueLabel")}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 hidden md:table-cell text-sm text-ink-3">
                      {formatDate(item.due_at, locale)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/${locale}/zonal/complaints/${item.id}`}
                        className="min-tap inline-flex items-center justify-center gap-1 rounded-[var(--radius-control)] px-3 text-sm font-semibold text-primary transition-colors hover:bg-primary/10"
                      >
                        {t("viewDetails")}
                        <ArrowRightIcon className="h-4 w-4" />
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between gap-4">
          <Link
            href={
              page > 1
                ? `/${locale}/zonal/complaints` +
                  buildQuery(currentParams, { page: String(page - 1) })
                : "#"
            }
            aria-disabled={page <= 1}
            className={`min-tap inline-flex items-center rounded-[var(--radius-control)] border border-line bg-surface px-4 text-sm font-medium transition-colors ${
              page <= 1
                ? "pointer-events-none opacity-40"
                : "hover:border-primary/50 hover:text-primary"
            }`}
          >
            ← {t("previous")}
          </Link>

          <span className="text-sm text-ink-3">
            {t("pageOf", { page, total: totalPages })}
          </span>

          <Link
            href={
              page < totalPages
                ? `/${locale}/zonal/complaints` +
                  buildQuery(currentParams, { page: String(page + 1) })
                : "#"
            }
            aria-disabled={page >= totalPages}
            className={`min-tap inline-flex items-center rounded-[var(--radius-control)] border border-line bg-surface px-4 text-sm font-medium transition-colors ${
              page >= totalPages
                ? "pointer-events-none opacity-40"
                : "hover:border-primary/50 hover:text-primary"
            }`}
          >
            {t("next")} →
          </Link>
        </div>
      )}
    </div>
  );
}
