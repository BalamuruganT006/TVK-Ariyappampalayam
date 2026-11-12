"use server";

import "server-only";
import { createClient } from "@/lib/supabase/server";
import { hasSupabase, isDevMode } from "@/lib/config";
import { requireStaff } from "@/lib/auth";
import {
  devComplaintById,
  devComplaintsForZone,
  devPhotosFor,
  devStaffById,
  devUpdatesFor,
  devWardById,
  devWardsForZone,
  devZoneById,
} from "@/lib/dev-store";
import type { ComplaintStatus } from "@/lib/constants";
import type { ActionResult } from "@/lib/actions";
import type { StaffSession } from "@/lib/types";
import type { ComplaintDetail } from "@/lib/admin-actions";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface ZonalStats {
  total: number;
  newCount: number;
  assignedCount: number;
  inProgressCount: number;
  resolvedCount: number;
  closedCount: number;
  rejectedCount: number;
  overdueCount: number;
  resolvedToday: number;
}

export interface ZonalComplaintListItem {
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

export interface ZonalWardStat {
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

export interface ZonalEscalation {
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

const PAGE_SIZE = 20;

type SupabaseServer = Awaited<ReturnType<typeof createClient>>;

// ─── Helpers ─────────────────────────────────────────────────────────────────

async function requireZonal(): Promise<StaffSession | null> {
  return requireStaff(["zonal_admin"]);
}

function emptyStats(): ZonalStats {
  return {
    total: 0,
    newCount: 0,
    assignedCount: 0,
    inProgressCount: 0,
    resolvedCount: 0,
    closedCount: 0,
    rejectedCount: 0,
    overdueCount: 0,
    resolvedToday: 0,
  };
}

function summarize(
  rows: Array<{ status: string; due_at: string; resolved_at: string | null }>
): ZonalStats {
  const now = new Date().toISOString();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const stats = emptyStats();
  stats.total = rows.length;

  for (const row of rows) {
    switch (row.status) {
      case "NEW":
        stats.newCount++;
        break;
      case "ASSIGNED":
        stats.assignedCount++;
        break;
      case "IN_PROGRESS":
        stats.inProgressCount++;
        break;
      case "RESOLVED":
        stats.resolvedCount++;
        break;
      case "CLOSED":
        stats.closedCount++;
        break;
      case "REJECTED":
        stats.rejectedCount++;
        break;
    }
    const isOpen = ["NEW", "ASSIGNED", "IN_PROGRESS"].includes(row.status);
    if (isOpen && row.due_at < now) stats.overdueCount++;
    if (
      row.status === "RESOLVED" &&
      row.resolved_at &&
      row.resolved_at >= todayStart.toISOString()
    ) {
      stats.resolvedToday++;
    }
  }

  return stats;
}

async function zoneWardIds(
  supabase: SupabaseServer,
  zoneId: string
): Promise<string[]> {
  const { data } = await supabase
    .from("wards")
    .select("id")
    .eq("zone_id", zoneId);
  return (data ?? []).map((ward) => ward.id as string);
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export async function getZoneDashboardStats(): Promise<ActionResult<ZonalStats>> {
  const session = await requireZonal();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!session.zone_id) return { ok: false, error: "noZone" };

  if (isDevMode()) {
    return {
      ok: true,
      data: summarize(devComplaintsForZone(session.zone_id)),
    };
  }

  if (!hasSupabase()) return { ok: false, error: "error" };

  const supabase = await createClient();
  const wardIds = await zoneWardIds(supabase, session.zone_id);
  if (wardIds.length === 0) return { ok: true, data: emptyStats() };

  const { data, error } = await supabase
    .from("complaints")
    .select("status, due_at, resolved_at")
    .in("ward_id", wardIds);

  if (error) return { ok: false, error: "error" };
  return { ok: true, data: summarize(data ?? []) };
}

// ─── Complaint list ───────────────────────────────────────────────────────────

export async function listZoneComplaints(filters?: {
  status?: ComplaintStatus | "ALL";
  wardId?: string;
  category?: string;
  q?: string;
  page?: number;
}): Promise<
  ActionResult<{ items: ZonalComplaintListItem[]; totalPages: number }>
> {
  const session = await requireZonal();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!session.zone_id) return { ok: false, error: "noZone" };

  const page = Math.max(1, filters?.page ?? 1);
  const status = filters?.status ?? "ALL";
  const wardId = filters?.wardId?.trim() || undefined;
  const category = filters?.category?.trim() || undefined;
  const q = filters?.q?.trim() || undefined;

  if (isDevMode()) {
    const now = new Date().toISOString();
    let rows = devComplaintsForZone(session.zone_id);

    if (wardId) rows = rows.filter((row) => row.ward_id === wardId);
    if (status !== "ALL") rows = rows.filter((row) => row.status === status);
    if (category) rows = rows.filter((row) => row.category === category);
    if (q) {
      const needle = q.toLowerCase();
      rows = rows.filter(
        (row) =>
          row.ticket_no.toLowerCase().includes(needle) ||
          row.citizen_name.toLowerCase().includes(needle)
      );
    }

    rows = [...rows].sort((a, b) => a.due_at.localeCompare(b.due_at));

    const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
    const from = (page - 1) * PAGE_SIZE;
    const items = rows.slice(from, from + PAGE_SIZE).map((row) => {
      const ward = devWardById(row.ward_id);
      return {
        id: row.id,
        ticket_no: row.ticket_no,
        category: row.category,
        status: row.status,
        citizen_name: row.citizen_name,
        created_at: row.created_at,
        due_at: row.due_at,
        overdue:
          ["NEW", "ASSIGNED", "IN_PROGRESS"].includes(row.status) &&
          row.due_at < now,
        ward_id: row.ward_id,
        ward_number: ward?.ward_number ?? 0,
        ward_name_ta: ward?.name_ta ?? "",
        ward_name_en: ward?.name_en ?? "",
      };
    });

    return { ok: true, data: { items, totalPages } };
  }

  if (!hasSupabase()) return { ok: false, error: "error" };

  const supabase = await createClient();
  const wardIds = await zoneWardIds(supabase, session.zone_id);
  if (wardIds.length === 0) {
    return { ok: true, data: { items: [], totalPages: 1 } };
  }

  const scopedWardIds =
    wardId && wardIds.includes(wardId) ? [wardId] : wardIds;
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query = supabase
    .from("complaints")
    .select(
      "id, ticket_no, category, status, citizen_name, created_at, due_at, ward_id, wards(ward_number, name_ta, name_en)",
      { count: "exact" }
    )
    .in("ward_id", scopedWardIds)
    .order("due_at", { ascending: true })
    .range(from, to);

  if (status !== "ALL") query = query.eq("status", status);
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
  const items: ZonalComplaintListItem[] = (data ?? []).map((row) => {
    const ward =
      (row.wards as unknown as Record<string, unknown> | null) ?? null;
    return {
      id: row.id as string,
      ticket_no: row.ticket_no as string,
      category: row.category as string,
      status: row.status as ComplaintStatus,
      citizen_name: row.citizen_name as string,
      created_at: row.created_at as string,
      due_at: row.due_at as string,
      overdue:
        ["NEW", "ASSIGNED", "IN_PROGRESS"].includes(row.status as string) &&
        (row.due_at as string) < now,
      ward_id: row.ward_id as string,
      ward_number: ward ? (ward.ward_number as number) : 0,
      ward_name_ta: ward ? (ward.name_ta as string) : "",
      ward_name_en: ward ? (ward.name_en as string) : "",
    };
  });

  return {
    ok: true,
    data: {
      items,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE)),
    },
  };
}

// ─── Ward breakdown ───────────────────────────────────────────────────────────

export async function getZoneWardStats(): Promise<
  ActionResult<ZonalWardStat[]>
> {
  const session = await requireZonal();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!session.zone_id) return { ok: false, error: "noZone" };

  if (isDevMode()) {
    const complaints = devComplaintsForZone(session.zone_id);
    const now = Date.now();
    const stats: ZonalWardStat[] = devWardsForZone(session.zone_id)
      .filter((ward) => ward.active)
      .map((ward) => {
        const wardComplaints = complaints.filter(
          (complaint) => complaint.ward_id === ward.id
        );
        let overdueCount = 0;
        let resolvedWithTime = 0;
        let totalMs = 0;
        for (const complaint of wardComplaints) {
          const isOpen = ["NEW", "ASSIGNED", "IN_PROGRESS"].includes(
            complaint.status
          );
          if (isOpen && new Date(complaint.due_at).getTime() < now) {
            overdueCount++;
          }
          if (
            (complaint.status === "RESOLVED" ||
              complaint.status === "CLOSED") &&
            complaint.resolved_at
          ) {
            totalMs +=
              new Date(complaint.resolved_at).getTime() -
              new Date(complaint.created_at).getTime();
            resolvedWithTime++;
          }
        }
        return {
          ward_id: ward.id,
          ward_number: ward.ward_number,
          name_ta: ward.name_ta,
          name_en: ward.name_en,
          incharge_name: ward.incharge_name,
          incharge_phone: ward.incharge_phone,
          total: wardComplaints.length,
          newCount: wardComplaints.filter((c) => c.status === "NEW").length,
          inProgressCount: wardComplaints.filter((c) =>
            ["ASSIGNED", "IN_PROGRESS"].includes(c.status)
          ).length,
          overdueCount,
          resolvedCount: wardComplaints.filter(
            (c) => c.status === "RESOLVED"
          ).length,
          closedCount: wardComplaints.filter((c) => c.status === "CLOSED")
            .length,
          avgResolutionHours:
            resolvedWithTime > 0
              ? Math.round(totalMs / resolvedWithTime / 1000 / 3600)
              : null,
        };
      })
      .sort((a, b) => a.ward_number - b.ward_number);

    return { ok: true, data: stats };
  }

  if (!hasSupabase()) return { ok: false, error: "error" };

  const supabase = await createClient();
  const { data: wards, error: wErr } = await supabase
    .from("wards")
    .select("id, ward_number, name_ta, name_en, incharge_name, incharge_phone")
    .eq("zone_id", session.zone_id)
    .eq("active", true)
    .order("ward_number");
  if (wErr) return { ok: false, error: "error" };

  const wardIds = (wards ?? []).map((ward) => ward.id as string);
  let complaints: Array<Record<string, unknown>> = [];
  if (wardIds.length > 0) {
    const { data } = await supabase
      .from("complaints")
      .select("ward_id, status, due_at, resolved_at, created_at")
      .in("ward_id", wardIds);
    complaints = data ?? [];
  }

  const now = new Date().toISOString();
  const stats: ZonalWardStat[] = (wards ?? []).map((ward) => {
    const wardComplaints = complaints.filter((c) => c.ward_id === ward.id);
    let overdueCount = 0;
    let resolvedWithTime = 0;
    let totalMs = 0;
    for (const complaint of wardComplaints) {
      const isOpen = ["NEW", "ASSIGNED", "IN_PROGRESS"].includes(
        complaint.status as string
      );
      if (isOpen && (complaint.due_at as string) < now) overdueCount++;
      if (
        (complaint.status === "RESOLVED" ||
          complaint.status === "CLOSED") &&
        complaint.resolved_at
      ) {
        totalMs +=
          new Date(complaint.resolved_at as string).getTime() -
          new Date(complaint.created_at as string).getTime();
        resolvedWithTime++;
      }
    }
    return {
      ward_id: ward.id as string,
      ward_number: ward.ward_number as number,
      name_ta: ward.name_ta as string,
      name_en: ward.name_en as string,
      incharge_name: (ward.incharge_name as string | null) ?? null,
      incharge_phone: (ward.incharge_phone as string | null) ?? null,
      total: wardComplaints.length,
      newCount: wardComplaints.filter((c) => c.status === "NEW").length,
      inProgressCount: wardComplaints.filter((c) =>
        ["ASSIGNED", "IN_PROGRESS"].includes(c.status as string)
      ).length,
      overdueCount,
      resolvedCount: wardComplaints.filter((c) => c.status === "RESOLVED")
        .length,
      closedCount: wardComplaints.filter((c) => c.status === "CLOSED").length,
      avgResolutionHours:
        resolvedWithTime > 0
          ? Math.round(totalMs / resolvedWithTime / 1000 / 3600)
          : null,
    };
  });

  return { ok: true, data: stats };
}

// ─── Escalations ──────────────────────────────────────────────────────────────

export async function getZoneEscalations(): Promise<
  ActionResult<ZonalEscalation[]>
> {
  const session = await requireZonal();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!session.zone_id) return { ok: false, error: "noZone" };

  if (isDevMode()) {
    const now = Date.now();
    const items: ZonalEscalation[] = devComplaintsForZone(session.zone_id)
      .filter(
        (complaint) =>
          ["NEW", "ASSIGNED", "IN_PROGRESS"].includes(complaint.status) &&
          new Date(complaint.due_at).getTime() < now
      )
      .map((complaint) => {
        const ward = devWardById(complaint.ward_id);
        const overdueHours =
          (now - new Date(complaint.due_at).getTime()) / 3_600_000;
        const level: 1 | 2 | 3 =
          overdueHours >= 72 ? 3 : overdueHours >= 24 ? 2 : 1;
        return {
          id: complaint.id,
          ticket_no: complaint.ticket_no,
          category: complaint.category,
          status: complaint.status,
          ward_number: ward?.ward_number ?? 0,
          ward_name_ta: ward?.name_ta ?? "",
          ward_name_en: ward?.name_en ?? "",
          incharge_name: ward?.incharge_name ?? null,
          incharge_phone: ward?.incharge_phone ?? null,
          created_at: complaint.created_at,
          due_at: complaint.due_at,
          overdue_hours: Math.round(overdueHours),
          escalation_level: level,
        };
      })
      .sort((a, b) => b.overdue_hours - a.overdue_hours);

    return { ok: true, data: items };
  }

  if (!hasSupabase()) return { ok: false, error: "error" };

  const supabase = await createClient();
  const wardIds = await zoneWardIds(supabase, session.zone_id);
  if (wardIds.length === 0) return { ok: true, data: [] };

  const now = new Date();
  const { data, error } = await supabase
    .from("complaints")
    .select(
      `id, ticket_no, category, status, due_at, created_at,
       wards(ward_number, name_ta, name_en, incharge_name, incharge_phone)`
    )
    .in("ward_id", wardIds)
    .in("status", ["NEW", "ASSIGNED", "IN_PROGRESS"])
    .lt("due_at", now.toISOString())
    .order("due_at", { ascending: true });

  if (error) return { ok: false, error: "error" };

  const items: ZonalEscalation[] = (data ?? []).map((row) => {
    const ward =
      (row.wards as unknown as Record<string, unknown> | null) ?? {};
    const overdueHours =
      (now.getTime() - new Date(row.due_at as string).getTime()) /
      1000 /
      3600;
    const level: 1 | 2 | 3 =
      overdueHours >= 72 ? 3 : overdueHours >= 24 ? 2 : 1;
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

// ─── Complaint detail ─────────────────────────────────────────────────────────

function buildDevDetail(
  complaint: NonNullable<ReturnType<typeof devComplaintById>>
): ComplaintDetail {
  const ward = devWardById(complaint.ward_id);
  const zone = ward?.zone_id ? devZoneById(ward.zone_id) : null;
  const photos = devPhotosFor(complaint.id);
  const updates = devUpdatesFor(complaint.id);
  const assignedTo = complaint.assigned_to
    ? devStaffById(complaint.assigned_to)
    : null;

  return {
    id: complaint.id,
    ticket_no: complaint.ticket_no,
    ward_id: complaint.ward_id,
    category: complaint.category,
    description: complaint.description,
    citizen_name: complaint.citizen_name,
    citizen_phone: complaint.citizen_phone,
    lat: complaint.lat,
    lng: complaint.lng,
    address_text: complaint.address_text,
    status: complaint.status,
    priority: complaint.priority,
    created_at: complaint.created_at,
    due_at: complaint.due_at,
    resolved_at: complaint.resolved_at,
    closed_at: complaint.closed_at,
    rejection_reason: complaint.rejection_reason,
    assigned_to: complaint.assigned_to,
    assigned_to_name: assignedTo?.name ?? null,
    ward_number: ward?.ward_number ?? 0,
    ward_name_ta: ward?.name_ta ?? "",
    ward_name_en: ward?.name_en ?? "",
    secretary_name: ward?.incharge_name ?? null,
    secretary_phone: ward?.incharge_phone ?? null,
    secretary2_name: ward?.secretary2_name ?? null,
    secretary2_phone: ward?.secretary2_phone ?? null,
    zone_name_ta: zone?.name_ta ?? null,
    zone_name_en: zone?.name_en ?? null,
    zone_incharge_name: zone?.incharge_name ?? null,
    zone_incharge_phone: zone?.incharge_phone ?? null,
    photos: photos.map((photo) => ({
      id: photo.id,
      url: photo.url,
      kind: photo.kind,
      created_at: photo.created_at,
    })),
    updates: updates.map((update) => ({
      id: update.id,
      action: update.action,
      note: update.note,
      created_at: update.created_at,
      actor_name: update.actor_id
        ? (devStaffById(update.actor_id)?.name ?? null)
        : null,
    })),
  };
}

export async function getZonalComplaintDetail(
  complaintId: string
): Promise<ActionResult<ComplaintDetail>> {
  const session = await requireZonal();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!session.zone_id) return { ok: false, error: "noZone" };

  if (isDevMode()) {
    const complaint = devComplaintById(complaintId);
    const wardIds = devWardsForZone(session.zone_id).map((ward) => ward.id);
    if (!complaint || !wardIds.includes(complaint.ward_id)) {
      return { ok: false, error: "notFound" };
    }
    return { ok: true, data: buildDevDetail(complaint) };
  }

  if (!hasSupabase()) return { ok: false, error: "error" };

  const supabase = await createClient();
  const wardIds = await zoneWardIds(supabase, session.zone_id);
  if (wardIds.length === 0) return { ok: false, error: "notFound" };

  const { data: complaint, error: cErr } = await supabase
    .from("complaints")
    .select("*")
    .eq("id", complaintId)
    .in("ward_id", wardIds)
    .single();

  if (cErr || !complaint) return { ok: false, error: "notFound" };

  const [photosRes, updatesRes, wardRes] = await Promise.all([
    supabase
      .from("complaint_photos")
      .select("id, url, kind, created_at")
      .eq("complaint_id", complaintId)
      .order("created_at"),
    supabase
      .from("complaint_updates")
      .select("id, action, note, created_at, actor_id")
      .eq("complaint_id", complaintId)
      .order("created_at"),
    supabase
      .from("wards")
      .select(
        "ward_number, name_ta, name_en, zone_id, incharge_name, incharge_phone, secretary2_name, secretary2_phone"
      )
      .eq("id", complaint.ward_id as string)
      .single(),
  ]);

  const photos = photosRes.data ?? [];
  const updates = updatesRes.data ?? [];
  const ward = (wardRes.data ?? null) as Record<string, unknown> | null;

  let zone: Record<string, unknown> | null = null;
  if (ward?.zone_id) {
    const { data } = await supabase
      .from("zones")
      .select("name_ta, name_en, incharge_name, incharge_phone")
      .eq("id", ward.zone_id as string)
      .single();
    zone = data;
  }

  const actorIds = [
    ...new Set(
      [
        ...updates.map((u) => u.actor_id as string | null),
        complaint.assigned_to as string | null,
      ].filter(Boolean) as string[]
    ),
  ];
  let actorMap: Record<string, string> = {};
  if (actorIds.length > 0) {
    const { data: actors } = await supabase
      .from("users")
      .select("id, name")
      .in("id", actorIds);
    actorMap = Object.fromEntries(
      (actors ?? []).map((a) => [a.id as string, (a.name as string) ?? "Staff"])
    );
  }

  const detail: ComplaintDetail = {
    id: complaint.id as string,
    ticket_no: complaint.ticket_no as string,
    ward_id: complaint.ward_id as string,
    category: complaint.category as string,
    description: complaint.description as string,
    citizen_name: complaint.citizen_name as string,
    citizen_phone: complaint.citizen_phone as string,
    lat: complaint.lat as number | null,
    lng: complaint.lng as number | null,
    address_text: complaint.address_text as string | null,
    status: complaint.status as ComplaintStatus,
    priority: complaint.priority as number,
    created_at: complaint.created_at as string,
    due_at: complaint.due_at as string,
    resolved_at: complaint.resolved_at as string | null,
    closed_at: complaint.closed_at as string | null,
    rejection_reason: complaint.rejection_reason as string | null,
    assigned_to: (complaint.assigned_to as string | null) ?? null,
    assigned_to_name: complaint.assigned_to
      ? (actorMap[complaint.assigned_to as string] ?? null)
      : null,
    ward_number: (ward?.ward_number as number) ?? 0,
    ward_name_ta: (ward?.name_ta as string) ?? "",
    ward_name_en: (ward?.name_en as string) ?? "",
    secretary_name: (ward?.incharge_name as string | null) ?? null,
    secretary_phone: (ward?.incharge_phone as string | null) ?? null,
    secretary2_name: (ward?.secretary2_name as string | null) ?? null,
    secretary2_phone: (ward?.secretary2_phone as string | null) ?? null,
    zone_name_ta: (zone?.name_ta as string | null) ?? null,
    zone_name_en: (zone?.name_en as string | null) ?? null,
    zone_incharge_name: (zone?.incharge_name as string | null) ?? null,
    zone_incharge_phone: (zone?.incharge_phone as string | null) ?? null,
    photos: photos.map((p) => ({
      id: p.id as string,
      url: p.url as string,
      kind: p.kind as string,
      created_at: p.created_at as string,
    })),
    updates: updates.map((u) => ({
      id: u.id as string,
      action: u.action as string,
      note: u.note as string | null,
      created_at: u.created_at as string,
      actor_name: u.actor_id
        ? (actorMap[u.actor_id as string] ?? "Staff")
        : null,
    })),
  };

  return { ok: true, data: detail };
}
