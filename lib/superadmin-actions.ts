"use server";

import "server-only";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { hasServerSupabase } from "@/lib/config";
import { requireStaff, signInStaff, signOutStaff } from "@/lib/auth";
import {
  hydrateSupabaseComplaintDetail,
  type ComplaintDetail,
} from "@/lib/complaint-detail";
import { normalizePhone, wardUpsertSchema } from "@/lib/validation";
import type { ComplaintStatus } from "@/lib/constants";
import type { ActionResult } from "@/lib/actions";
import type { CategoryCount } from "@/lib/admin-actions";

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
  email: string | null;
  role: string;
  ward_id: string | null;
  ward_name_ta: string | null;
  ward_name_en: string | null;
  ward_number: number | null;
  zone_id: string | null;
  zone_name_ta: string | null;
  zone_name_en: string | null;
  active: boolean;
  created_at: string;
  last_login: string | null;
}

export interface ZoneRow {
  id: string;
  name_ta: string;
  name_en: string;
  incharge_name: string | null;
  incharge_phone: string | null;
  active: boolean;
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
  byCategory: CategoryCount[];
}

export interface SuperComplaintListItem {
  id: string;
  ticket_no: string;
  category: string;
  status: ComplaintStatus;
  citizen_name: string;
  created_at: string;
  due_at: string;
  overdue: boolean;
  ward_id: string;
  ward_number: number;
  ward_name_ta: string;
  ward_name_en: string;
}

// ─── Auth helper ──────────────────────────────────────────────────────────────

async function requireSuperAdmin() {
  if (!hasServerSupabase()) return null;
  const session = await requireStaff(["super_admin"]);
  if (!session) return null;
  const supabase = await createClient();
  return { supabase, admin: session };
}

export async function superAdminSignIn(
  email: string,
  password: string
): Promise<ActionResult<void>> {
  const result = await signInStaff(email, password);
  if (!result.ok) {
    return {
      ok: false,
      error:
        result.error === "notStaff"
          ? "unauthorized"
          : result.error === "rateLimited"
            ? "rateLimited"
            : result.error === "serviceUnavailable"
              ? "serviceUnavailable"
            : "invalidCredentials",
    };
  }
  if (result.role !== "super_admin") {
    await signOutStaff();
    return { ok: false, error: "unauthorized" };
  }
  return { ok: true, data: undefined };
}

export async function superAdminSignOut(): Promise<ActionResult<void>> {
  await signOutStaff();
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
    .select("status, category, due_at, resolved_at, closed_at, created_at")
    .is("archived_at", null)
    .eq("is_spam", false);

  if (error) return { ok: false, error: "error" };
  const rows = data ?? [];
  const categoryCounts = new Map<string, number>();

  let open = 0,
    overdue = 0,
    resolvedToday = 0,
    resolvedWithTime = 0,
    totalResolutionMs = 0;

  for (const r of rows) {
    if (r.category) {
      categoryCounts.set(
        r.category as string,
        (categoryCounts.get(r.category as string) ?? 0) + 1
      );
    }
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
      byCategory: [...categoryCounts.entries()]
        .map(([category, count]) => ({ category, count }))
        .sort((a, b) => b.count - a.count),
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
    .select("ward_id, status, due_at, resolved_at, created_at")
    .is("archived_at", null)
    .eq("is_spam", false);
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
    .is("archived_at", null)
    .eq("is_spam", false)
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

// ─── Complaint detail & reopen (super admin only) ─────────────────────────────

export async function getSuperAdminComplaintDetail(
  complaintId: string
): Promise<ActionResult<ComplaintDetail>> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const { data: complaint, error: cErr } = await supabase
    .from("complaints")
    .select("*")
    .eq("id", complaintId)
    .single();

  if (cErr || !complaint) return { ok: false, error: "notFound" };

  return {
    ok: true,
    data: await hydrateSupabaseComplaintDetail(
      supabase,
      complaint as Record<string, unknown>
    ),
  };
}

export async function reopenComplaint(
  complaintId: string,
  note: string
): Promise<ActionResult<void>> {
  if (typeof complaintId !== "string" || !complaintId.trim()) {
    return { ok: false, error: "error" };
  }
  const safeNote = typeof note === "string" ? note.trim().slice(0, 1000) : "";
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase, admin } = ctx;

  const { error } = await supabase
    .from("complaints")
    .update({ status: "NEW", closed_at: null, resolved_at: null })
    .eq("id", complaintId)
    .in("status", ["CLOSED", "REJECTED"]);

  if (error) return { ok: false, error: "error" };

  const { error: timelineErr } = await supabase.from("complaint_updates").insert({
    complaint_id: complaintId,
    actor_id: admin.id,
    action: "reopened",
    note: safeNote || "Reopened by super admin",
  });
  if (timelineErr) return { ok: false, error: "error" };

  revalidatePath("/", "layout");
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
  const normalizedPhone = input.incharge_phone?.trim()
    ? normalizePhone(input.incharge_phone)
    : null;
  if (input.incharge_phone?.trim() && !normalizedPhone) {
    return { ok: false, error: "phoneInvalid" };
  }

  const parsed = wardUpsertSchema.safeParse({
    ward_number: input.ward_number,
    name_ta: input.name_ta,
    name_en: input.name_en,
    district: input.district,
    incharge_name: input.incharge_name?.trim() || null,
    incharge_phone: normalizedPhone,
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "error" };
  }

  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const { error } = await supabase.from("wards").insert({
    ward_number: parsed.data.ward_number,
    name_ta: parsed.data.name_ta,
    name_en: parsed.data.name_en,
    district: parsed.data.district,
    incharge_name: parsed.data.incharge_name ?? null,
    incharge_phone: parsed.data.incharge_phone ?? null,
  });

  if (error) {
    return { ok: false, error: error.code === "23505" ? "wardNumberExists" : "error" };
  }
  revalidatePath("/", "layout");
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
  const cleanUpdates: Record<string, unknown> = {};
  if (updates.name_ta !== undefined) {
    const val = updates.name_ta.trim();
    if (!val) return { ok: false, error: "nameRequired" };
    cleanUpdates.name_ta = val;
  }
  if (updates.name_en !== undefined) {
    const val = updates.name_en.trim();
    if (!val) return { ok: false, error: "nameRequired" };
    cleanUpdates.name_en = val;
  }
  if (updates.district !== undefined) {
    const val = updates.district.trim();
    if (!val) return { ok: false, error: "districtRequired" };
    cleanUpdates.district = val;
  }
  if (updates.incharge_name !== undefined) {
    cleanUpdates.incharge_name = updates.incharge_name?.trim() || null;
  }
  if (updates.incharge_phone !== undefined) {
    const raw = updates.incharge_phone?.trim() ?? "";
    if (raw) {
      const normalized = normalizePhone(raw);
      if (!normalized) return { ok: false, error: "phoneInvalid" };
      cleanUpdates.incharge_phone = normalized;
    } else {
      cleanUpdates.incharge_phone = null;
    }
  }
  if (updates.active !== undefined) {
    cleanUpdates.active = updates.active;
  }

  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const { error } = await supabase
    .from("wards")
    .update(cleanUpdates)
    .eq("id", wardId);

  if (error) return { ok: false, error: "error" };
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

// ─── Admin user management ────────────────────────────────────────────────────

export type AdminRoleFilter =
  | "public"
  | "ward_admin"
  | "zonal_admin"
  | "super_admin";

export async function listAdminsByRole(
  role: AdminRoleFilter
): Promise<ActionResult<AdminUserRow[]>> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const { data, error } = await supabase
    .from("users")
    .select(
      `id, name, email, role, ward_id, zone_id, active, created_at, last_login,
       wards(ward_number, name_ta, name_en),
       zones(name_ta, name_en)`
    )
    .eq("role", role)
    .order("created_at");

  if (error) return { ok: false, error: "error" };

  const rows: AdminUserRow[] = (data ?? []).map((u) => {
    const ward = (u.wards as unknown as Record<string, unknown> | null) ?? null;
    const zone = (u.zones as unknown as Record<string, unknown> | null) ?? null;
    return {
      id: u.id as string,
      name: u.name as string | null,
      email: u.email as string | null,
      role: u.role as string,
      ward_id: u.ward_id as string | null,
      ward_name_ta: ward ? (ward.name_ta as string) : null,
      ward_name_en: ward ? (ward.name_en as string) : null,
      ward_number: ward ? (ward.ward_number as number) : null,
      zone_id: u.zone_id as string | null,
      zone_name_ta: zone ? (zone.name_ta as string) : null,
      zone_name_en: zone ? (zone.name_en as string) : null,
      active: u.active as boolean,
      created_at: u.created_at as string,
      last_login: u.last_login as string | null,
    };
  });

  return { ok: true, data: rows };
}

export async function listUnassignedUsers(): Promise<
  ActionResult<AdminUserRow[]>
> {
  return listAdminsByRole("public");
}

export async function listAllZones(): Promise<ActionResult<ZoneRow[]>> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const { data, error } = await supabase
    .from("zones")
    .select("id, name_ta, name_en, incharge_name, incharge_phone, active")
    .order("name_en");

  if (error) return { ok: false, error: "error" };
  return { ok: true, data: data as ZoneRow[] };
}

// ─── Admin analytics ──────────────────────────────────────────────────────────

interface ComplaintMetricRow {
  status: string;
  due_at: string;
  created_at: string;
  resolved_at: string | null;
  closed_at: string | null;
}

interface ComplaintMetrics {
  total: number;
  open: number;
  resolved: number;
  overdue: number;
  resolutionRate: number;
  avgResolutionHours: number | null;
}

export interface WardAdminAnalyticsRow extends ComplaintMetrics {
  id: string;
  name: string | null;
  email: string | null;
  ward_id: string | null;
  ward_number: number | null;
  ward_name_ta: string | null;
  ward_name_en: string | null;
  active: boolean;
  last_login: string | null;
}

export interface ZonalAdminAnalyticsRow extends ComplaintMetrics {
  id: string;
  name: string | null;
  email: string | null;
  zone_id: string | null;
  zone_name_ta: string | null;
  zone_name_en: string | null;
  active: boolean;
  last_login: string | null;
  wardCount: number;
}

function summarizeComplaints(
  rows: ComplaintMetricRow[],
  now: Date
): ComplaintMetrics {
  const nowIso = now.toISOString();
  let open = 0;
  let resolved = 0;
  let overdue = 0;
  let durationSum = 0;
  let durationCount = 0;

  for (const row of rows) {
    if (
      row.status === "NEW" ||
      row.status === "ASSIGNED" ||
      row.status === "IN_PROGRESS"
    ) {
      open++;
      if (row.due_at < nowIso) overdue++;
    } else if (row.status === "RESOLVED" || row.status === "CLOSED") {
      resolved++;
      const finished = row.resolved_at ?? row.closed_at;
      if (finished) {
        const hours =
          (new Date(finished).getTime() - new Date(row.created_at).getTime()) /
          3_600_000;
        if (Number.isFinite(hours) && hours >= 0) {
          durationSum += hours;
          durationCount++;
        }
      }
    }
  }

  return {
    total: rows.length,
    open,
    resolved,
    overdue,
    resolutionRate: rows.length
      ? Math.round((resolved / rows.length) * 100)
      : 0,
    avgResolutionHours: durationCount
      ? Math.round((durationSum / durationCount) * 10) / 10
      : null,
  };
}

export async function getWardAdminAnalytics(): Promise<
  ActionResult<WardAdminAnalyticsRow[]>
> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const [adminsRes, complaintsRes] = await Promise.all([
    supabase
      .from("users")
      .select(
        `id, name, email, ward_id, active, last_login,
         wards(ward_number, name_ta, name_en)`
      )
      .eq("role", "ward_admin"),
    supabase
      .from("complaints")
      .select("ward_id, status, created_at, due_at, resolved_at, closed_at")
      .is("archived_at", null)
      .eq("is_spam", false),
  ]);

  if (adminsRes.error || complaintsRes.error) {
    return { ok: false, error: "error" };
  }

  const byWard = new Map<string, ComplaintMetricRow[]>();
  for (const row of (complaintsRes.data ?? []) as Array<
    ComplaintMetricRow & { ward_id: string }
  >) {
    const list = byWard.get(row.ward_id) ?? [];
    list.push(row);
    byWard.set(row.ward_id, list);
  }

  const now = new Date();
  const rows: WardAdminAnalyticsRow[] = (adminsRes.data ?? [])
    .map((u) => {
      const ward =
        (u.wards as unknown as Record<string, unknown> | null) ?? null;
      return {
        id: u.id as string,
        name: u.name as string | null,
        email: u.email as string | null,
        ward_id: u.ward_id as string | null,
        ward_number: ward ? (ward.ward_number as number) : null,
        ward_name_ta: ward ? (ward.name_ta as string) : null,
        ward_name_en: ward ? (ward.name_en as string) : null,
        active: u.active as boolean,
        last_login: u.last_login as string | null,
        ...summarizeComplaints(
          byWard.get(u.ward_id as string) ?? [],
          now
        ),
      };
    })
    .sort((a, b) => (a.ward_number ?? 0) - (b.ward_number ?? 0));

  return { ok: true, data: rows };
}

export async function getZonalAdminAnalytics(): Promise<
  ActionResult<ZonalAdminAnalyticsRow[]>
> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const [adminsRes, wardsRes, complaintsRes] = await Promise.all([
    supabase
      .from("users")
      .select(
        `id, name, email, zone_id, active, last_login,
         zones(name_ta, name_en)`
      )
      .eq("role", "zonal_admin"),
    supabase.from("wards").select("id, zone_id"),
    supabase
      .from("complaints")
      .select("ward_id, status, created_at, due_at, resolved_at, closed_at")
      .is("archived_at", null)
      .eq("is_spam", false),
  ]);

  if (adminsRes.error || wardsRes.error || complaintsRes.error) {
    return { ok: false, error: "error" };
  }

  const zoneByWard = new Map<string, string>();
  const wardsByZone = new Map<string, string[]>();
  for (const ward of wardsRes.data ?? []) {
    if (!ward.zone_id) continue;
    zoneByWard.set(ward.id as string, ward.zone_id as string);
    const list = wardsByZone.get(ward.zone_id as string) ?? [];
    list.push(ward.id as string);
    wardsByZone.set(ward.zone_id as string, list);
  }

  const byZone = new Map<string, ComplaintMetricRow[]>();
  for (const row of (complaintsRes.data ?? []) as Array<
    ComplaintMetricRow & { ward_id: string }
  >) {
    const zoneId = zoneByWard.get(row.ward_id);
    if (!zoneId) continue;
    const list = byZone.get(zoneId) ?? [];
    list.push(row);
    byZone.set(zoneId, list);
  }

  const now = new Date();
  const rows: ZonalAdminAnalyticsRow[] = (adminsRes.data ?? [])
    .map((u) => {
      const zone =
        (u.zones as unknown as Record<string, unknown> | null) ?? null;
      const zoneId = u.zone_id as string | null;
      return {
        id: u.id as string,
        name: u.name as string | null,
        email: u.email as string | null,
        zone_id: zoneId,
        zone_name_ta: zone ? (zone.name_ta as string) : null,
        zone_name_en: zone ? (zone.name_en as string) : null,
        active: u.active as boolean,
        last_login: u.last_login as string | null,
        wardCount: zoneId ? (wardsByZone.get(zoneId)?.length ?? 0) : 0,
        ...summarizeComplaints(
          zoneId ? (byZone.get(zoneId) ?? []) : [],
          now
        ),
      };
    })
    .sort((a, b) =>
      (a.zone_name_en ?? "").localeCompare(b.zone_name_en ?? "")
    );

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
  revalidatePath("/", "layout");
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
    .update({ role: "ward_admin", ward_id: wardId, zone_id: null, active: true })
    .eq("id", userId);

  if (error) return { ok: false, error: "error" };
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function promoteToZonalAdmin(
  userId: string,
  zoneId: string
): Promise<ActionResult<void>> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const { error } = await supabase
    .from("users")
    .update({ role: "zonal_admin", zone_id: zoneId, ward_id: null, active: true })
    .eq("id", userId);

  if (error) return { ok: false, error: "error" };
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

export async function promoteToSuperAdmin(
  userId: string
): Promise<ActionResult<void>> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const { error } = await supabase
    .from("users")
    .update({ role: "super_admin", zone_id: null, ward_id: null, active: true })
    .eq("id", userId);

  if (error) return { ok: false, error: "error" };
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

// ─── CSV export ───────────────────────────────────────────────────────────────

function safeCsvCell(value: string | number | null | undefined): string {
  const raw = String(value ?? "");
  const normalized = /^[=+\-@\t\r\n]/.test(raw) ? `'${raw}` : raw;
  return `"${normalized.replace(/"/g, '""')}"`;
}

export async function exportComplaintsCsv(filters?: {
  wardId?: string;
  status?: ComplaintStatus;
  from?: string;
  to?: string;
}): Promise<ActionResult<string>> {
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

  const toCsvLine = (cells: Array<string | number | null | undefined>) =>
    cells.map((v) => safeCsvCell(v)).join(",");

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
    .is("archived_at", null)
    .eq("is_spam", false)
    .order("created_at", { ascending: false })
    .limit(5000);

  if (filters?.wardId) query = query.eq("ward_id", filters.wardId);
  if (filters?.status) query = query.eq("status", filters.status);
  if (filters?.from) query = query.gte("created_at", filters.from);
  if (filters?.to) query = query.lte("created_at", filters.to);

  const { data, error } = await query;
  if (error) return { ok: false, error: "error" };

  const rows = (data ?? []).map((row) => {
    const ward = (row.wards as unknown as Record<string, unknown> | null) ?? {};
    return toCsvLine([
      row.ticket_no as string,
      ward.ward_number ? `${ward.ward_number} – ${ward.name_en}` : "",
      row.category as string,
      row.status as string,
      row.citizen_name as string,
      row.created_at as string,
      row.due_at as string,
      (row.resolved_at as string | null) ?? "",
      (row.closed_at as string | null) ?? "",
      (row.rejection_reason as string | null) ?? "",
    ]);
  });

  const csv = [headers.join(","), ...rows].join("\n");
  return { ok: true, data: csv };
}

// ─── All-complaints list (super admin) ────────────────────────────────────────

const COMPLAINTS_PAGE_SIZE = 20;

export async function listAllComplaints(filters?: {
  status?: ComplaintStatus | "ALL";
  wardId?: string;
  category?: string;
  q?: string;
  page?: number;
}): Promise<
  ActionResult<{ items: SuperComplaintListItem[]; totalPages: number }>
> {
  const ctx = await requireSuperAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase } = ctx;

  const page = Math.max(1, filters?.page ?? 1);
  const status = filters?.status ?? "ALL";
  const wardId = filters?.wardId?.trim() || undefined;
  const category = filters?.category?.trim() || undefined;
  const q = filters?.q?.trim() || undefined;

  const from = (page - 1) * COMPLAINTS_PAGE_SIZE;
  const to = from + COMPLAINTS_PAGE_SIZE - 1;

  let query = supabase
    .from("complaints")
    .select(
      "id, ticket_no, category, status, citizen_name, created_at, due_at, ward_id, wards(ward_number, name_ta, name_en)",
      { count: "exact" }
    )
    .is("archived_at", null)
    .eq("is_spam", false)
    .order("created_at", { ascending: false })
    .range(from, to);

  if (status !== "ALL") query = query.eq("status", status);
  if (wardId) query = query.eq("ward_id", wardId);
  if (category) query = query.eq("category", category);
  if (q) {
    const safe = q.replace(/[%,()]/g, " ").trim();
    if (safe) {
      query = query.or(
        `ticket_no.ilike.%${safe}%,citizen_name.ilike.%${safe}%`
      );
    }
  }

  const { data, error, count } = await query;
  if (error) return { ok: false, error: "error" };

  const now = new Date().toISOString();
  const items: SuperComplaintListItem[] = (data ?? []).map((row) => {
    const ward = (row.wards as unknown as Record<string, unknown> | null) ?? {};
    const rowStatus = row.status as ComplaintStatus;
    return {
      id: row.id as string,
      ticket_no: row.ticket_no as string,
      category: row.category as string,
      status: rowStatus,
      citizen_name: row.citizen_name as string,
      created_at: row.created_at as string,
      due_at: row.due_at as string,
      overdue:
        ["NEW", "ASSIGNED", "IN_PROGRESS"].includes(rowStatus) &&
        (row.due_at as string) < now,
      ward_id: row.ward_id as string,
      ward_number: (ward.ward_number as number) ?? 0,
      ward_name_ta: (ward.name_ta as string) ?? "",
      ward_name_en: (ward.name_en as string) ?? "",
    };
  });

  return {
    ok: true,
    data: {
      items,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / COMPLAINTS_PAGE_SIZE)),
    },
  };
}
