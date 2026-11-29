"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { hasSupabase, isDevMode } from "@/lib/config";
import { subscribeToComplaintChanges } from "@/lib/realtime";
import { createClient } from "@/lib/supabase/client";

export function ComplaintRealtime() {
  const router = useRouter();

  useEffect(() => {
    const enabled = !isDevMode() && hasSupabase();
    if (!enabled) return;

    return subscribeToComplaintChanges(
      createClient(),
      () => router.refresh(),
      enabled
    );
  }, [router]);

  return null;
}
