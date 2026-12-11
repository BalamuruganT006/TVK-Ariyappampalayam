"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import {
  complaintDraftSchema,
  normalizePhone,
  trackByPhoneSchema,
  trackByTicketSchema,
} from "@/lib/validation";
import { MAX_PHOTOS } from "@/lib/constants";
import { validatePhotoFile } from "@/lib/stability";
import {
  hasServiceRole,
  hasTurnstile,
  turnstileSecretKey,
} from "@/lib/config";
import { notifyWardAdminOfNewComplaint } from "@/lib/notify";
import { getSignedPhotoUrl, ISSUE_PHOTO_BUCKET } from "@/lib/storage";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  clientIp,
  consumeRateLimit,
  RATE_LIMITS,
  rateLimitKey,
} from "@/lib/rate-limit";
import type { Complaint, ComplaintUpdate, TrackResult } from "@/lib/types";

export type ActionResult<T> =
  | { ok: true; data: T }
  | { ok: false; error: string };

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
  updates: Pick<ComplaintUpdate, "action" | "note" | "created_at">[] | null;
  proof_photos: string[] | null;
}

export async function submitComplaint(
  formData: FormData
): Promise<
  ActionResult<{
    ticket_no: string;
    due_at: string;
  }>
> {
  const latRaw = field(formData, "lat");
  const lngRaw = field(formData, "lng");
  const lat = latRaw === "" ? null : Number(latRaw);
  const lng = lngRaw === "" ? null : Number(lngRaw);

  if (
    (lat !== null && !Number.isFinite(lat)) ||
    (lng !== null && !Number.isFinite(lng))
  ) {
    return { ok: false, error: "locationPartial" };
  }

  const parsed = complaintDraftSchema.safeParse({
    name: field(formData, "name"),
    phone: normalizePhone(field(formData, "phone")),
    ward_id: field(formData, "ward_id"),
    category: field(formData, "category"),
    description: field(formData, "description"),
    lat,
    lng,
    address_text: field(formData, "address_text"),
  });
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? "error" };
  }

  const files = formData
    .getAll("photos")
    .filter((entry): entry is File => entry instanceof File);

  if (files.length < 1) {
    return { ok: false, error: "photoRequired" };
  }
  if (files.length > MAX_PHOTOS) {
    return { ok: false, error: "photoLimit" };
  }
  if (!files.every((file) => validatePhotoFile(file))) {
    return { ok: false, error: "error" };
  }
  if (parsed.data.lat === null !== (parsed.data.lng === null)) {
    return { ok: false, error: "locationPartial" };
  }

  if (!(await verifyTurnstile(field(formData, "turnstileToken")))) {
    return { ok: false, error: "captchaFailed" };
  }

  if (!hasServiceRole()) {
    return { ok: false, error: "notConfigured" };
  }

  const ipLimit = await consumeRateLimit(
    rateLimitKey("submit-ip", await clientIp()),
    RATE_LIMITS.submitIp
  );
  if (ipLimit === "limited") return { ok: false, error: "rateLimited" };
  if (ipLimit === "error") return { ok: false, error: "error" };

  const phoneLimit = await consumeRateLimit(
    rateLimitKey("submit-phone", parsed.data.phone),
    RATE_LIMITS.submitPhone
  );
  if (phoneLimit === "limited") return { ok: false, error: "rateLimited" };
  if (phoneLimit === "error") return { ok: false, error: "error" };

  const supabase = createAdminClient();
  const uploaded: string[] = [];

  for (const file of files) {
    const extension = extensionForMime(file.type);
    const path = `issue/${parsed.data.ward_id}/${randomUUID()}.${extension}`;
    const { error } = await supabase.storage
      .from(ISSUE_PHOTO_BUCKET)
      .upload(path, file, {
        contentType: file.type,
        upsert: false,
      });

    if (error) {
      await removeIssuePhotos(supabase, uploaded);
      return { ok: false, error: "error" };
    }
    uploaded.push(path);
  }

  const { data, error } = await supabase.rpc("file_complaint", {
    p_ward_id: parsed.data.ward_id,
    p_category: parsed.data.category,
    p_description: parsed.data.description,
    p_citizen_name: parsed.data.name,
    p_citizen_phone: parsed.data.phone,
    p_lat: parsed.data.lat,
    p_lng: parsed.data.lng,
    p_address_text: parsed.data.address_text ?? "",
    p_photo_urls: uploaded,
  });

  if (error) {
    await removeIssuePhotos(supabase, uploaded);
    return {
      ok: false,
      error: mapFileComplaintError(error.message, parsed.data.description),
    };
  }

  const row = ((data ?? []) as unknown as FileComplaintRow[])[0];
  if (!row) {
    await removeIssuePhotos(supabase, uploaded);
    return { ok: false, error: "error" };
  }

  await notifyWardAdminOfNewComplaint({
    ticketNo: row.ticket_no,
    wardId: parsed.data.ward_id,
    category: parsed.data.category,
    dueAt: row.due_at,
  });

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

  if (!hasServiceRole()) {
    return { ok: false, error: "notConfigured" };
  }

  const limit = await consumeRateLimit(
    rateLimitKey("track-ip", await clientIp()),
    RATE_LIMITS.trackIp
  );
  if (limit === "limited") return { ok: false, error: "rateLimited" };
  if (limit === "error") return { ok: false, error: "error" };

  const supabase = createAdminClient();
  const { data, error } = await supabase.rpc("track_complaint_search", {
    p_ticket: ticket ?? null,
    p_phone: phone ?? null,
  });

  if (error) return { ok: false, error: "error" };

  const row = ((data ?? []) as unknown as TrackRow[])[0];
  if (!row) return { ok: false, error: "notFound" };

  const proofPaths = row.proof_photos ?? [];
  const proofUrls = (
    await Promise.all(
      proofPaths.map((path) => getSignedPhotoUrl(supabase, path, "proof"))
    )
  ).filter((url): url is string => Boolean(url));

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
      updates: row.updates ?? [],
      proof_urls: proofUrls,
    },
  };
}

function field(formData: FormData, name: string): string {
  const value = formData.get(name);
  return typeof value === "string" ? value : "";
}

function extensionForMime(type: string): string {
  if (type === "image/png") return "png";
  if (type === "image/webp") return "webp";
  return "jpg";
}

async function removeIssuePhotos(
  supabase: ReturnType<typeof createAdminClient>,
  paths: string[]
): Promise<void> {
  if (paths.length === 0) return;
  await supabase.storage.from(ISSUE_PHOTO_BUCKET).remove(paths);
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
  if (!hasTurnstile()) {
    return process.env.NODE_ENV !== "production";
  }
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
