"use server";

import "server-only";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import type { ComplaintStatus } from "@/lib/constants";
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

/**
 * Returns the authenticated ward admin's user row, or redirects.
 * Always call this at the start of any protected server action.
 */
async function requireWardAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("users")
    .select("id, name, role, ward_id, active")
    .eq("id", user.id)
    .single<AdminUser>();

  if (!data?.active || data.role !== "ward_admin") return null;
  return { supabase, admin: data };
}

export async function adminSignIn(
  email: string,
  password: string
): Promise<ActionResult<void>> {
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) {
    return { ok: false, error: error.message };
  }
  return { ok: true, data: undefined };
}

export async function adminSignOut(): Promise<ActionResult<void>> {
  const supabase = await createClient();
  await supabase.auth.signOut();
  return { ok: true, data: undefined };
}

export async function getCurrentAdminUser(): Promise<AdminUser | null> {
  const ctx = await requireWardAdmin();
  return ctx?.admin ?? null;
}

// ─── Dashboard ────────────────────────────────────────────────────────────────

export async function getWardDashboardStats(): Promise<
  ActionResult<DashboardStats>
> {
  const ctx = await requireWardAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase, admin } = ctx;

  if (!admin.ward_id) return { ok: false, error: "noWard" };

  const now = new Date().toISOString();
  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const { data, error } = await supabase
    .from("complaints")
    .select("status, due_at, resolved_at")
    .eq("ward_id", admin.ward_id);

  if (error) return { ok: false, error: "error" };

  const rows = data ?? [];
  const stats: DashboardStats = {
    total: rows.length,
    newCount: 0,
    assignedCount: 0,
    inProgressCount: 0,
    resolvedCount: 0,
    closedCount: 0,
    rejectedCount: 0,
    overdueCount: 0,
    resolvedToday: 0,
  };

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

  return { ok: true, data: stats };
}

// ─── Complaint list ───────────────────────────────────────────────────────────

export async function listWardComplaints(filters?: {
  status?: ComplaintStatus | "ALL";
  category?: string;
  page?: number;
}): Promise<ActionResult<{ items: ComplaintListItem[]; totalPages: number }>> {
  const ctx = await requireWardAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase, admin } = ctx;
  if (!admin.ward_id) return { ok: false, error: "noWard" };

  const PAGE_SIZE = 20;
  const page = filters?.page ?? 1;
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query = supabase
    .from("complaints")
    .select("id, ticket_no, category, status, citizen_name, created_at, due_at", {
      count: "exact",
    })
    .eq("ward_id", admin.ward_id)
    .order("due_at", { ascending: true })
    .range(from, to);

  if (filters?.status && filters.status !== "ALL") {
    query = query.eq("status", filters.status);
  }
  if (filters?.category) {
    query = query.eq("category", filters.category);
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

export async function getComplaintDetail(
  complaintId: string
): Promise<ActionResult<ComplaintDetail>> {
  const ctx = await requireWardAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase, admin } = ctx;
  if (!admin.ward_id) return { ok: false, error: "noWard" };

  const { data: complaint, error: cErr } = await supabase
    .from("complaints")
    .select("*")
    .eq("id", complaintId)
    .eq("ward_id", admin.ward_id) // RLS + explicit ward check
    .single();

  if (cErr || !complaint) return { ok: false, error: "notFound" };

  const { data: photos } = await supabase
    .from("complaint_photos")
    .select("id, url, kind, created_at")
    .eq("complaint_id", complaintId)
    .order("created_at");

  const { data: updates } = await supabase
    .from("complaint_updates")
    .select("id, action, note, created_at, actor_id")
    .eq("complaint_id", complaintId)
    .order("created_at");

  // Resolve actor names for updates (nullable actor_id → citizen action)
  const actorIds = [
    ...new Set(
      (updates ?? [])
        .map((u) => u.actor_id as string | null)
        .filter(Boolean) as string[]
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
    photos: (photos ?? []).map((p) => ({
      id: p.id as string,
      url: p.url as string,
      kind: p.kind as string,
      created_at: p.created_at as string,
    })),
    updates: (updates ?? []).map((u) => ({
      id: u.id as string,
      action: u.action as string,
      note: u.note as string | null,
      created_at: u.created_at as string,
      actor_name: u.actor_id ? (actorMap[u.actor_id as string] ?? "Staff") : null,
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
  const ctx = await requireWardAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase, admin } = ctx;
  if (!admin.ward_id) return { ok: false, error: "noWard" };

  // Fetch current complaint (RLS ensures ward match)
  const { data: complaint, error: fetchErr } = await supabase
    .from("complaints")
    .select("status, ward_id")
    .eq("id", input.complaintId)
    .eq("ward_id", admin.ward_id)
    .single();

  if (fetchErr || !complaint) return { ok: false, error: "notFound" };

  const currentStatus = complaint.status as ComplaintStatus;
  const allowed = VALID_TRANSITIONS[currentStatus] ?? [];
  if (!allowed.includes(input.newStatus)) {
    return { ok: false, error: "invalidTransition" };
  }

  // If resolving: require at least one proof photo
  if (input.newStatus === "RESOLVED") {
    const { count } = await supabase
      .from("complaint_photos")
      .select("id", { count: "exact", head: true })
      .eq("complaint_id", input.complaintId)
      .eq("kind", "proof");
    if ((count ?? 0) < 1) return { ok: false, error: "proofRequired" };
  }

  // If rejecting: require reason ≥ 20 chars
  if (input.newStatus === "REJECTED") {
    const reason = input.rejectionReason?.trim() ?? "";
    if (reason.length < 20) return { ok: false, error: "rejectionReasonTooShort" };
  }

  const now = new Date().toISOString();
  const updates: Record<string, unknown> = {
    status: input.newStatus,
    updated_at: now,
  };
  if (input.newStatus === "RESOLVED") updates.resolved_at = now;
  if (input.newStatus === "CLOSED") updates.closed_at = now;
  if (input.newStatus === "REJECTED") updates.rejection_reason = input.rejectionReason;

  const { error: updateErr } = await supabase
    .from("complaints")
    .update(updates)
    .eq("id", input.complaintId);
  if (updateErr) return { ok: false, error: "error" };

  // Append audit record
  await supabase.from("complaint_updates").insert({
    complaint_id: input.complaintId,
    actor_id: admin.id,
    action: input.newStatus.toLowerCase(),
    note:
      input.note?.trim() ||
      input.rejectionReason?.trim() ||
      null,
  });

  // Write in-app notification for rejection
  if (input.newStatus === "REJECTED") {
    await supabase.from("notifications").insert({
      user_id: admin.id,
      channel: "inapp",
      payload: {
        type: "complaint_rejected",
        complaint_id: input.complaintId,
        reason: input.rejectionReason,
      },
    });
  }

  revalidatePath("/");
  return { ok: true, data: undefined };
}

// ─── Proof photo ──────────────────────────────────────────────────────────────

export async function addProofPhoto(
  complaintId: string,
  photoUrl: string
): Promise<ActionResult<void>> {
  const ctx = await requireWardAdmin();
  if (!ctx) return { ok: false, error: "unauthorized" };
  const { supabase, admin } = ctx;
  if (!admin.ward_id) return { ok: false, error: "noWard" };

  // Verify the complaint belongs to this ward
  const { data: complaint } = await supabase
    .from("complaints")
    .select("id")
    .eq("id", complaintId)
    .eq("ward_id", admin.ward_id)
    .single();
  if (!complaint) return { ok: false, error: "notFound" };

  const { error } = await supabase.from("complaint_photos").insert({
    complaint_id: complaintId,
    url: photoUrl,
    kind: "proof",
    uploaded_by: admin.id,
  });
  if (error) return { ok: false, error: "error" };

  // Write audit trail
  await supabase.from("complaint_updates").insert({
    complaint_id: complaintId,
    actor_id: admin.id,
    action: "proof_added",
    note: "Proof photo uploaded",
  });

  revalidatePath("/");
  return { ok: true, data: undefined };
}
