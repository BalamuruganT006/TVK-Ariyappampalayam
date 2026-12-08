"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { adminSignOut } from "@/lib/admin-actions";
import { hasSupabase } from "@/lib/config";
import { createClient } from "@/lib/supabase/client";
import { superAdminSignOut } from "@/lib/superadmin-actions";
import { Spinner } from "@/components/spinner";

interface SignOutButtonProps {
  locale: string;
  role: "ward_admin" | "zonal_admin" | "super_admin";
  label: string;
}

export function SignOutButton({ locale, role, label }: SignOutButtonProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function handleSignOut() {
    setBusy(true);
    try {
      if (role === "ward_admin" || role === "zonal_admin") {
        await adminSignOut();
        if (hasSupabase()) {
          await createClient().auth.signOut({ scope: "local" }).catch(() => {});
        }
        const portal = role === "zonal_admin" ? "zonal" : "admin";
        router.push(`/${locale}/${portal}/login`);
        router.refresh();
      } else {
        await superAdminSignOut();
        if (hasSupabase()) {
          await createClient().auth.signOut({ scope: "local" }).catch(() => {});
        }
        router.push(`/${locale}/superadmin/login`);
        router.refresh();
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      onClick={handleSignOut}
      disabled={busy}
      aria-busy={busy}
      className="min-tap inline-flex items-center justify-center gap-2 rounded-[var(--radius-control)] px-4 text-sm font-semibold text-white/80 transition-colors hover:bg-white/10 disabled:opacity-60"
    >
      {busy && <Spinner className="h-4 w-4" />}
      {label}
    </button>
  );
}
