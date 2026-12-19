"use server";

import "server-only";
import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hasServerSupabase, hasServiceRole } from "@/lib/config";
import { validatePhotoFile } from "@/lib/stability";
import { PROOF_PHOTO_BUCKET } from "@/lib/storage";
import { requireStaff, signInStaff, signOutStaff } from "@/lib/auth";
import {
  hydrateSupabaseComplaintDetail,
  type ComplaintDetail,
} from "@/lib/complaint-detail";
import { staffHomePath, type ComplaintStatus, type StaffRole } from "@/lib/constants";
import type { StaffSession } from "@/lib/types";
import type { ActionResult } from "@/lib/actions";

export type { ComplaintDetail };

// ─── Types ───────────────────────────────────────────────────────────────────

export interface AdminUser {
  id: string;
  name: string | null;
  role: string;
  ward_id: string | null;
  active: boolean;
}

export interface CategoryCount {
  category: string;
  count: number;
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
  byCategory: CategoryCount[];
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

export interface WardNotification {
  id: string;
  type: string;
  complaint_id: string | null;
  ticket_no: string | null;
  category: string | null;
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
  category?: string | null;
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
    byCategory: [],
  };
  const categoryCounts = new Map<string, number>();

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
    if (row.category) {
      categoryCounts.set(row.category, (categoryCounts.get(row.category) ?? 0) + 1);
    }
  }

  stats.byCategory = [...categoryCounts.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  return stats;
}

export async function getWardDashboardStats(): Promise<
  ActionResult<DashboardStats>
> {
  const session = await requireWardSession();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!session.ward_id) return { ok: false, error: "noWard" };

  if (!hasServerSupabase()) return { ok: false, error: "error" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("complaints")
    .select("status, category, due_at, resolved_at")
    .eq("ward_id", session.ward_id)
    .is("archived_at", null)
    .eq("is_spam", false);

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

  if (!hasServerSupabase()) return { ok: false, error: "error" };

  const supabase = await createClient();
  const from = (page - 1) * PAGE_SIZE;
  const to = from + PAGE_SIZE - 1;

  let query = supabase
    .from("complaints")
    .select("id, ticket_no, category, status, citizen_name, created_at, due_at", {
      count: "exact",
    })
    .eq("ward_id", session.ward_id)
    .is("archived_at", null)
    .eq("is_spam", false)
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

export async function getComplaintDetail(
  complaintId: string
): Promise<ActionResult<ComplaintDetail>> {
  const session = await requireWardSession();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!session.ward_id) return { ok: false, error: "noWard" };

  if (!hasServerSupabase()) return { ok: false, error: "error" };

  const supabase = await createClient();
  const { data: complaint, error: cErr } = await supabase
    .from("complaints")
    .select("*")
    .eq("id", complaintId)
    .eq("ward_id", session.ward_id)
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

  if (!hasServerSupabase()) return { ok: false, error: "error" };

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

  const { error: timelineErr } = await supabase.from("complaint_updates").insert({
    complaint_id: input.complaintId,
    actor_id: session.id,
    action: input.newStatus.toLowerCase(),
    note,
  });
  if (timelineErr) return { ok: false, error: "error" };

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

  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

// ─── Proof photo ──────────────────────────────────────────────────────────────

export async function uploadProofPhoto(
  formData: FormData
): Promise<ActionResult<void>> {
  const session = await requireWardSession();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!session.ward_id) return { ok: false, error: "noWard" };

  const complaintField = formData.get("complaint_id");
  const complaintId =
    typeof complaintField === "string" ? complaintField.trim() : "";
  if (!complaintId) return { ok: false, error: "error" };

  const file = formData.get("photo");
  if (!(file instanceof File)) return { ok: false, error: "proofRequired" };
  if (!validatePhotoFile(file)) return { ok: false, error: "error" };

  if (!hasServiceRole()) return { ok: false, error: "error" };

  const supabase = createAdminClient();
  const { data: complaint } = await supabase
    .from("complaints")
    .select("id")
    .eq("id", complaintId)
    .eq("ward_id", session.ward_id)
    .single();
  if (!complaint) return { ok: false, error: "notFound" };

  const extension =
    file.type === "image/png"
      ? "png"
      : file.type === "image/webp"
        ? "webp"
        : "jpg";
  const storagePath = `proof/${session.ward_id}/${complaintId}/${randomUUID()}.${extension}`;

  const { error: uploadError } = await supabase.storage
    .from(PROOF_PHOTO_BUCKET)
    .upload(storagePath, file, {
      contentType: file.type,
      upsert: false,
    });
  if (uploadError) return { ok: false, error: "error" };

  const { error } = await supabase.from("complaint_photos").insert({
    complaint_id: complaintId,
    url: storagePath,
    kind: "proof",
    uploaded_by: session.id,
  });
  if (error) {
    await supabase.storage.from(PROOF_PHOTO_BUCKET).remove([storagePath]);
    return { ok: false, error: "error" };
  }

  const { error: updateErr } = await supabase.from("complaint_updates").insert({
    complaint_id: complaintId,
    actor_id: session.id,
    action: "proof_added",
    note: "Proof photo uploaded",
  });
  if (updateErr) return { ok: false, error: "error" };

  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}

// ─── Notifications ────────────────────────────────────────────────────────────

export async function listUnreadWardNotifications(): Promise<
  ActionResult<WardNotification[]>
> {
  const session = await requireWardSession();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!session.ward_id) return { ok: false, error: "noWard" };
  if (!hasServerSupabase()) return { ok: false, error: "error" };

  const supabase = await createClient();
  const { data, error } = await supabase
    .from("notifications")
    .select("id, payload")
    .eq("user_id", session.id)
    .is("read_at", null)
    .limit(10);

  if (error) return { ok: false, error: "error" };

  const items: WardNotification[] = [];
  for (const row of data ?? []) {
    const payload = (row.payload as Record<string, unknown> | null) ?? {};
    if (payload.ward_id && payload.ward_id !== session.ward_id) continue;
    items.push({
      id: row.id as string,
      type: (payload.type as string | undefined) ?? "new_complaint",
      complaint_id: (payload.complaint_id as string | undefined) ?? null,
      ticket_no: (payload.ticket_no as string | undefined) ?? null,
      category: (payload.category as string | undefined) ?? null,
    });
  }

  return { ok: true, data: items };
}

export async function markWardNotificationRead(
  notificationId: string
): Promise<ActionResult<void>> {
  const session = await requireWardSession();
  if (!session) return { ok: false, error: "unauthorized" };
  if (!session.ward_id) return { ok: false, error: "noWard" };
  if (!notificationId.trim()) return { ok: false, error: "error" };
  if (!hasServerSupabase()) return { ok: false, error: "error" };

  const supabase = await createClient();
  const { error } = await supabase
    .from("notifications")
    .update({ read_at: new Date().toISOString() })
    .eq("id", notificationId)
    .eq("user_id", session.id);

  if (error) return { ok: false, error: "error" };
  revalidatePath("/", "layout");
  return { ok: true, data: undefined };
}
