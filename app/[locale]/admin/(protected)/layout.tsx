import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getStaffSession } from "@/lib/auth";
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
  await connection();
  const session = await getStaffSession();

  if (!session) {
    redirect(`/${locale}/admin/login`);
  }

  if (!session.active || session.role !== "ward_admin") {
    redirect(`/${locale}/admin/login?error=unauthorized`);
  }

  // Fetch ward name for the nav
  let wardName = "";
  if (session.ward_id) {
    const supabase = await createClient();
    const { data: ward } = await supabase
      .from("wards")
      .select("name_ta, name_en, ward_number")
      .eq("id", session.ward_id)
      .single<{ name_ta: string; name_en: string; ward_number: number }>();
    wardName =
      locale === "ta"
        ? (ward?.name_ta ?? "")
        : ward?.name_en || (ward?.ward_number ? `Ward ${ward.ward_number}` : "");
  }

  return (
    <div className="flex min-h-full flex-col">
      <AdminNav
        locale={locale}
        userName={session.name || session.email || "Admin"}
        wardName={wardName}
        role="ward_admin"
      />
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-12 sm:px-6 lg:px-8">
        {children}
      </div>
    </div>
  );
}
