"use client";

import { useRouter } from "next/navigation";
import { adminSignOut } from "@/lib/admin-actions";
import { superAdminSignOut } from "@/lib/superadmin-actions";

interface SignOutButtonProps {
  locale: string;
  role: "ward_admin" | "super_admin";
  label: string;
}

export function SignOutButton({ locale, role, label }: SignOutButtonProps) {
  const router = useRouter();

  async function handleSignOut() {
    if (role === "ward_admin") {
      await adminSignOut();
      router.push(`/${locale}/admin/login`);
    } else {
      await superAdminSignOut();
      router.push(`/${locale}/superadmin/login`);
    }
  }

  return (
    <button
      onClick={handleSignOut}
      className="min-tap inline-flex items-center justify-center rounded-lg px-4 text-sm font-semibold text-white/80 transition-colors hover:bg-white/10"
    >
      {label}
    </button>
  );
}
