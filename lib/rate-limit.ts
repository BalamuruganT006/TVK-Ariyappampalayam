import "server-only";

import { createHash } from "node:crypto";
import { headers } from "next/headers";
import { createAdminClient } from "@/lib/supabase/admin";

export const RATE_LIMITS = {
  submitPhone: { limit: 3, windowSeconds: 24 * 60 * 60 },
  submitIp: { limit: 10, windowSeconds: 60 * 60 },
  trackIp: { limit: 30, windowSeconds: 10 * 60 },
  loginIp: { limit: 20, windowSeconds: 15 * 60 },
  loginEmail: { limit: 10, windowSeconds: 15 * 60 },
} as const;

export type RateLimitResult = "allowed" | "limited" | "error";

export function rateLimitKey(scope: string, value: string): string {
  const digest = createHash("sha256").update(value).digest("hex");
  return `${scope}:${digest}`;
}

export async function clientIp(): Promise<string> {
  const headerList = await headers();
  const forwarded = headerList.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim() || "unknown";
  }
  return headerList.get("x-real-ip")?.trim() || "unknown";
}

export async function consumeRateLimit(
  key: string,
  rule: { limit: number; windowSeconds: number }
): Promise<RateLimitResult> {
  try {
    const supabase = createAdminClient();
    const { data, error } = await supabase.rpc("consume_rate_limit", {
      p_key: key,
      p_limit: rule.limit,
      p_window_seconds: rule.windowSeconds,
    });
    if (error) {
      // Codes identify missing migrations/permissions without exposing hashed identifiers.
      console.error("Rate-limit database check failed:", error.code ?? "unknown");
      return "error";
    }
    return data === true ? "allowed" : "limited";
  } catch {
    console.error("Rate-limit check unavailable: check server credentials and database connectivity.");
    return "error";
  }
}
