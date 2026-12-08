import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import {
  getWardAdminAnalytics,
  getZonalAdminAnalytics,
} from "@/lib/superadmin-actions";
import { ComplaintRealtime } from "@/components/complaint-realtime";
import { StatCard } from "@/components/admin/stat-card";
import { AdminRateBars } from "@/components/admin/dashboard-charts";
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  FileTextIcon,
  MapPinIcon,
  ShieldIcon,
} from "@/components/icons";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "superAdmin.analytics" });
  return { title: t("title") };
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

function rateColor(rate: number): string {
  if (rate >= 80) return "text-success";
  if (rate >= 50) return "text-warning";
  return "text-danger";
}

function rateTone(rate: number): "success" | "warning" | "danger" {
  if (rate >= 80) return "success";
  if (rate >= 50) return "warning";
  return "danger";
}

function RateBar({ rate }: { rate: number }) {
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-bg">
        <div
          className="h-full rounded-full bg-success"
          style={{ width: `${rate}%` }}
        />
      </div>
      <span className={`w-10 text-right text-xs font-semibold tabular-nums ${rateColor(rate)}`}>
        {rate}%
      </span>
    </div>
  );
}

export default async function AdminAnalyticsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const [wardResult, zonalResult] = await Promise.all([
    getWardAdminAnalytics(),
    getZonalAdminAnalytics(),
  ]);

  const t = await getTranslations({ locale, namespace: "superAdmin.analytics" });
  const wardRows = wardResult.ok ? wardResult.data! : [];
  const zonalRows = zonalResult.ok ? zonalResult.data! : [];

  const totalComplaints = wardRows.reduce((sum, row) => sum + row.total, 0);
  const totalResolved = wardRows.reduce((sum, row) => sum + row.resolved, 0);
  const totalOverdue = wardRows.reduce((sum, row) => sum + row.overdue, 0);
  const overallRate = totalComplaints
    ? Math.round((totalResolved / totalComplaints) * 100)
    : 0;

  const wardRateItems = [...wardRows]
    .sort((a, b) => b.total - a.total)
    .slice(0, 8)
    .map((row) => ({
      key: row.id,
      label: row.name ?? "—",
      meta:
        row.ward_number != null
          ? `${row.ward_number}. ${locale === "ta" ? row.ward_name_ta : row.ward_name_en}`
          : undefined,
      rate: row.resolutionRate,
    }));

  const zonalRateItems = [...zonalRows]
    .sort((a, b) => b.total - a.total)
    .slice(0, 8)
    .map((row) => ({
      key: row.id,
      label: row.name ?? "—",
      meta:
        row.zone_id != null
          ? (locale === "ta" ? row.zone_name_ta : row.zone_name_en) ?? undefined
          : undefined,
      rate: row.resolutionRate,
    }));

  return (
    <div className="space-y-8">
      <ComplaintRealtime />
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>
        <p className="mt-1 text-sm text-ink-2">{t("subtitle")}</p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
        <StatCard
          label={t("wardAdmins")}
          value={wardRows.length}
          icon={<ShieldIcon className="h-5 w-5" />}
        />
        <StatCard
          label={t("zonalAdmins")}
          value={zonalRows.length}
          icon={<MapPinIcon className="h-5 w-5" />}
        />
        <StatCard
          label={t("totalComplaints")}
          value={totalComplaints}
          icon={<FileTextIcon className="h-5 w-5" />}
        />
        <StatCard
          label={t("overdue")}
          value={totalOverdue}
          tone={totalOverdue > 0 ? "danger" : "success"}
          icon={<AlertTriangleIcon className="h-5 w-5" />}
        />
        <StatCard
          label={t("resolutionRate")}
          value={`${overallRate}%`}
          tone={rateTone(overallRate)}
          icon={<CheckCircleIcon className="h-5 w-5" />}
        />
      </div>

      <section>
        <div className="mb-3">
          <h2 className="text-lg font-bold text-foreground">
            {t("wardTitle")}
          </h2>
          <p className="text-sm text-ink-3">{t("wardSubtitle")}</p>
        </div>
        <div className="mb-4">
          <AdminRateBars
            title={t("rateChartTitle")}
            subtitle={t("rateChartSubtitle")}
            targetLabel={t("rateTarget")}
            items={wardRateItems}
            emptyLabel={t("noData")}
          />
        </div>
        <div className="card-flat overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line bg-bg text-left">
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("admin")}</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("ward")}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("total")}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("open")}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("resolved")}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("overdue")}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("rate")}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("avgHours")}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("lastLogin")}</th>
              </tr>
            </thead>
            <tbody>
              {wardRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-ink-3">
                    {t("noData")}
                  </td>
                </tr>
              ) : (
                wardRows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-line last:border-0 transition-colors hover:bg-primary-soft/30"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">
                        {row.name ?? "—"}
                      </div>
                      {row.email && (
                        <div className="text-xs text-ink-2">{row.email}</div>
                      )}
                      {!row.active && (
                        <span className="mt-1 inline-flex rounded-full bg-bg px-2 py-0.5 text-xs font-semibold text-ink-2">
                          {t("inactive")}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-ink-2">
                      {row.ward_number != null ? (
                        <>
                          {row.ward_number}.{" "}
                          {locale === "ta" ? row.ward_name_ta : row.ward_name_en}
                        </>
                      ) : (
                        <span className="italic text-ink-3">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{row.total}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{row.open}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-success">{row.resolved}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {row.overdue > 0 ? (
                        <span className="inline-flex rounded-full bg-danger/10 px-2 py-0.5 text-xs font-bold text-danger">
                          {row.overdue}
                        </span>
                      ) : (
                        <span className="text-ink-3">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <RateBar rate={row.resolutionRate} />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink-2">
                      {row.avgResolutionHours != null
                        ? row.avgResolutionHours.toFixed(1)
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-ink-3">
                      {formatDate(row.last_login)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
        </div>
      </section>

      <section>
        <div className="mb-3">
          <h2 className="text-lg font-bold text-foreground">
            {t("zonalTitle")}
          </h2>
          <p className="text-sm text-ink-3">{t("zonalSubtitle")}</p>
        </div>
        <div className="mb-4">
          <AdminRateBars
            title={t("zonalRateChartTitle")}
            subtitle={t("zonalRateChartSubtitle")}
            targetLabel={t("rateTarget")}
            items={zonalRateItems}
            emptyLabel={t("noData")}
          />
        </div>
        <div className="card-flat overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-line bg-bg text-left">
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("admin")}</th>
                <th className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("zone")}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("wards")}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("total")}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("open")}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("resolved")}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("overdue")}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("rate")}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("avgHours")}</th>
                <th className="px-4 py-3 text-right text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">{t("lastLogin")}</th>
              </tr>
            </thead>
            <tbody>
              {zonalRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-ink-3">
                    {t("noData")}
                  </td>
                </tr>
              ) : (
                zonalRows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-line last:border-0 transition-colors hover:bg-primary-soft/30"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">
                        {row.name ?? "—"}
                      </div>
                      {row.email && (
                        <div className="text-xs text-ink-2">{row.email}</div>
                      )}
                      {!row.active && (
                        <span className="mt-1 inline-flex rounded-full bg-bg px-2 py-0.5 text-xs font-semibold text-ink-2">
                          {t("inactive")}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-ink-2">
                      {row.zone_id ? (
                        locale === "ta" ? row.zone_name_ta : row.zone_name_en
                      ) : (
                        <span className="italic text-ink-3">—</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums">{row.wardCount}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{row.total}</td>
                    <td className="px-4 py-3 text-right tabular-nums">{row.open}</td>
                    <td className="px-4 py-3 text-right tabular-nums text-success">{row.resolved}</td>
                    <td className="px-4 py-3 text-right tabular-nums">
                      {row.overdue > 0 ? (
                        <span className="inline-flex rounded-full bg-danger/10 px-2 py-0.5 text-xs font-bold text-danger">
                          {row.overdue}
                        </span>
                      ) : (
                        <span className="text-ink-3">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <RateBar rate={row.resolutionRate} />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink-2">
                      {row.avgResolutionHours != null
                        ? row.avgResolutionHours.toFixed(1)
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-ink-3">
                      {formatDate(row.last_login)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          </div>
        </div>
      </section>
    </div>
  );
}
