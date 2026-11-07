import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AdminNav } from "@/components/admin/admin-nav";

export default async function SuperAdminProtectedLayout({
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
    redirect(`/${locale}/superadmin/login`);
  }

  const { data: userRow } = await supabase
    .from("users")
    .select("id, name, role, active")
    .eq("id", user.id)
    .single<{
      id: string;
      name: string | null;
      role: string;
      active: boolean;
    }>();

  if (!userRow?.active || userRow.role !== "super_admin") {
    redirect(`/${locale}/superadmin/login?error=unauthorized`);
  }

  return (
    <div className="flex min-h-full flex-col">
      <AdminNav
        locale={locale}
        userName={userRow.name ?? user.email ?? "Super Admin"}
        wardName=""
        role="super_admin"
      />
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6">
        {children}
      </div>
    </div>
  );
}
