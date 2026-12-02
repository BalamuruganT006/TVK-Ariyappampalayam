"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { hasSupabase, isDevMode } from "@/lib/config";
import {
  subscribeToStaffChanges,
  subscribeToWardChanges,
} from "@/lib/realtime";
import { createClient } from "@/lib/supabase/client";

export interface ComplaintRealtimeProps {
  scope?: "staff" | "wards";
}

export function ComplaintRealtime({ scope = "staff" }: ComplaintRealtimeProps) {
  const router = useRouter();

  useEffect(() => {
    const enabled = !isDevMode() && hasSupabase();
    if (!enabled) return;

    let refreshTimer: ReturnType<typeof setTimeout> | null = null;

    const scheduleRefresh = () => {
      if (refreshTimer !== null) return;
      refreshTimer = setTimeout(() => {
        refreshTimer = null;
        router.refresh();
      }, 200);
    };

    const handleVisibility = () => {
      if (document.visibilityState === "visible") {
        scheduleRefresh();
      }
    };

    const client = createClient();
    const unsubscribe =
      scope === "wards"
        ? subscribeToWardChanges(client, scheduleRefresh, enabled)
        : subscribeToStaffChanges(client, scheduleRefresh, enabled);

    document.addEventListener("visibilitychange", handleVisibility);
    window.addEventListener("online", scheduleRefresh);

    return () => {
      if (refreshTimer !== null) {
        clearTimeout(refreshTimer);
      }
      document.removeEventListener("visibilitychange", handleVisibility);
      window.removeEventListener("online", scheduleRefresh);
      unsubscribe();
    };
  }, [router, scope]);

  return null;
}
