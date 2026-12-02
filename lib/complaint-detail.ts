import "server-only";

import type { createClient } from "@/lib/supabase/server";
import type { ComplaintStatus } from "@/lib/constants";
import type { Complaint, Ward, Zone } from "@/lib/types";
import {
  devPhotosFor,
  devStaffById,
  devUpdatesFor,
  devWardById,
  devZoneById,
} from "@/lib/dev-store";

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

type SupabaseServer = Awaited<ReturnType<typeof createClient>>;

export function buildDevComplaintDetail(complaint: Complaint): ComplaintDetail {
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

export async function hydrateSupabaseComplaintDetail(
  supabase: SupabaseServer,
  complaint: Record<string, unknown>
): Promise<ComplaintDetail> {
  const complaintId = complaint.id as string;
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

  return {
    id: complaintId,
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
}
