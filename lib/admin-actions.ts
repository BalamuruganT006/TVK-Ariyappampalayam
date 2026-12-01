"use server";

import "server-only";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { hasSupabase, isDevMode } from "@/lib/config";
import { validateProofPhotoPath } from "@/lib/stability";
import { requireStaff, signInStaff, signOutStaff } from "@/lib/auth";
import {
  devAddProofPhoto,
  devComplaintById,
  devComplaintsForWard,
  devPhotosFor,
  devSetComplaintStatus,
  devStaffById,
  devUpdatesFor,
  devWardById,
  devZoneById,
  getDevStore,
} from "@/lib/dev-store";
import { staffHomePath, type ComplaintStatus, type StaffRole } from "@/lib/constants";
import type { StaffSession, Ward, Zone } from "@/lib/types";
import type { ActionResult } from "@/lib/actions";

// ─── Types ───────────────────────────────────────────────────────────────────

export interface AdminUser {
  id: string;
  name: string | null;
  role: string;
  ward_id: string | null;
  active: boolean;
}

export interface DashboardStats {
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

export interface ComplaintListItem {
  id: string;
  ticket_no: string;
  category: string;
  status: ComplaintStatus;
  citizen_name: string;
  created_at: string;
  due_at: string;
  overdue: boolean;
}

export interface ComplaintDetail {
  id: string;
  ticket_no: string;
  ward_id: string;
  category: string;
  description: string;
  citizen_name: string;
  citizen_phone: string;
  lat: number | null;
  lng: number | null;
  address_text: string | null;
  status: ComplaintStatus;
  priority: number;
  created_at: string;
  due_at: string;
  resolved_at: string | null;
  closed_at: string | null;
  rejection_reason: string | null;
  assigned_to: string | null;
  assigned_to_name: string | null;
  ward_number: number;
  ward_name_ta: string;
  ward_name_en: string;
  secretary_name: string | null;
  secretary_phone: string | null;
  secretary2_name: string | null;
  secretary2_phone: string | null;
  zone_name_ta: string | null;
  zone_name_en: string | null;
  zone_incharge_name: string | null;
  zone_incharge_phone: string | null;
  photos: Array<{ id: string; url: string; kind: string; created_at: string }>;
  updates: Array<{
    id: string;
    action: string;
    note: string | null;
    created_at: string;
    actor_name: string | null;
  }>;
}

// ─── Auth helpers ─────────────────────────────────────────────────────────────

async function requireWardSession(): Promise<StaffSession | null> {
  return requireStaff(["ward_admin"]);
}

async function wardHome(locale: string, role: StaffRole): Promise<string> {
  if (role === "zonal_admin") return `/${locale}/zonal/dashboard`;
  if (role === "super_admin") return `/${locale}/superadmin/dashboard`;
  return `/${locale}/admin/dashboard`;
}

export async function adminSignIn(
  email: string,
  password: string
): Promise<ActionResult<{ role: StaffRole; homePath: string }>> {
  const result = await signInStaff(email, password);
  if (!result.ok) {
    return {
      ok: false,
      error: result.error === "notStaff" ? "unauthorized" : "invalidCredentials",
    };
  }
  return { ok: true, data: { role: result.role, homePath: staffHomePath(result.role) } };
}

export async function adminSignOut(): Promise<ActionResult<void>> {
  await signOutStaff();
  return { ok: true, data: undefined };
}

export async function getCurrentAdminUser(): Promise<AdminUser | null> {
  const session = await requireWardSession();
  if (!session) return null;
  return {
    id: session.id,
    name: session.name,
    role: session.role,
    ward_id: session.ward_id,
    active: session.active,
  };
}

export { wardHome };

// ─── Dashboard ────────────────────────────────────────────────────────────────

function summarize(complaints: Array<{
  status: string;
  due_at: string;
  resolved_at: string | null;
}>): DashboardStats {
  const now = new Date().toISOString();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const stats: DashboardStats = {
    total: complaints.length,
    newCount: 0,
    assignedCount: 0,
    inProgressCount: 0,
    resolvedCount: 0,
    closedCount: 0,
    rejectedCount: 0,
    overdueCount: 0,
    resolvedToday: 0,
  };

  for (const row of complaints) {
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

export async function getWardDashboardStats(): Promise<
  ActionResult<DashboardStats>
> {
  const session = await requireWardSession();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!session.ward_id) return { ok: false, error: "noWard" };

  if (isDevMode()) {
    return {
      ok: true,
      data: summarize(devComplaintsForWard(session.ward_id)),
    };
  }

  if (!hasSupabase()) return { ok: false, error: "error" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("complaints")
    .select("status, due_at, resolved_at")
    .eq("ward_id", session.ward_id);

  if (error) return { ok: false, error: "error" };
  return { ok: true, data: summarize(data ?? []) };
}

// ─── Complaint list ───────────────────────────────────────────────────────────

const PAGE_SIZE = 20;

export async function listWardComplaints(filters?: {
  status?: ComplaintStatus | "ALL";
  category?: string;
  q?: string;
  page?: number;
}): Promise<ActionResult<{ items: ComplaintListItem[]; totalPages: number }>> {
  const session = await requireWardSession();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!session.ward_id) return { ok: false, error: "noWard" };

  const page = Math.max(1, filters?.page ?? 1);
  const status = filters?.status ?? "ALL";
  const category = filters?.category?.trim() || undefined;
  const q = filters?.q?.trim() || undefined;

  if (isDevMode()) {
    const now = new Date().toISOString();
    let rows = devComplaintsForWard(session.ward_id);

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
    const items = rows.slice(from, from + PAGE_SIZE).map((row) => ({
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
    }));

    return { ok: true, data: { items, totalPages } };
  }

  if (!hasSupabase()) return { ok: false, error: "error" };

  const supabase = await createClient();
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query = supabase
    .from("complaints")
    .select("id, ticket_no, category, status, citizen_name, created_at, due_at", {
      count: "exact",
    })
    .eq("ward_id", session.ward_id)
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
  const items: ComplaintListItem[] = (data ?? []).map((row) => ({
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
  }));

  return {
    ok: true,
    data: {
      items,
      totalPages: Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE)),
    },
  };
}

// ─── Complaint detail ─────────────────────────────────────────────────────────

function devDetail(
  complaint: NonNullable<ReturnType<typeof devComplaintById>>
): ComplaintDetail {
  const ward = devWardById(complaint.ward_id);
  const zone: Zone | null = ward?.zone_id ? devZoneById(ward.zone_id) : null;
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

export async function getComplaintDetail(
  complaintId: string
): Promise<ActionResult<ComplaintDetail>> {
  const session = await requireWardSession();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!session.ward_id) return { ok: false, error: "noWard" };

  if (isDevMode()) {
    const complaint = devComplaintById(complaintId);
    if (!complaint || complaint.ward_id !== session.ward_id) {
      return { ok: false, error: "notFound" };
    }
    return { ok: true, data: devDetail(complaint) };
  }

  if (!hasSupabase()) return { ok: false, error: "error" };

  const supabase = await createClient();
  const { data: complaint, error: cErr } = await supabase
    .from("complaints")
    .select("*")
    .eq("id", complaintId)
    .eq("ward_id", session.ward_id)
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
  const ward = (wardRes.data ?? null) as
    | (Pick<
        Ward,
        | "ward_number"
        | "name_ta"
        | "name_en"
        | "zone_id"
        | "incharge_name"
        | "incharge_phone"
        | "secretary2_name"
        | "secretary2_phone"
      > & { zone_id: string | null })
    | null;

  let zone: Pick<
    Zone,
    "name_ta" | "name_en" | "incharge_name" | "incharge_phone"
  > | null = null;
  if (ward?.zone_id) {
    const { data } = await supabase
      .from("zones")
      .select("name_ta, name_en, incharge_name, incharge_phone")
      .eq("id", ward.zone_id)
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

// ─── Status transitions ───────────────────────────────────────────────────────

const VALID_TRANSITIONS: Record<ComplaintStatus, ComplaintStatus[]> = {
  NEW: ["ASSIGNED", "REJECTED"],
  ASSIGNED: ["IN_PROGRESS", "REJECTED"],
  IN_PROGRESS: ["RESOLVED", "REJECTED"],
  RESOLVED: ["CLOSED"],
  CLOSED: [],
  REJECTED: [],
};

export async function updateComplaintStatus(input: {
  complaintId: string;
  newStatus: ComplaintStatus;
  note?: string;
  rejectionReason?: string;
}): Promise<ActionResult<void>> {
  const session = await requireWardSession();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!session.ward_id) return { ok: false, error: "noWard" };

  const reason = input.rejectionReason?.trim() ?? "";
  if (input.newStatus === "REJECTED" && reason.length < 20) {
    return { ok: false, error: "rejectionReasonTooShort" };
  }

  const note = input.note?.trim() || reason || null;

  if (isDevMode()) {
    const complaint = devComplaintById(input.complaintId);
    if (!complaint || complaint.ward_id !== session.ward_id) {
      return { ok: false, error: "notFound" };
    }

    const allowed = VALID_TRANSITIONS[complaint.status] ?? [];
    if (!allowed.includes(input.newStatus)) {
      return { ok: false, error: "invalidTransition" };
    }

    if (
      (input.newStatus === "RESOLVED" || input.newStatus === "CLOSED") &&
      devPhotosFor(complaint.id, "proof").length < 1
    ) {
      return { ok: false, error: "proofRequired" };
    }

    devSetComplaintStatus(complaint.id, {
      status: input.newStatus,
      note,
      rejection_reason:
        input.newStatus === "REJECTED" ? reason : undefined,
      actor_id: session.id,
    });

    revalidatePath("/");
    return { ok: true, data: undefined };
  }

  if (!hasSupabase()) return { ok: false, error: "error" };

  const supabase = await createClient();
  const { data: complaint, error: fetchErr } = await supabase
    .from("complaints")
    .select("status, ward_id")
    .eq("id", input.complaintId)
    .eq("ward_id", session.ward_id)
    .single();

  if (fetchErr || !complaint) return { ok: false, error: "notFound" };

  const currentStatus = complaint.status as ComplaintStatus;
  const allowed = VALID_TRANSITIONS[currentStatus] ?? [];
  if (!allowed.includes(input.newStatus)) {
    return { ok: false, error: "invalidTransition" };
  }

  if (input.newStatus === "RESOLVED" || input.newStatus === "CLOSED") {
    const { count } = await supabase
      .from("complaint_photos")
      .select("id", { count: "exact", head: true })
      .eq("complaint_id", input.complaintId)
      .eq("kind", "proof");
    if ((count ?? 0) < 1) return { ok: false, error: "proofRequired" };
  }

  const now = new Date().toISOString();
  const updates: Record<string, unknown> = {
    status: input.newStatus,
    updated_at: now,
  };
  if (input.newStatus === "ASSIGNED") updates.assigned_to = session.id;
  if (input.newStatus === "RESOLVED") updates.resolved_at = now;
  if (input.newStatus === "CLOSED") updates.closed_at = now;
  if (input.newStatus === "REJECTED") updates.rejection_reason = reason;

  const { error: updateErr } = await supabase
    .from("complaints")
    .update(updates)
    .eq("id", input.complaintId);
  if (updateErr) return { ok: false, error: "error" };

  await supabase.from("complaint_updates").insert({
    complaint_id: input.complaintId,
    actor_id: session.id,
    action: input.newStatus.toLowerCase(),
    note,
  });

  if (input.newStatus === "REJECTED") {
    await supabase.from("notifications").insert({
      user_id: session.id,
      channel: "inapp",
      payload: {
        type: "complaint_rejected",
        complaint_id: input.complaintId,
        reason,
      },
    });
  }

  revalidatePath("/");
  return { ok: true, data: undefined };
}

// ─── Proof photo ──────────────────────────────────────────────────────────────

export async function addProofPhoto(
  complaintId: string,
  photoPath: string
): Promise<ActionResult<void>> {
  const session = await requireWardSession();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!session.ward_id) return { ok: false, error: "noWard" };
  if (!photoPath.trim()) return { ok: false, error: "error" };
  if (
    !validateProofPhotoPath(photoPath.trim(), session.ward_id, complaintId)
  ) {
    return { ok: false, error: "error" };
  }

  if (isDevMode()) {
    const complaint = devComplaintById(complaintId);
    if (!complaint || complaint.ward_id !== session.ward_id) {
      return { ok: false, error: "notFound" };
    }
    devAddProofPhoto(complaintId, photoPath, session.id);
    revalidatePath("/");
    return { ok: true, data: undefined };
  }

  if (!hasSupabase()) return { ok: false, error: "error" };

  const supabase = await createClient();
  const { data: complaint } = await supabase
    .from("complaints")
    .select("id")
    .eq("id", complaintId)
    .eq("ward_id", session.ward_id)
    .single();
  if (!complaint) return { ok: false, error: "notFound" };

  const { error } = await supabase.from("complaint_photos").insert({
    complaint_id: complaintId,
    url: photoPath,
    kind: "proof",
    uploaded_by: session.id,
  });
  if (error) return { ok: false, error: "error" };

  await supabase.from("complaint_updates").insert({
    complaint_id: complaintId,
    actor_id: session.id,
    action: "proof_added",
    note: "Proof photo uploaded",
  });

  revalidatePath("/");
  return { ok: true, data: undefined };
}

// Keep the dev store referenced so tree-shaking does not drop its singleton.
void getDevStore;
