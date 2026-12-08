import { redirect } from "next/navigation";
import { connection } from "next/server";
import { getStaffSession } from "@/lib/auth";
import { AdminNav } from "@/components/admin/admin-nav";

export default async function SuperAdminProtectedLayout({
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
    redirect(`/${locale}/superadmin/login`);
  }

  if (!session.active || session.role !== "super_admin") {
    redirect(`/${locale}/superadmin/login?error=unauthorized`);
  }

  return (
    <div className="flex min-h-full flex-col">
      <AdminNav
        locale={locale}
        userName={session.name || session.email || "Super Admin"}
        wardName=""
        role="super_admin"
      />
      <div className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 pb-12 sm:px-6 lg:px-8">
        {children}
      </div>
    </div>
  );
}
