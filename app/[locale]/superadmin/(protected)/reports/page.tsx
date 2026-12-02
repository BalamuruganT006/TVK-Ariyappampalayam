import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { listAllWards } from "@/lib/superadmin-actions";
import { ComplaintRealtime } from "@/components/complaint-realtime";
import { ReportsForm } from "@/components/admin/reports-form";
import { ProcessStrip } from "@/components/admin/complaint-visuals";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "superAdmin.reports" });
  return { title: t("title") };
}

export default async function ReportsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  const wardsResult = await listAllWards();
  const t = await getTranslations({ locale, namespace: "superAdmin.reports" });
  const tp = await getTranslations({ locale, namespace: "process" });

  const wards = wardsResult.ok ? wardsResult.data! : [];

  return (
    <div className="space-y-6">
      <ComplaintRealtime />
      <div>
        <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>
        <p className="mt-1 text-sm text-zinc-500">{t("subtitle")}</p>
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

      <ReportsForm wards={wards} locale={locale} />
    </div>
  );
}
