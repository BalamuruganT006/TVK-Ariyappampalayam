import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import {
  getWardAdminAnalytics,
  getZonalAdminAnalytics,
} from "@/lib/superadmin-actions";
import { ComplaintRealtime } from "@/components/complaint-realtime";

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

function RateBar({ rate }: { rate: number }) {
  return (
    <div className="flex items-center justify-end gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-zinc-100">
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

  return (
    <div className="space-y-8">
      <ComplaintRealtime />
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>
        <p className="mt-1 text-sm text-zinc-500">{t("subtitle")}</p>
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-5">
        <StatCard label={t("wardAdmins")} value={wardRows.length} />
        <StatCard label={t("zonalAdmins")} value={zonalRows.length} />
        <StatCard label={t("totalComplaints")} value={totalComplaints} />
        <StatCard
          label={t("overdue")}
          value={totalOverdue}
          colorClass={totalOverdue > 0 ? "text-danger" : "text-success"}
        />
        <StatCard
          label={t("resolutionRate")}
          value={`${overallRate}%`}
          colorClass={rateColor(overallRate)}
        />
      </div>

      <section>
        <div className="mb-3">
          <h2 className="text-lg font-bold text-foreground">
            {t("wardTitle")}
          </h2>
          <p className="text-sm text-zinc-500">{t("wardSubtitle")}</p>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-left">
                <th className="px-4 py-3 font-semibold text-zinc-600">{t("admin")}</th>
                <th className="px-4 py-3 font-semibold text-zinc-600">{t("ward")}</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-600">{t("total")}</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-600">{t("open")}</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-600">{t("resolved")}</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-600">{t("overdue")}</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-600">{t("rate")}</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-600">{t("avgHours")}</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-600">{t("lastLogin")}</th>
              </tr>
            </thead>
            <tbody>
              {wardRows.length === 0 ? (
                <tr>
                  <td colSpan={9} className="px-4 py-8 text-center text-zinc-400">
                    {t("noData")}
                  </td>
                </tr>
              ) : (
                wardRows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-zinc-100 transition-colors hover:bg-zinc-50"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">
                        {row.name ?? "—"}
                      </div>
                      {row.email && (
                        <div className="text-xs text-zinc-500">{row.email}</div>
                      )}
                      {!row.active && (
                        <span className="mt-1 inline-flex rounded-full bg-zinc-100 px-2 py-0.5 text-[0.65rem] font-semibold text-zinc-500">
                          {t("inactive")}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-zinc-600">
                      {row.ward_number != null ? (
                        <>
                          {row.ward_number}.{" "}
                          {locale === "ta" ? row.ward_name_ta : row.ward_name_en}
                        </>
                      ) : (
                        <span className="italic text-zinc-400">—</span>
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
                        <span className="text-zinc-400">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <RateBar rate={row.resolutionRate} />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-zinc-600">
                      {row.avgResolutionHours != null
                        ? row.avgResolutionHours.toFixed(1)
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-zinc-500">
                      {formatDate(row.last_login)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <div className="mb-3">
          <h2 className="text-lg font-bold text-foreground">
            {t("zonalTitle")}
          </h2>
          <p className="text-sm text-zinc-500">{t("zonalSubtitle")}</p>
        </div>
        <div className="card overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-left">
                <th className="px-4 py-3 font-semibold text-zinc-600">{t("admin")}</th>
                <th className="px-4 py-3 font-semibold text-zinc-600">{t("zone")}</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-600">{t("wards")}</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-600">{t("total")}</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-600">{t("open")}</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-600">{t("resolved")}</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-600">{t("overdue")}</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-600">{t("rate")}</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-600">{t("avgHours")}</th>
                <th className="px-4 py-3 text-right font-semibold text-zinc-600">{t("lastLogin")}</th>
              </tr>
            </thead>
            <tbody>
              {zonalRows.length === 0 ? (
                <tr>
                  <td colSpan={10} className="px-4 py-8 text-center text-zinc-400">
                    {t("noData")}
                  </td>
                </tr>
              ) : (
                zonalRows.map((row) => (
                  <tr
                    key={row.id}
                    className="border-b border-zinc-100 transition-colors hover:bg-zinc-50"
                  >
                    <td className="px-4 py-3">
                      <div className="font-semibold text-foreground">
                        {row.name ?? "—"}
                      </div>
                      {row.email && (
                        <div className="text-xs text-zinc-500">{row.email}</div>
                      )}
                      {!row.active && (
                        <span className="mt-1 inline-flex rounded-full bg-zinc-100 px-2 py-0.5 text-[0.65rem] font-semibold text-zinc-500">
                          {t("inactive")}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-zinc-600">
                      {row.zone_id ? (
                        locale === "ta" ? row.zone_name_ta : row.zone_name_en
                      ) : (
                        <span className="italic text-zinc-400">—</span>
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
                        <span className="text-zinc-400">0</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <RateBar rate={row.resolutionRate} />
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-zinc-600">
                      {row.avgResolutionHours != null
                        ? row.avgResolutionHours.toFixed(1)
                        : "—"}
                    </td>
                    <td className="px-4 py-3 text-right text-xs text-zinc-500">
                      {formatDate(row.last_login)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
