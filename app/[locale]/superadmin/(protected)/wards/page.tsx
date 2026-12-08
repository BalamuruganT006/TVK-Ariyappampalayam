import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { listAllWards } from "@/lib/superadmin-actions";
import { ComplaintRealtime } from "@/components/complaint-realtime";
import { AddWardForm, WardEditForm } from "@/components/admin/ward-edit-form";
import { ProcessStrip } from "@/components/admin/complaint-visuals";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "superAdmin.wards" });
  return { title: t("title") };
}

export default async function WardsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  const result = await listAllWards();
  const t = await getTranslations({ locale, namespace: "superAdmin.wards" });
  const tp = await getTranslations({ locale, namespace: "process" });

  const wards = result.ok
    ? [...result.data!].sort((a, b) => a.ward_number - b.ward_number)
    : [];

  return (
    <div className="space-y-6">
      <ComplaintRealtime />
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>
        <AddWardForm />
      </div>

      <ProcessStrip
        title={tp("title")}
        subtitle={tp("subtitle")}
        steps={[
          { key: "NEW", label: tp("stageFiled") },
          { key: "ASSIGNED", label: tp("stageAssigned") },
          { key: "IN_PROGRESS", label: tp("stageProgress") },
          { key: "RESOLVED", label: tp("stageResolved") },
          { key: "CLOSED", label: tp("stageClosed") },
        ]}
      />

      <div className="card-flat overflow-hidden">
        <div className="overflow-x-auto">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-line bg-bg text-left">
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">
                {t("wardNumber")}
              </th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">
                {t("nameTa")}
              </th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">
                {t("nameEn")}
              </th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">
                {t("district")}
              </th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">
                {t("incharge")}
              </th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">
                {t("phone")}
              </th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">
                {t("active")}
              </th>
              <th className="px-4 py-3 text-xs font-semibold uppercase tracking-[0.08em] text-ink-3">
                {t("edit")}
              </th>
            </tr>
          </thead>
          <tbody>
            {wards.length === 0 ? (
              <tr>
                <td
                  colSpan={8}
                  className="px-4 py-10 text-center text-ink-3"
                >
                  {t("noWards")}
                </td>
              </tr>
            ) : (
              wards.map((ward) => (
                <tr
                  key={ward.id}
                  className="border-b border-line last:border-0 hover:bg-primary-soft/30 transition-colors align-top"
                >
                  <td className="px-4 py-3 font-bold text-primary">
                    {ward.ward_number}
                  </td>
                  <td className="px-4 py-3">{ward.name_ta}</td>
                  <td className="px-4 py-3">{ward.name_en}</td>
                  <td className="px-4 py-3 text-ink-2">{ward.district}</td>
                  <td className="px-4 py-3 text-ink-2">
                    {ward.incharge_name ?? (
                      <span className="italic text-ink-3">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    {ward.incharge_phone ? (
                      <a
                        href={`tel:${ward.incharge_phone}`}
                        className="inline-flex min-h-11 items-center font-medium text-primary hover:underline"
                      >
                        {ward.incharge_phone}
                      </a>
                    ) : (
                      <span className="italic text-ink-3">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        ward.active
                          ? "bg-success/10 text-success"
                          : "bg-bg text-ink-3"
                      }`}
                    >
                      {ward.active ? t("yes") : t("no")}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <WardEditForm
                      wardId={ward.id}
                      initial={{
                        ward_number: ward.ward_number,
                        name_ta: ward.name_ta,
                        name_en: ward.name_en,
                        district: ward.district,
                        incharge_name: ward.incharge_name,
                        incharge_phone: ward.incharge_phone,
                        active: ward.active,
                      }}
                    />
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );
}
