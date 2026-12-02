"use client";

import { useRouter } from "next/navigation";
import { adminSignOut } from "@/lib/admin-actions";
import { hasSupabase, isDevMode } from "@/lib/config";
import { createClient } from "@/lib/supabase/client";
import { superAdminSignOut } from "@/lib/superadmin-actions";

interface SignOutButtonProps {
  locale: string;
  role: "ward_admin" | "zonal_admin" | "super_admin";
  label: string;
}

export function SignOutButton({ locale, role, label }: SignOutButtonProps) {
  const router = useRouter();

  async function handleSignOut() {
    if (role === "ward_admin" || role === "zonal_admin") {
      await adminSignOut();
      if (!isDevMode() && hasSupabase()) {
        await createClient().auth.signOut({ scope: "local" }).catch(() => {});
      }
      const portal = role === "zonal_admin" ? "zonal" : "admin";
      router.push(`/${locale}/${portal}/login`);
      router.refresh();
    } else {
      await superAdminSignOut();
      if (!isDevMode() && hasSupabase()) {
        await createClient().auth.signOut({ scope: "local" }).catch(() => {});
      }
      router.push(`/${locale}/superadmin/login`);
      router.refresh();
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
