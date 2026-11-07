"use server";

import "server-only";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ComplaintStatus } from "@/lib/constants";
import type { ActionResult } from "@/lib/actions";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface WardStats {
  ward_id: string;
  ward_number: number;
  name_ta: string;
  name_en: string;
  incharge_name: string | null;
  incharge_phone: string | null;
  total: number;
  newCount: number;
  inProgressCount: number;
  overdueCount: number;
  resolvedCount: number;
  closedCount: number;
  avgResolutionHours: number | null;
}

export interface EscalatedComplaint {
  id: string;
  ticket_no: string;
  category: string;
  status: ComplaintStatus;
  ward_number: number;
  ward_name_ta: string;
  ward_name_en: string;
  incharge_name: string | null;
  incharge_phone: string | null;
  created_at: string;
  due_at: string;
  overdue_hours: number;
  escalation_level: 1 | 2 | 3;
}

export interface AdminUserRow {
  id: string;
  name: string | null;
  role: string;
  ward_id: string | null;
  ward_name_ta: string | null;
  ward_name_en: string | null;
  ward_number: number | null;
  active: boolean;
  created_at: string;
  last_login: string | null;
}

export interface WardRow {
  id: string;
  ward_number: number;
  name_ta: string;
  name_en: string;
  district: string;
  incharge_name: string | null;
  incharge_phone: string | null;
  active: boolean;
}

export interface OverallStats {
  totalComplaints: number;
  openComplaints: number;
  overdueComplaints: number;
  resolvedToday: number;
  resolutionRate: number; // percentage 0–100
  avgResolutionHours: number | null;
}

// ─── Auth helper ──────────────────────────────────────────────────────────────

async function requireSuperAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("users")
    .select("id, name, role, active")
    .eq("id", user.id)
    .single<{ id: string; name: string | null; role: string; active: boolean }>();

  if (!data?.active || data.role !== "super_admin") return null;
  return { supabase, admin: data };
}

export async function superAdminSignIn(
  email: string,
  password: string
): Promise<ActionResult<void>> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) return { ok: false, error: error.message };
  return { ok: true, data: undefined };
}

export async function superAdminSignOut(): Promise<ActionResult<void>> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return { ok: true, data: undefined };
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export async function getOverallStats(): Promise<ActionResult<OverallStats>> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const now = new Date();
  const todayStart = new Date(now);
  todayStart.setHours(0, 0, 0, 0);

  const { data, error } = await supabase
    .from("complaints")
    .select("status, due_at, resolved_at, closed_at, created_at");

  if (error) return { ok: false, error: "error" };
  const rows = data ?? [];

  let open = 0,
    overdue = 0,
    resolvedToday = 0,
    resolvedWithTime = 0,
    totalResolutionMs = 0;

  for (const r of rows) {
    const isOpen = ["NEW", "ASSIGNED", "IN_PROGRESS"].includes(r.status as string);
    if (isOpen) {
      open++;
      if ((r.due_at as string) < now.toISOString()) overdue++;
    }
    if (
      r.status === "RESOLVED" &&
      r.resolved_at &&
      (r.resolved_at as string) >= todayStart.toISOString()
    ) {
      resolvedToday++;
    }
    if (
      (r.status === "RESOLVED" || r.status === "CLOSED") &&
      r.resolved_at
    ) {
      const created = new Date(r.created_at as string).getTime();
      const resolved = new Date(r.resolved_at as string).getTime();
      totalResolutionMs += resolved - created;
      resolvedWithTime++;
    }
  }

  const resolutionRate =
    rows.length > 0
      ? Math.round(
          (rows.filter(
            (r) => r.status === "RESOLVED" || r.status === "CLOSED"
          ).length /
            rows.length) *
            100
        )
      : 0;

  return {
    ok: true,
    data: {
      totalComplaints: rows.length,
      openComplaints: open,
      overdueComplaints: overdue,
      resolvedToday,
      resolutionRate,
      avgResolutionHours:
        resolvedWithTime > 0
          ? Math.round(totalResolutionMs / resolvedWithTime / 1000 / 3600)
          : null,
    },
  };
}

export async function getAllWardStats(): Promise<ActionResult<WardStats[]>> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const { data: wards, error: wErr } = await supabase
    .from("wards")
    .select("id, ward_number, name_ta, name_en, incharge_name, incharge_phone")
    .eq("active", true)
    .order("ward_number");
  if (wErr) return { ok: false, error: "error" };

  const { data: complaints, error: cErr } = await supabase
    .from("complaints")
    .select("ward_id, status, due_at, resolved_at, created_at");
  if (cErr) return { ok: false, error: "error" };

  const now = new Date().toISOString();

  const stats: WardStats[] = (wards ?? []).map((w) => {
    const wc = (complaints ?? []).filter((c) => c.ward_id === w.id);
    let overdueCount = 0,
      resolvedWithTime = 0,
      totalMs = 0;
    for (const c of wc) {
      const isOpen = ["NEW", "ASSIGNED", "IN_PROGRESS"].includes(c.status as string);
      if (isOpen && (c.due_at as string) < now) overdueCount++;
      if (
        (c.status === "RESOLVED" || c.status === "CLOSED") &&
        c.resolved_at
      ) {
        totalMs +=
          new Date(c.resolved_at as string).getTime() -
          new Date(c.created_at as string).getTime();
        resolvedWithTime++;
      }
    }

    return {
      ward_id: w.id as string,
      ward_number: w.ward_number as number,
      name_ta: w.name_ta as string,
      name_en: w.name_en as string,
      incharge_name: w.incharge_name as string | null,
      incharge_phone: w.incharge_phone as string | null,
      total: wc.length,
      newCount: wc.filter((c) => c.status === "NEW").length,
      inProgressCount: wc.filter((c) =>
        ["ASSIGNED", "IN_PROGRESS"].includes(c.status as string)
      ).length,
      overdueCount,
      resolvedCount: wc.filter((c) => c.status === "RESOLVED").length,
      closedCount: wc.filter((c) => c.status === "CLOSED").length,
      avgResolutionHours:
        resolvedWithTime > 0
          ? Math.round(totalMs / resolvedWithTime / 1000 / 3600)
          : null,
    };
  });

  return { ok: true, data: stats };
}

// ─── Escalation queue ─────────────────────────────────────────────────────────

export async function getEscalationQueue(): Promise<
  ActionResult<EscalatedComplaint[]>
> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const now = new Date();

  const { data, error } = await supabase
    .from("complaints")
    .select(
      `id, ticket_no, category, status, due_at, created_at,
       wards(ward_number, name_ta, name_en, incharge_name, incharge_phone)`
    )
    .in("status", ["NEW", "ASSIGNED", "IN_PROGRESS"])
    .lt("due_at", now.toISOString())
    .order("due_at", { ascending: true });

  if (error) return { ok: false, error: "error" };

  const items: EscalatedComplaint[] = (data ?? []).map((row) => {
    const ward = (row.wards as unknown as Record<string, unknown>) ?? {};
    const overdueMs = now.getTime() - new Date(row.due_at as string).getTime();
    const overdueHours = overdueMs / 1000 / 3600;

    let level: 1 | 2 | 3 = 1;
    if (overdueHours >= 72) level = 3;
    else if (overdueHours >= 24) level = 2;

    return {
      id: row.id as string,
      ticket_no: row.ticket_no as string,
      category: row.category as string,
      status: row.status as ComplaintStatus,
      ward_number: ward.ward_number as number,
      ward_name_ta: ward.name_ta as string,
      ward_name_en: ward.name_en as string,
      incharge_name: (ward.incharge_name as string | null) ?? null,
      incharge_phone: (ward.incharge_phone as string | null) ?? null,
      created_at: row.created_at as string,
      due_at: row.due_at as string,
      overdue_hours: Math.round(overdueHours),
      escalation_level: level,
    };
  });

  return { ok: true, data: items };
}

// ─── Reopen complaint (super admin only) ──────────────────────────────────────

export async function reopenComplaint(
  complaintId: string,
  note: string
): Promise<ActionResult<void>> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase, admin } = ctx;

  const { error } = await supabase
    .from("complaints")
    .update({ status: "NEW", closed_at: null, resolved_at: null })
    .eq("id", complaintId)
    .in("status", ["CLOSED", "REJECTED"]);

  if (error) return { ok: false, error: "error" };

  await supabase.from("complaint_updates").insert({
    complaint_id: complaintId,
    actor_id: admin.id,
    action: "reopened",
    note: note.trim() || "Reopened by super admin",
  });

  revalidatePath("/");
  return { ok: true, data: undefined };
}

// ─── Ward management ──────────────────────────────────────────────────────────

export async function listAllWards(): Promise<ActionResult<WardRow[]>> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const { data, error } = await supabase
    .from("wards")
    .select("id, ward_number, name_ta, name_en, district, incharge_name, incharge_phone, active")
    .order("ward_number");

  if (error) return { ok: false, error: "error" };
  return { ok: true, data: data as WardRow[] };
}

export async function createWard(input: {
  ward_number: number;
  name_ta: string;
  name_en: string;
  district: string;
  incharge_name?: string;
  incharge_phone?: string;
}): Promise<ActionResult<void>> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const { error } = await supabase.from("wards").insert({
    ward_number: input.ward_number,
    name_ta: input.name_ta.trim(),
    name_en: input.name_en.trim(),
    district: input.district.trim(),
    incharge_name: input.incharge_name?.trim() || null,
    incharge_phone: input.incharge_phone?.trim() || null,
  });

  if (error) {
    return { ok: false, error: error.code === "23505" ? "wardNumberExists" : "error" };
  }
  revalidatePath("/");
  return { ok: true, data: undefined };
}

export async function updateWard(
  wardId: string,
  updates: {
    name_ta?: string;
    name_en?: string;
    district?: string;
    incharge_name?: string | null;
    incharge_phone?: string | null;
    active?: boolean;
  }
): Promise<ActionResult<void>> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const { error } = await supabase
    .from("wards")
    .update(updates)
    .eq("id", wardId);

  if (error) return { ok: false, error: "error" };
  revalidatePath("/");
  return { ok: true, data: undefined };
}

// ─── Admin user management ────────────────────────────────────────────────────

export async function listAllAdmins(): Promise<ActionResult<AdminUserRow[]>> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const { data, error } = await supabase
    .from("users")
    .select(
      `id, name, role, ward_id, active, created_at, last_login,
       wards(ward_number, name_ta, name_en)`
    )
    .in("role", ["ward_admin", "super_admin"])
    .order("created_at");

  if (error) return { ok: false, error: "error" };

  const rows: AdminUserRow[] = (data ?? []).map((u) => {
    const ward = (u.wards as unknown as Record<string, unknown> | null) ?? null;
    return {
      id: u.id as string,
      name: u.name as string | null,
      role: u.role as string,
      ward_id: u.ward_id as string | null,
      ward_name_ta: ward ? (ward.name_ta as string) : null,
      ward_name_en: ward ? (ward.name_en as string) : null,
      ward_number: ward ? (ward.ward_number as number) : null,
      active: u.active as boolean,
      created_at: u.created_at as string,
      last_login: u.last_login as string | null,
    };
  });

  return { ok: true, data: rows };
}

export async function toggleAdminActive(
  userId: string,
  active: boolean
): Promise<ActionResult<void>> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  // Prevent self-deactivation
  const { data: { user } } = await supabase.auth.getUser();
  if (userId === user?.id) return { ok: false, error: "cannotDeactivateSelf" };

  const { error } = await supabase
    .from("users")
    .update({ active })
    .eq("id", userId);

  if (error) return { ok: false, error: "error" };
  revalidatePath("/");
  return { ok: true, data: undefined };
}

// Note: Creating new auth users requires the Supabase service-role key,
// which must never be exposed to the browser. This action should be called
// only from a server action with the service-role client.
// For the MVP, new admins are created via the Supabase dashboard or a
// server-side script. The public.users row is created automatically by
// the on_auth_user_created trigger, then a super admin updates the role.

export async function promoteToWardAdmin(
  userId: string,
  wardId: string
): Promise<ActionResult<void>> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const { error } = await supabase
    .from("users")
    .update({ role: "ward_admin", ward_id: wardId, active: true })
    .eq("id", userId);

  if (error) return { ok: false, error: "error" };
  revalidatePath("/");
  return { ok: true, data: undefined };
}

// ─── CSV export ───────────────────────────────────────────────────────────────

export async function exportComplaintsCsv(filters?: {
  wardId?: string;
  status?: ComplaintStatus;
  from?: string;
  to?: string;
}): Promise<ActionResult<string>> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  let query = supabase
    .from("complaints")
    .select(
      `ticket_no, category, status, citizen_name, created_at, due_at,
       resolved_at, closed_at, rejection_reason,
       wards(ward_number, name_en)`
    )
    .order("created_at", { ascending: false })
    .limit(5000);

  if (filters?.wardId) query = query.eq("ward_id", filters.wardId);
  if (filters?.status) query = query.eq("status", filters.status);
  if (filters?.from) query = query.gte("created_at", filters.from);
  if (filters?.to) query = query.lte("created_at", filters.to);

  const { data, error } = await query;
  if (error) return { ok: false, error: "error" };

  const headers = [
    "Ticket",
    "Ward",
    "Category",
    "Status",
    "Citizen Name",
    "Filed At",
    "Due At",
    "Resolved At",
    "Closed At",
    "Rejection Reason",
  ];

  const rows = (data ?? []).map((row) => {
    const ward = (row.wards as unknown as Record<string, unknown> | null) ?? {};
    return [
      row.ticket_no,
      ward.ward_number ? `${ward.ward_number} – ${ward.name_en}` : "",
      row.category,
      row.status,
      row.citizen_name,
      row.created_at,
      row.due_at,
      row.resolved_at ?? "",
      row.closed_at ?? "",
      row.rejection_reason ?? "",
    ]
      .map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`)
      .join(",");
  });

  const csv = [headers.join(","), ...rows].join("\n");
  return { ok: true, data: csv };
}
