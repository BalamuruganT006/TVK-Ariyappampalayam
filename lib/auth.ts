import "server-only";

import { cookies } from "next/headers";
import { isDevMode, hasSupabase } from "@/lib/config";
import { devFindStaff, devSession, devStaffById } from "@/lib/dev-store";
import { createClient } from "@/lib/supabase/server";
import type { StaffSession } from "@/lib/types";
import type { StaffRole } from "@/lib/constants";

export const DEV_SESSION_COOKIE = "tvk_dev_session";
const SESSION_MAX_AGE = 60 * 60 * 12;

export async function getStaffSession(): Promise<StaffSession | null> {
  if (isDevMode()) {
    const store = await cookies();
    const staffId = store.get(DEV_SESSION_COOKIE)?.value;
    if (!staffId) return null;
    const staff = devStaffById(staffId);
    return staff ? devSession(staff) : null;
  }

  if (!hasSupabase()) return null;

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
  | { ok: false; error: "invalidCredentials" | "notStaff" };

export async function signInStaff(
  email: string,
  password: string
): Promise<SignInResult> {
  if (isDevMode()) {
    const staff = devFindStaff(email, password);
    if (!staff) return { ok: false, error: "invalidCredentials" };
    const store = await cookies();
    store.set(DEV_SESSION_COOKIE, staff.id, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: SESSION_MAX_AGE,
    });
    return { ok: true, role: staff.role };
  }

  if (!hasSupabase()) return { ok: false, error: "invalidCredentials" };

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { ok: false, error: "invalidCredentials" };

  const session = await getStaffSession();
  if (!session) {
    await supabase.auth.signOut();
    return { ok: false, error: "notStaff" };
  }
  return { ok: true, role: session.role };
}

export async function signOutStaff(): Promise<void> {
  if (isDevMode()) {
    const store = await cookies();
    store.delete(DEV_SESSION_COOKIE);
    return;
  }
  if (!hasSupabase()) return;
  const supabase = await createClient();
  await supabase.auth.signOut();
}
