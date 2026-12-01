import {
  SLA_HOURS,
  type ComplaintCategory,
  type ComplaintStatus,
  type StaffRole,
} from "@/lib/constants";
import { APP, seedStaff, seedWards, seedZones } from "@/lib/seed";
import type {
  Complaint,
  ComplaintPhoto,
  ComplaintUpdate,
  StaffSession,
  Ward,
  Zone,
} from "@/lib/types";

export interface DevStaff extends StaffSession {
  password: string;
}

export interface DevEscalation {
  id: string;
  complaint_id: string;
  level: number;
  reason: string;
  created_at: string;
  acknowledged_at: string | null;
}

export interface DevNotification {
  id: string;
  user_id: string;
  complaint_id: string | null;
  title: string;
  body: string;
  read_at: string | null;
  created_at: string;
}

export interface DevStore {
  zones: Zone[];
  wards: Ward[];
  staff: DevStaff[];
  complaints: Complaint[];
  photos: ComplaintPhoto[];
  updates: ComplaintUpdate[];
  escalations: DevEscalation[];
  notifications: DevNotification[];
}

const STORE_KEY = "__tvkDevStore";
const HOUR = 60 * 60 * 1000;

function devGenerateTicketNo(store: DevStore, year: number): string {
  const existing = new Set(store.complaints.map((complaint) => complaint.ticket_no));
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const ticket = `W-${year}-${String(Math.floor(Math.random() * 1_000_000)).padStart(6, "0")}`;
    if (!existing.has(ticket)) return ticket;
  }
  throw new Error("ticketGenerationFailed");
}

const globalStore = globalThis as unknown as Record<string, DevStore | undefined>;

const isoAgo = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();

const proofSvg = (label: string) =>
  `data:image/svg+xml;utf8,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="420"><rect width="640" height="420" fill="#e7f5ee"/><rect x="24" y="24" width="592" height="372" fill="none" stroke="#138a5b" stroke-width="4" stroke-dasharray="12 8"/><text x="320" y="200" text-anchor="middle" font-family="sans-serif" font-size="30" fill="#0d5c3f">Resolution photo</text><text x="320" y="246" text-anchor="middle" font-family="sans-serif" font-size="20" fill="#41705e">${label}</text></svg>`
  )}`;

const citizenNames = [
  "முருகேசன்",
  "லட்சுமி",
  "கார்த்திக்",
  "பிரியா",
  "செல்வம்",
  "அனிதா",
  "வேலு",
  "தீபா",
  "சரவணன்",
  "கவிதா",
];

const descriptions: Record<ComplaintCategory, string> = {
  garbage:
    "குப்பை தொட்டி நிரம்பி வழிகிறது. தெரு முழுவதும் குப்பை கிடக்கிறது, உடனடியாக அகற்ற வேண்டும்.",
  water:
    "குடிநீர் குழாயில் தண்ணீர் வரவில்லை. மூன்று நாட்களாக தண்ணீர் பிரச்சினை உள்ளது.",
  street_light:
    "தெரு விளக்கு எரியவில்லை. இரவில் தெரு இருட்டாக உள்ளது, பாதுகாப்பு அக்கறை.",
  road:
    "சாலையில் பெரிய குழி உள்ளது. இருசக்கர வாகனங்கள் விபத்து அபாயத்தில் உள்ளன.",
  drainage:
    "சாக்கடை அடைத்து தண்ணீர் தெருவில் தேங்குகிறது. துர்நாற்றம் வீசுகிறது.",
  electricity:
    "மின் கம்பி தாழ்வாக தொங்குகிறது. உடனடியாக சரி செய்ய வேண்டும்.",
  other:
    "பொது இடத்தில் பிரச்சினை உள்ளது. சம்பந்தப்பட்ட அதிகாரிகள் நடவடிக்கை எடுக்க வேண்டும்.",
};

function createStore(): DevStore {
  const zones: Zone[] = seedZones.map((zone) => ({
    id: `zone-${zone.key}`,
    name_ta: zone.name_ta,
    name_en: zone.name_en,
    incharge_name: zone.incharge_name_ta,
    incharge_phone: zone.incharge_phone,
    active: true,
  }));

  const wards: Ward[] = seedWards.map((ward) => ({
    id: `ward-${ward.ward_number}`,
    ward_number: ward.ward_number,
    name_ta: ward.name_ta,
    name_en: ward.name_en,
    district: APP.district_en,
    zone_id: ward.zone_key ? `zone-${ward.zone_key}` : null,
    incharge_name: ward.secretary_name_ta,
    incharge_phone: ward.secretary_phone,
    secretary2_name: ward.secretary2_name_ta ?? null,
    secretary2_phone: ward.secretary2_phone ?? null,
    active: true,
  }));

  const staff: DevStaff[] = seedStaff.map((member) => ({
    id:
      member.role === "super_admin"
        ? "staff-super"
        : member.role === "ward_admin"
          ? `staff-ward-${member.ward_number}`
          : `staff-zone-${member.zone_key}`,
    email: member.email,
    password: member.password,
    name: member.name_ta,
    role: member.role as StaffRole,
    ward_id:
      member.ward_number != null ? `ward-${member.ward_number}` : null,
    zone_id: member.zone_key != null ? `zone-${member.zone_key}` : null,
    active: true,
  }));

  const complaints: Complaint[] = [];
  const photos: ComplaintPhoto[] = [];
  const updates: ComplaintUpdate[] = [];
  const escalations: DevEscalation[] = [];
  const notifications: DevNotification[] = [];

  const statuses: ComplaintStatus[] = [
    "NEW",
    "ASSIGNED",
    "IN_PROGRESS",
    "RESOLVED",
    "CLOSED",
    "REJECTED",
  ];
  const categories: ComplaintCategory[] = [
    "garbage",
    "water",
    "street_light",
    "road",
    "drainage",
    "electricity",
    "other",
  ];

  for (let i = 1; i <= 30; i += 1) {
    const wardNumber = ((i - 1) % 15) + 1;
    const ward = wards[wardNumber - 1];
    const status = statuses[(i - 1) % statuses.length];
    const category = categories[(i - 1) % categories.length];
    const overdue = i % 7 === 0 && status !== "CLOSED" && status !== "REJECTED";
    const ageHours = overdue ? 72 + (i % 12) : ((i * 3) % 44) + 1;
    const createdAt = isoAgo(ageHours);
    const dueAt = new Date(
      new Date(createdAt).getTime() + SLA_HOURS * HOUR
    ).toISOString();
    const resolved =
      status === "RESOLVED" || status === "CLOSED"
        ? new Date(new Date(createdAt).getTime() + 24 * HOUR).toISOString()
        : null;
    const complaintId = `complaint-${i}`;
    const ticket = `W-2026-${String(1000 + i).padStart(6, "0")}`;
    const citizenName = citizenNames[(i - 1) % citizenNames.length];
    const citizenPhone = `98${String(40000000 + i * 137).slice(0, 8)}`;

    const complaint: Complaint = {
      id: complaintId,
      ticket_no: ticket,
      ward_id: ward.id,
      category,
      description: descriptions[category],
      citizen_name: citizenName,
      citizen_phone: citizenPhone,
      lat: null,
      lng: null,
      address_text: `${ward.name_ta}, ${APP.panchayat_ta}`,
      status,
      priority: overdue ? 100 : status === "IN_PROGRESS" ? 50 : 0,
      created_at: createdAt,
      due_at: dueAt,
      assigned_to:
        status === "NEW" || status === "REJECTED"
          ? null
          : `staff-ward-${wardNumber}`,
      resolved_at: resolved,
      closed_at: status === "CLOSED" ? resolved : null,
      rejection_reason:
        status === "REJECTED"
          ? "இந்த இடம் வார்டு எல்லைக்கு வெளியே உள்ளது, சம்பந்தப்பட்ட பஞ்சாயத்திற்கு அனுப்பவும்."
          : null,
      archived_at: null,
      is_duplicate_of: null,
      is_spam: false,
    };
    complaints.push(complaint);

    updates.push({
      id: `update-${i}-filed`,
      complaint_id: complaintId,
      actor_id: null,
      action: "filed",
      note: null,
      created_at: createdAt,
    });

    if (status !== "NEW") {
      updates.push({
        id: `update-${i}-status`,
        complaint_id: complaintId,
        actor_id: complaint.assigned_to,
        action:
          status === "ASSIGNED"
            ? "assigned"
            : status === "IN_PROGRESS"
              ? "in_progress"
              : status === "RESOLVED"
                ? "resolved"
                : status === "CLOSED"
                  ? "closed"
                  : "rejected",
        note:
          status === "REJECTED" ? complaint.rejection_reason : "வார்டு குழு நடவடிக்கை எடுத்தது.",
        created_at: new Date(
          new Date(createdAt).getTime() + 6 * HOUR
        ).toISOString(),
      });
    }

    if (resolved) {
      photos.push({
        id: `photo-${i}-proof`,
        complaint_id: complaintId,
        url: proofSvg(ticket),
        kind: "proof",
        uploaded_by: complaint.assigned_to,
        created_at: resolved,
      });
      updates.push({
        id: `update-${i}-proof`,
        complaint_id: complaintId,
        actor_id: complaint.assigned_to,
        action: "proof_added",
        note: null,
        created_at: resolved,
      });
    }

    if (overdue) {
      escalations.push({
        id: `escalation-${i}`,
        complaint_id: complaintId,
        level: ageHours > 72 ? 2 : 1,
        reason:
          ageHours > 72
            ? "SLA + 24 hours exceeded"
            : "SLA deadline exceeded",
        created_at: dueAt,
        acknowledged_at: null,
      });
      notifications.push({
        id: `notification-${i}`,
        user_id: "staff-super",
        complaint_id: complaintId,
        title: "SLA breached",
        body: `${ticket} is past its 48-hour deadline.`,
        read_at: null,
        created_at: dueAt,
      });
    }
  }

  return {
    zones,
    wards,
    staff,
    complaints,
    photos,
    updates,
    escalations,
    notifications,
  };
}

export function getDevStore(): DevStore {
  if (!globalStore[STORE_KEY]) {
    globalStore[STORE_KEY] = createStore();
  }
  return globalStore[STORE_KEY];
}

export function resetDevStore(): DevStore {
  globalStore[STORE_KEY] = createStore();
  return globalStore[STORE_KEY];
}

export function devSession(staff: DevStaff): StaffSession {
  return {
    id: staff.id,
    email: staff.email,
    name: staff.name,
    role: staff.role,
    ward_id: staff.ward_id,
    zone_id: staff.zone_id,
    active: staff.active,
  };
}

export function devFindStaff(email: string, password: string): DevStaff | null {
  const normalized = email.trim().toLowerCase();
  return (
    getDevStore().staff.find(
      (member) =>
        member.email.toLowerCase() === normalized &&
        member.password === password &&
        member.active
    ) ?? null
  );
}

export function devStaffById(id: string): DevStaff | null {
  return getDevStore().staff.find((member) => member.id === id) ?? null;
}

export function devWardById(id: string): Ward | null {
  return getDevStore().wards.find((ward) => ward.id === id) ?? null;
}

export function devZoneById(id: string): Zone | null {
  return getDevStore().zones.find((zone) => zone.id === id) ?? null;
}

export function devWardsForZone(zoneId: string): Ward[] {
  return getDevStore().wards.filter((ward) => ward.zone_id === zoneId);
}

export function devVisibleComplaints(): Complaint[] {
  return getDevStore().complaints.filter(
    (complaint) => !complaint.archived_at && !complaint.is_spam
  );
}

export function devComplaintsForWard(wardId: string): Complaint[] {
  return devVisibleComplaints().filter(
    (complaint) => complaint.ward_id === wardId
  );
}

export function devComplaintsForZone(zoneId: string): Complaint[] {
  const wardIds = new Set(devWardsForZone(zoneId).map((ward) => ward.id));
  return devVisibleComplaints().filter((complaint) =>
    wardIds.has(complaint.ward_id)
  );
}

export function devComplaintById(id: string): Complaint | null {
  return getDevStore().complaints.find((complaint) => complaint.id === id) ?? null;
}

export function devComplaintByTicket(ticket: string): Complaint | null {
  return (
    getDevStore().complaints.find(
      (complaint) => complaint.ticket_no.toUpperCase() === ticket.toUpperCase()
    ) ?? null
  );
}

export function devPhotosFor(
  complaintId: string,
  kind?: "issue" | "proof"
): ComplaintPhoto[] {
  return getDevStore().photos.filter(
    (photo) =>
      photo.complaint_id === complaintId && (!kind || photo.kind === kind)
  );
}

export function devUpdatesFor(complaintId: string): ComplaintUpdate[] {
  return getDevStore()
    .updates.filter((update) => update.complaint_id === complaintId)
    .sort((a, b) => a.created_at.localeCompare(b.created_at));
}

export function devAppendUpdate(
  complaintId: string,
  actorId: string | null,
  action: string,
  note: string | null
): ComplaintUpdate {
  const update: ComplaintUpdate = {
    id: `update-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`,
    complaint_id: complaintId,
    actor_id: actorId,
    action,
    note,
    created_at: new Date().toISOString(),
  };
  getDevStore().updates.push(update);
  return update;
}

export function devCountRecentByPhone(phone: string): number {
  const since = Date.now() - 24 * HOUR;
  return getDevStore().complaints.filter(
    (complaint) =>
      complaint.citizen_phone === phone &&
      new Date(complaint.created_at).getTime() >= since
  ).length;
}

export interface DevFileComplaintInput {
  ward_id: string;
  category: ComplaintCategory;
  description: string;
  citizen_name: string;
  citizen_phone: string;
  lat: number | null;
  lng: number | null;
  address_text: string;
  photo_urls: string[];
}

export function devFileComplaint(
  input: DevFileComplaintInput
):
  | { ok: true; complaint: Complaint }
  | { ok: false; error: "invalidWard" | "rateLimited" } {
  const store = getDevStore();
  const ward = devWardById(input.ward_id);
  if (!ward || !ward.active) return { ok: false, error: "invalidWard" };
  if (devCountRecentByPhone(input.citizen_phone) >= 3) {
    return { ok: false, error: "rateLimited" };
  }

  const now = new Date();
  const ticket_no = devGenerateTicketNo(store, now.getFullYear());

  const complaint: Complaint = {
    id: `complaint-${crypto.randomUUID()}`,
    ticket_no,
    ward_id: ward.id,
    category: input.category,
    description: input.description,
    citizen_name: input.citizen_name,
    citizen_phone: input.citizen_phone,
    lat: input.lat,
    lng: input.lng,
    address_text: input.address_text || `${ward.name_ta}, ${APP.panchayat_ta}`,
    status: "NEW",
    priority: 0,
    created_at: now.toISOString(),
    due_at: new Date(now.getTime() + SLA_HOURS * HOUR).toISOString(),
    assigned_to: null,
    resolved_at: null,
    closed_at: null,
    rejection_reason: null,
    archived_at: null,
    is_duplicate_of: null,
    is_spam: false,
  };
  store.complaints.push(complaint);
  devAppendUpdate(complaint.id, null, "filed", null);

  input.photo_urls.slice(0, 3).forEach((url, index) => {
    store.photos.push({
      id: `photo-${complaint.id}-${index}`,
      complaint_id: complaint.id,
      url,
      kind: "issue",
      uploaded_by: null,
      created_at: now.toISOString(),
    });
  });

  const wardStaff = store.staff.find(
    (member) => member.role === "ward_admin" && member.ward_id === ward.id
  );
  if (wardStaff) {
    store.notifications.push({
      id: `notification-${complaint.id}`,
      user_id: wardStaff.id,
      complaint_id: complaint.id,
      title: "New complaint",
      body: `${complaint.ticket_no} filed in ${ward.name_ta}.`,
      read_at: null,
      created_at: now.toISOString(),
    });
  }

  return { ok: true, complaint };
}

export interface DevStatusInput {
  status: ComplaintStatus;
  note?: string | null;
  rejection_reason?: string | null;
  proof_url?: string | null;
  actor_id: string;
}

export function devSetComplaintStatus(
  complaintId: string,
  input: DevStatusInput
): Complaint | null {
  const complaint = devComplaintById(complaintId);
  if (!complaint) return null;
  const now = new Date().toISOString();

  complaint.status = input.status;
  complaint.assigned_to = complaint.assigned_to ?? input.actor_id;

  if (input.status === "RESOLVED") complaint.resolved_at = now;
  if (input.status === "CLOSED") {
    complaint.resolved_at = complaint.resolved_at ?? now;
    complaint.closed_at = now;
  }
  if (input.status === "REJECTED") {
    complaint.rejection_reason = input.rejection_reason ?? input.note ?? null;
  }
  complaint.priority = input.status === "IN_PROGRESS" ? 50 : complaint.priority;

  if (input.proof_url) {
    getDevStore().photos.push({
      id: `photo-${complaintId}-${Date.now()}`,
      complaint_id: complaintId,
      url: input.proof_url,
      kind: "proof",
      uploaded_by: input.actor_id,
      created_at: now,
    });
    devAppendUpdate(complaintId, input.actor_id, "proof_added", null);
  }

  const action =
    input.status === "ASSIGNED"
      ? "assigned"
      : input.status === "IN_PROGRESS"
        ? "in_progress"
        : input.status === "RESOLVED"
          ? "resolved"
          : input.status === "CLOSED"
            ? "closed"
            : input.status === "REJECTED"
              ? "rejected"
              : "reopened";
  devAppendUpdate(complaintId, input.actor_id, action, input.note ?? null);
  return complaint;
}

export function devAddProofPhoto(
  complaintId: string,
  url: string,
  actorId: string
): ComplaintPhoto {
  const photo: ComplaintPhoto = {
    id: `photo-${complaintId}-${Date.now()}`,
    complaint_id: complaintId,
    url,
    kind: "proof",
    uploaded_by: actorId,
    created_at: new Date().toISOString(),
  };
  getDevStore().photos.push(photo);
  devAppendUpdate(complaintId, actorId, "proof_added", null);
  return photo;
}

export function devStats(complaints: Complaint[]) {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const now = Date.now();
  const open = complaints.filter(
    (complaint) =>
      complaint.status !== "CLOSED" && complaint.status !== "REJECTED"
  );
  const resolvedToday = complaints.filter(
    (complaint) =>
      complaint.resolved_at &&
      new Date(complaint.resolved_at).getTime() >= startOfToday.getTime()
  );
  const resolved = complaints.filter((complaint) => complaint.resolved_at);
  const avgResolutionHours =
    resolved.length === 0
      ? 0
      : resolved.reduce((sum, complaint) => {
          const start = new Date(complaint.created_at).getTime();
          const end = new Date(complaint.resolved_at as string).getTime();
          return sum + (end - start) / HOUR;
        }, 0) / resolved.length;

  return {
    total: complaints.length,
    open: open.length,
    overdue: open.filter(
      (complaint) => new Date(complaint.due_at).getTime() < now
    ).length,
    resolvedToday: resolvedToday.length,
    resolutionRate:
      complaints.length === 0
        ? 0
        : Math.round((resolved.length / complaints.length) * 100),
    avgResolutionHours: Math.round(avgResolutionHours * 10) / 10,
  };
}
