import { getTranslations } from "next-intl/server";
import type { Metadata } from "next";
import { listAllAdmins, listAllWards } from "@/lib/superadmin-actions";
import { AdminToggleButton } from "@/components/admin/admin-toggle-button";
import { PromoteForm } from "@/components/admin/admin-toggle-button";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ locale: string }>;
}): Promise<Metadata> {
  const { locale } = await params;
  const t = await getTranslations({ locale, namespace: "superAdmin.admins" });
  return { title: t("title") };
}

function roleBadge(role: string): string {
  switch (role) {
    case "super_admin":
      return "bg-primary/10 text-primary";
    case "ward_admin":
      return "bg-[#1a55a0]/10 text-[#1a55a0]";
    default:
      return "bg-zinc-100 text-zinc-600";
  }
}

function formatDate(dateStr: string | null): string {
  if (!dateStr) return "—";
  return new Date(dateStr).toLocaleDateString(undefined, {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default async function AdminsPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;

  const [adminsResult, wardsResult] = await Promise.all([
    listAllAdmins(),
    listAllWards(),
  ]);

  const t = await getTranslations({ locale, namespace: "superAdmin.admins" });

  const admins = adminsResult.ok ? adminsResult.data! : [];
  const wards = wardsResult.ok ? wardsResult.data! : [];

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-foreground">{t("title")}</h1>

      {/* Setup note */}
      <div className="flex gap-3 rounded-xl border border-blue-200 bg-blue-50 px-5 py-4">
        <span className="mt-0.5 text-lg" aria-hidden="true">ℹ️</span>
        <p className="text-sm text-blue-800">{t("setupNote")}</p>
      </div>

      {admins.length === 0 ? (
        <div className="card flex flex-col items-center gap-3 px-6 py-12 text-center">
          <span className="text-4xl">👤</span>
          <p className="text-zinc-500">{t("noAdmins")}</p>
        </div>
      ) : (
        <div className="card overflow-x-auto">
          <table className="w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-zinc-200 bg-zinc-50 text-left">
                <th className="px-4 py-3 font-semibold text-zinc-600">
                  {t("name")}
                </th>
                <th className="px-4 py-3 font-semibold text-zinc-600">
                  {t("role")}
                </th>
                <th className="px-4 py-3 font-semibold text-zinc-600">
                  {t("ward")}
                </th>
                <th className="px-4 py-3 font-semibold text-zinc-600">
                  {t("lastLogin")}
                </th>
                <th className="px-4 py-3 font-semibold text-zinc-600">
                  {t("active")}
                </th>
                <th className="px-4 py-3 font-semibold text-zinc-600">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {admins.map((admin) => (
                <tr
                  key={admin.id}
                  className="border-b border-zinc-100 hover:bg-zinc-50 transition-colors align-top"
                >
                  <td className="px-4 py-3">
                    <p className="font-semibold text-foreground">
                      {admin.name ?? <span className="italic text-zinc-400">—</span>}
                    </p>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold ${roleBadge(
                        admin.role
                      )}`}
                    >
                      {admin.role}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-zinc-600">
                    {admin.ward_number != null ? (
                      <>
                        {admin.ward_number}.{" "}
                        {locale === "ta"
                          ? admin.ward_name_ta
                          : admin.ward_name_en}
                      </>
                    ) : (
                      <span className="italic text-zinc-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-zinc-500">
                    {formatDate(admin.last_login)}
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        admin.active
                          ? "bg-success/10 text-success"
                          : "bg-zinc-100 text-zinc-500"
                      }`}
                    >
                      {admin.active ? "Active" : "Inactive"}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex flex-col gap-2">
                      <AdminToggleButton
                        userId={admin.id}
                        active={admin.active}
                        activateLabel={t("activate")}
                        deactivateLabel={t("deactivate")}
                      />
                      {admin.role === "public" && (
                        <PromoteForm
                          userId={admin.id}
                          wards={wards}
                          locale={locale}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
