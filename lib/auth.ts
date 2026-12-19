import "server-only";

import { createClient as createAdminClient } from "@supabase/supabase-js";
import {
  hasServerSupabase,
  hasServiceRole,
  supabaseServiceKey,
  supabaseUrl,
} from "@/lib/config";
import {
  clientIp,
  consumeRateLimit,
  RATE_LIMITS,
  rateLimitKey,
} from "@/lib/rate-limit";
import { staffLoginSchema } from "@/lib/validation";
import { createClient } from "@/lib/supabase/server";
import type { StaffSession } from "@/lib/types";
import type { StaffRole } from "@/lib/constants";

export async function getStaffSession(): Promise<StaffSession | null> {
  if (!hasServerSupabase()) return null;

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("users")
    .select("id, name, role, ward_id, zone_id, active")
    .eq("id", user.id)
    .single();

  if (!data || !data.active) return null;

  return {
    id: data.id as string,
    email: user.email ?? "",
    name: (data.name as string | null) ?? user.email ?? "",
    role: data.role as StaffRole,
    ward_id: (data.ward_id as string | null) ?? null,
    zone_id: (data.zone_id as string | null) ?? null,
    active: true,
  };
}

export async function requireStaff(
  allowed?: StaffRole[]
): Promise<StaffSession | null> {
  const session = await getStaffSession();
  if (!session) return null;
  if (allowed && !allowed.includes(session.role)) return null;
  return session;
}

export type SignInResult =
  | { ok: true; role: StaffRole }
  | { ok: false; error: "invalidCredentials" | "notStaff" | "rateLimited" | "serviceUnavailable" };

export async function signInStaff(
  email: string,
  password: string
): Promise<SignInResult> {
  if (!hasServerSupabase() || !hasServiceRole()) {
    console.error("Staff login unavailable: Supabase server configuration is incomplete.");
    return { ok: false, error: "serviceUnavailable" };
  }

  const parsed = staffLoginSchema.safeParse({ email, password });
  if (!parsed.success) {
    return { ok: false, error: "invalidCredentials" };
  }

  const ip = await clientIp();
  const ipLimit = await consumeRateLimit(
    rateLimitKey("login-ip", ip),
    RATE_LIMITS.loginIp
  );
  if (ipLimit === "limited") return { ok: false, error: "rateLimited" };
  if (ipLimit === "error") return { ok: false, error: "serviceUnavailable" };

  const emailLimit = await consumeRateLimit(
    rateLimitKey("login-email", parsed.data.email),
    RATE_LIMITS.loginEmail
  );
  if (emailLimit === "limited") return { ok: false, error: "rateLimited" };
  if (emailLimit === "error") return { ok: false, error: "serviceUnavailable" };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({
    email: parsed.data.email,
    password: parsed.data.password,
  });
  if (error) {
    if (error.code === "invalid_credentials") {
      return { ok: false, error: "invalidCredentials" };
    }
    if (error.status === 429) return { ok: false, error: "rateLimited" };
    console.error("Staff login provider failure:", error.code ?? "unknown", error.status);
    return { ok: false, error: "serviceUnavailable" };
  }

  const session = await getStaffSession();
  if (!session) {
    await supabase.auth.signOut();
    return { ok: false, error: "notStaff" };
  }

  if (hasServiceRole()) {
    const service = createAdminClient(supabaseUrl(), supabaseServiceKey(), {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    await service
      .from("users")
      .update({ last_login: new Date().toISOString() })
      .eq("id", session.id);
  }

  return { ok: true, role: session.role };
}

export async function signOutStaff(): Promise<void> {
  if (!hasServerSupabase()) return;
  const supabase = await createClient();
  await supabase.auth.signOut();
}
