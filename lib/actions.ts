"use server";

import { revalidatePath } from "next/cache";
import {
  complaintDraftSchema,
  normalizePhone,
  trackByPhoneSchema,
  trackByTicketSchema,
} from "@/lib/validation";
import { MAX_PHOTOS } from "@/lib/constants";
import { validateComplaintPhotoPath } from "@/lib/stability";
import {
  hasSupabase,
  hasTurnstile,
  isDevMode,
  turnstileSecretKey,
} from "@/lib/config";
import { createClient } from "@/lib/supabase/server";
import {
  devComplaintByTicket,
  devFileComplaint,
  devPhotosFor,
  devStaffById,
  devUpdatesFor,
  devWardById,
  getDevStore,
} from "@/lib/dev-store";
import type { Complaint, ComplaintUpdate, TrackResult } from "@/lib/types";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

interface SubmitInput {
  name: string;
  phone: string;
  ward_id: string;
  category: string;
  description: string;
  lat: number | null;
  lng: number | null;
  address_text: string;
  photoNames: string[];
  turnstileToken?: string;
}

interface FileComplaintRow {
  id: string;
  ticket_no: string;
  due_at: string;
}

interface TrackRow {
  ticket_no: string;
  category: Complaint["category"];
  status: Complaint["status"];
  description: string;
  created_at: string;
  due_at: string;
  ward_number: number | null;
  ward_name_ta: string | null;
  staff_name: string | null;
  updates: Pick<ComplaintUpdate, "action" | "note" | "created_at">[] | null;
  proof_photos: string[] | null;
}

export async function submitComplaint(
  input: SubmitInput
): Promise<
  ActionResult<{
    ticket_no: string;
    due_at: string;
    simulated?: boolean;
  }>
> {
  const parsed = complaintDraftSchema.safeParse({
    ...input,
    phone: normalizePhone(input.phone),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "error" };
  }

  const photoUrls = input.photoNames.filter(
    (url) => typeof url === "string" && url.length > 0
  );
  if (photoUrls.length < 1 || photoUrls.length > MAX_PHOTOS) {
    return { ok: false, error: "photoRequired" };
  }
  if (
    !isDevMode() &&
    photoUrls.some(
      (url) => !validateComplaintPhotoPath(url, parsed.data.ward_id)
    )
  ) {
    return { ok: false, error: "error" };
  }
  if (parsed.data.lat === null !== (parsed.data.lng === null)) {
    return { ok: false, error: "locationPartial" };
  }

  if (!(await verifyTurnstile(input.turnstileToken))) {
    return { ok: false, error: "captchaFailed" };
  }

  if (isDevMode()) {
    const result = devFileComplaint({
      ward_id: parsed.data.ward_id,
      category: parsed.data.category,
      description: parsed.data.description,
      citizen_name: parsed.data.name,
      citizen_phone: parsed.data.phone,
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      address_text: parsed.data.address_text ?? "",
      photo_urls: photoUrls,
    });
    if (!result.ok) {
      return {
        ok: false,
        error: result.error === "invalidWard" ? "wardRequired" : result.error,
      };
    }
    revalidatePath("/", "layout");
    return {
      ok: true,
      data: {
        ticket_no: result.complaint.ticket_no,
        due_at: result.complaint.due_at,
        simulated: true,
      },
    };
  }

  if (!hasSupabase()) {
    return { ok: false, error: "notConfigured" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("file_complaint", {
    p_ward_id: parsed.data.ward_id,
    p_category: parsed.data.category,
    p_description: parsed.data.description,
    p_citizen_name: parsed.data.name,
    p_citizen_phone: parsed.data.phone,
    p_lat: parsed.data.lat,
    p_lng: parsed.data.lng,
    p_address_text: parsed.data.address_text ?? "",
    p_photo_urls: photoUrls,
  });

  if (error) {
    return {
      ok: false,
      error: mapFileComplaintError(error.message, parsed.data.description),
    };
  }

  const row = ((data ?? []) as unknown as FileComplaintRow[])[0];
  if (!row) return { ok: false, error: "error" };

  revalidatePath("/", "layout");
  return { ok: true, data: { ticket_no: row.ticket_no, due_at: row.due_at } };
}

export async function trackComplaint(input: {
  ticket?: string;
  phone?: string;
}): Promise<ActionResult<TrackResult>> {
  const ticket = input.ticket?.trim().toUpperCase() || undefined;
  const phone = input.phone ? normalizePhone(input.phone) : undefined;

  if (!ticket && !phone) {
    return { ok: false, error: "inputRequired" };
  }
  if (ticket && !trackByTicketSchema.safeParse({ ticket_no: ticket }).success) {
    return { ok: false, error: "notFound" };
  }
  if (phone && !trackByPhoneSchema.safeParse({ phone }).success) {
    return { ok: false, error: "phoneInvalid" };
  }

  if (isDevMode()) {
    return devTrackComplaint(ticket, phone);
  }

  if (!hasSupabase()) {
    return { ok: false, error: "notConfigured" };
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("track_complaint_search", {
    p_ticket: ticket ?? null,
    p_phone: phone ?? null,
  });

  if (error) return { ok: false, error: "error" };

  const row = ((data ?? []) as unknown as TrackRow[])[0];
  if (!row) return { ok: false, error: "notFound" };

  return {
    ok: true,
    data: {
      ticket_no: row.ticket_no,
      category: row.category,
      ward_number: row.ward_number ?? 0,
      ward_name_ta: row.ward_name_ta ?? "",
      status: row.status,
      description: row.description,
      created_at: row.created_at,
      due_at: row.due_at,
      staff_name: row.staff_name ?? null,
      updates: row.updates ?? [],
      proof_photos: row.proof_photos ?? [],
    },
  };
}

function mapFileComplaintError(message: string, description: string): string {
  const normalized = message.toLowerCase();
  if (normalized.includes("rate limited")) return "rateLimited";
  if (normalized.includes("invalid ward")) return "wardRequired";
  if (normalized.includes("invalid category")) return "categoryRequired";
  if (normalized.includes("invalid phone")) return "phoneInvalid";
  if (normalized.includes("invalid location")) return "locationPartial";
  if (normalized.includes("invalid description")) {
    return description.trim().length > 2000
      ? "descriptionTooLong"
      : "descriptionTooShort";
  }
  return "error";
}

async function verifyTurnstile(token: string | undefined): Promise<boolean> {
  if (!hasTurnstile()) return true;
  if (!token) return false;

  try {
    const response = await fetch(
      "https://challenges.cloudflare.com/turnstile/v0/siteverify",
      {
        method: "POST",
        body: new URLSearchParams({
          secret: turnstileSecretKey(),
          response: token,
        }),
        cache: "no-store",
      }
    );
    if (!response.ok) return false;
    const result = (await response.json()) as { success?: boolean };
    return result.success === true;
  } catch {
    return false;
  }
}

function devTrackComplaint(
  ticket?: string,
  phone?: string
): ActionResult<TrackResult> {
  const complaint = ticket
    ? devComplaintByTicket(ticket)
    : latestDevComplaintByPhone(phone ?? "");

  if (!complaint) return { ok: false, error: "notFound" };

  const ward = devWardById(complaint.ward_id);
  const staff = complaint.assigned_to
    ? devStaffById(complaint.assigned_to)
    : null;

  return {
    ok: true,
    data: {
      ticket_no: complaint.ticket_no,
      category: complaint.category,
      ward_number: ward?.ward_number ?? 0,
      ward_name_ta: ward?.name_ta ?? "",
      status: complaint.status,
      description: complaint.description,
      created_at: complaint.created_at,
      due_at: complaint.due_at,
      staff_name: staff?.name ?? null,
      updates: devUpdatesFor(complaint.id).map(
        ({ action, note, created_at }) => ({ action, note, created_at })
      ),
      proof_photos: devPhotosFor(complaint.id, "proof").map(
        (photo) => photo.url
      ),
    },
  };
}

function latestDevComplaintByPhone(phone: string): Complaint | null {
  if (!phone) return null;

  const matches = getDevStore().complaints.filter(
    (complaint) => complaint.citizen_phone === phone
  );
  matches.sort((a, b) => b.created_at.localeCompare(a.created_at));
  return matches[0] ?? null;
}
