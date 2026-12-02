import "server-only";

import { createClient } from "@supabase/supabase-js";
import { siteUrl, supabaseServiceKey, supabaseUrl } from "@/lib/config";
import { complaintFiledEmail, sendEmail } from "@/lib/email";

const OPEN_STATUSES = ["NEW", "ASSIGNED", "IN_PROGRESS"];

export interface NotifySummary {
  ok: boolean;
  overdue: number;
  recipients: number;
  sent: number;
  failed: number;
  skipped: number;
  errors: string[];
}

interface WardRef {
  ward_number: number | null;
  name_ta: string | null;
  name_en: string | null;
  zone_id: string | null;
}

interface OverdueComplaint {
  id: string;
  ticket_no: string;
  due_at: string;
  wards: WardRef | WardRef[] | null;
}

interface RecipientRow {
  email: string | null;
  role: string;
  zone_id: string | null;
}

const emptySummary = (): NotifySummary => ({
  ok: true,
  overdue: 0,
  recipients: 0,
  sent: 0,
  failed: 0,
  skipped: 0,
  errors: [],
});

const wardOf = (value: WardRef | WardRef[] | null): WardRef | null => {
  if (Array.isArray(value)) return value[0] ?? null;
  return value;
};

export async function notifyOverdueComplaints(): Promise<NotifySummary> {
  const summary = emptySummary();

  if (!supabaseUrl() || !supabaseServiceKey()) {
    summary.ok = false;
    summary.errors.push("Supabase service role is not configured");
    return summary;
  }

  try {
    const supabase = createClient(supabaseUrl(), supabaseServiceKey(), {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data, error } = await supabase
      .from("complaints")
      .select("id, ticket_no, due_at, wards(ward_number, name_ta, name_en, zone_id)")
      .in("status", OPEN_STATUSES)
      .lt("due_at", new Date().toISOString())
      .is("archived_at", null)
      .order("due_at", { ascending: true })
      .limit(100);

    if (error) {
      summary.ok = false;
      summary.errors.push(error.message);
      return summary;
    }

    const complaints = (data ?? []) as unknown as OverdueComplaint[];
    summary.overdue = complaints.length;
    if (complaints.length === 0) return summary;

    const { data: staff, error: staffError } = await supabase
      .from("users")
      .select("email, role, zone_id")
      .eq("active", true)
      .in("role", ["super_admin", "zonal_admin"]);

    if (staffError) {
      summary.ok = false;
      summary.errors.push(staffError.message);
      return summary;
    }

    const recipients = (staff ?? []) as RecipientRow[];
    const superEmails = recipients.flatMap((row) =>
      row.role === "super_admin" && row.email ? [row.email] : []
    );

    const zonalByZone = new Map<string, string[]>();
    for (const row of recipients) {
      if (row.role !== "zonal_admin" || !row.zone_id || !row.email) continue;
      const list = zonalByZone.get(row.zone_id) ?? [];
      list.push(row.email);
      zonalByZone.set(row.zone_id, list);
    }

    for (const complaint of complaints) {
      const ward = wardOf(complaint.wards);
      const emails = new Set(superEmails);
      if (ward?.zone_id) {
        for (const email of zonalByZone.get(ward.zone_id) ?? []) {
          emails.add(email);
        }
      }

      const to = [...emails];
      if (to.length === 0) {
        summary.skipped += 1;
        continue;
      }

      const wardName = ward?.name_en ?? ward?.name_ta ?? "Unknown ward";
      summary.recipients += to.length;

      const result = await sendEmail({
        to,
        subject: `Overdue complaint ${complaint.ticket_no} - ${wardName}`,
        text: [
          `Complaint ${complaint.ticket_no} is past its SLA deadline.`,
          ``,
          `Ward: ${wardName}`,
          `Due: ${complaint.due_at}`,
          ``,
          `Open the dashboard: ${siteUrl()}`,
        ].join("\n"),
      });

      if (result.ok) {
        summary.sent += 1;
      } else {
        summary.failed += 1;
        summary.errors.push(
          `${complaint.ticket_no}: ${result.error ?? "email failed"}`
        );
      }
    }
  } catch (error) {
    summary.ok = false;
    summary.errors.push(
      error instanceof Error ? error.message : "Unable to send overdue alerts"
    );
  }

  return summary;
}

/**
 * Best-effort notification to active ward admin(s) when a new complaint is filed.
 */
export async function notifyWardAdminOfNewComplaint(input: {
  ticketNo: string;
  wardId: string;
  category: string;
  dueAt: string;
}): Promise<void> {
  if (!supabaseUrl() || !supabaseServiceKey()) return;

  try {
    const supabase = createClient(supabaseUrl(), supabaseServiceKey(), {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const [wardRes, adminsRes] = await Promise.all([
      supabase
        .from("wards")
        .select("ward_number, name_ta, name_en")
        .eq("id", input.wardId)
        .single(),
      supabase
        .from("users")
        .select("email")
        .eq("role", "ward_admin")
        .eq("ward_id", input.wardId)
        .eq("active", true),
    ]);

    const to = (adminsRes.data ?? [])
      .map((u) => (u.email as string | null)?.trim() ?? "")
      .filter((email) => email.length > 0);
    if (to.length === 0) return;

    const ward = wardRes.data as
      | { ward_number: number; name_ta: string; name_en: string }
      | null;
    const wardName = ward
      ? `${ward.ward_number} · ${ward.name_en || ward.name_ta}`
      : input.wardId;

    const template = complaintFiledEmail({
      ticketNo: input.ticketNo,
      wardName,
      category: input.category,
      dueAt: input.dueAt,
    });

    await sendEmail({
      ...template,
      to,
      text: `${template.text}\n\n${siteUrl()}`,
    });
  } catch {
    // Non-fatal: the complaint and its in-app notification are already persisted.
  }
}
