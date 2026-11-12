import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getStaffSession } from "@/lib/auth";
import { hasSupabase, isDevMode } from "@/lib/config";
import { devZoneById } from "@/lib/dev-store";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "@/components/admin/admin-nav";

async function zoneName(
  zoneId: string | null,
  locale: string
): Promise<string> {
  if (!zoneId) return "";

  if (isDevMode()) {
    const zone = devZoneById(zoneId);
    return zone ? (locale === "ta" ? zone.name_ta : zone.name_en) : "";
  }

  if (!hasSupabase()) return "";

  const supabase = await createClient();
  const { data } = await supabase
    .from("zones")
    .select("name_ta, name_en")
    .eq("id", zoneId)
    .single();

  return data ? (locale === "ta" ? data.name_ta : data.name_en) : "";
}

export default async function ZonalProtectedLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  await connection();
  const session = await getStaffSession();

  if (!session) {
    redirect(`/${locale}/zonal/login`);
  }

  if (!session.active || session.role !== "zonal_admin") {
    redirect(`/${locale}/zonal/login?error=unauthorized`);
  }

  const name = await zoneName(session.zone_id, locale);

  return (
    <div className="flex min-h-full flex-col">
      <AdminNav
        locale={locale}
        userName={session.name || session.email || "Zonal Admin"}
        wardName={name}
        role="zonal_admin"
      />
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        {children}
      </div>
    </div>
  );
}
