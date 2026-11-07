import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "@/components/admin/admin-nav";

export default async function WardAdminProtectedLayout({
  children,
  params,
}: {
  children: React.ReactNode;
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  const supabase = await createClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect(`/${locale}/admin/login`);
  }

  const { data: userRow } = await supabase
    .from("users")
    .select("id, name, role, ward_id, active")
    .eq("id", user.id)
    .single<{
      id: string;
      name: string | null;
      role: string;
      ward_id: string | null;
      active: boolean;
    }>();

  if (!userRow?.active || userRow.role !== "ward_admin") {
    redirect(`/${locale}/admin/login?error=unauthorized`);
  }

  // Fetch ward name for the nav
  let wardName = "";
  if (userRow.ward_id) {
    const { data: ward } = await supabase
      .from("wards")
      .select("name_ta, name_en, ward_number")
      .eq("id", userRow.ward_id)
      .single<{ name_ta: string; name_en: string; ward_number: number }>();
    wardName =
      locale === "ta"
        ? (ward?.name_ta ?? "")
        : `Ward ${ward?.ward_number ?? ""} ${ward?.name_en ?? ""}`;
  }

  return (
    <div className="flex min-h-full flex-col">
      <AdminNav
        locale={locale}
        userName={userRow.name ?? user.email ?? "Admin"}
        wardName={wardName}
        role="ward_admin"
      />
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        {children}
      </div>
    </div>
  );
}
