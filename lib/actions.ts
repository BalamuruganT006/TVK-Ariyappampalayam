"use server";

import { revalidatePath } from "next/cache";
import {
  complaintDraftSchema,
  normalizePhone,
} from "@/lib/validation";
import {
  COMPLAINTS_PER_PHONE_PER_24H,
  MAX_PHOTOS,
} from "@/lib/constants";
import { generateTicketNo, addSlaHours } from "@/lib/ticket";
import { assertConfigured, hasSupabase, isDevMode } from "@/lib/config";
import { createClient } from "@/lib/supabase/server";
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
  if (input.photoNames.length < 1 || input.photoNames.length > MAX_PHOTOS) {
    return { ok: false, error: "photoRequired" };
  }
  if (parsed.data.lat === null !== (parsed.data.lng === null)) {
    return { ok: false, error: "locationPartial" };
  }

  const now = new Date();
  const ticket_no = generateTicketNo(now);
  const due_at = addSlaHours(now).toISOString();

  if (!hasSupabase()) {
    if (isDevMode()) {
      return {
        ok: true,
        data: { ticket_no, due_at, simulated: true },
      };
    }
    return { ok: false, error: "notConfigured" };
  }

  assertConfigured("submitComplaint");
  const supabase = await createClient();

  const complaintId = crypto.randomUUID();

  const { data: recent, error: countError } = await supabase.rpc(
    "count_recent_complaints",
    { p_phone: parsed.data.phone }
  );
  if (countError) return { ok: false, error: "error" };
  if ((recent ?? 0) >= COMPLAINTS_PER_PHONE_PER_24H) {
    return { ok: false, error: "rateLimited" };
  }

  const { error: insertError } = await supabase.from("complaints").insert({
    id: complaintId,
    ticket_no,
    ward_id: parsed.data.ward_id,
    category: parsed.data.category,
    description: parsed.data.description,
    citizen_name: parsed.data.name,
    citizen_phone: parsed.data.phone,
    lat: parsed.data.lat,
    lng: parsed.data.lng,
    address_text: parsed.data.address_text,
    status: "NEW",
    priority: 0,
    due_at,
  });

  if (insertError) {
    return { ok: false, error: "error" };
  }

  const { error: updateError } = await supabase.from("complaint_updates").insert({
    id: crypto.randomUUID(),
    complaint_id: complaintId,
    actor_id: null,
    action: "filed",
    note: "Citizen filed the complaint",
  });
  if (updateError) return { ok: false, error: "error" };

  const photoRows = input.photoNames.map((name) => ({
    id: crypto.randomUUID(),
    complaint_id: complaintId,
    url: name,
    kind: "issue" as const,
    uploaded_by: null,
  }));
  const { error: photoError } = await supabase
    .from("complaint_photos")
    .insert(photoRows);
  if (photoError) return { ok: false, error: "error" };

  revalidatePath("/");
  return { ok: true, data: { ticket_no, due_at } };
}

export async function trackComplaint(input: {
  ticket?: string;
  phone?: string;
}): Promise<ActionResult<TrackResult>> {
  return trackInternal(input);
}

async function trackInternal(input: {
  ticket?: string;
  phone?: string;
}): Promise<ActionResult<TrackResult>> {
  if (!input.ticket && !input.phone) {
    return { ok: false, error: "inputRequired" };
  }

  if (!hasSupabase()) {
    if (isDevMode()) {
      return { ok: true, data: demoTrackResult(input.ticket) };
    }
    return { ok: false, error: "notConfigured" };
  }

  assertConfigured("trackComplaint");
  const supabase = await createClient();

  const { data, error } = await supabase.rpc("track_complaint_search", {
    p_ticket: input.ticket ?? null,
    p_phone: input.phone // raw, no normalization since function handles it
      ? normalizePhone(input.phone)
      : null,
  });
  if (error || !data) {
    return { ok: false, error: "notFound" };
  }

  const row = data as unknown as {
    ticket_no: string;
    category: Complaint["category"];
    description: string;
    status: Complaint["status"];
    created_at: string;
    due_at: string;
    ward_number: number;
    ward_name_ta: string;
    updates: Pick<ComplaintUpdate, "action" | "note" | "created_at">[];
    proof_photos: string[];
  };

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
      staff_name: null,
      updates: row.updates ?? [],
      proof_photos: row.proof_photos ?? [],
    },
  };
}

function demoTrackResult(ticket?: string): TrackResult {
  const now = new Date();
  return {
    ticket_no: ticket ?? `W-${now.getFullYear()}-000001`,
    category: "garbage",
    ward_number: 1,
    ward_name_ta: "அரிசிபாளையம்",
    status: "IN_PROGRESS",
    description: "Demo complaint shown because no database is configured.",
    created_at: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
    due_at: addSlaHours(new Date(Date.now() - 26 * 60 * 60 * 1000)).toISOString(),
    staff_name: null,
    updates: [
      {
        action: "filed",
        note: "Citizen filed the complaint",
        created_at: new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString(),
      },
      {
        action: "in_progress",
        note: "Ward crew assigned",
        created_at: new Date(Date.now() - 5 * 60 * 60 * 1000).toISOString(),
      },
    ],
    proof_photos: [],
  };
}
