import type {
  ComplaintCategory,
  ComplaintStatus,
  StaffRole,
  UserRole,
} from "@/lib/constants";

export interface Zone {
  id: string;
  name_ta: string;
  name_en: string;
  incharge_name: string | null;
  incharge_phone: string | null;
  active: boolean;
}

export interface ZoneWard {
  zone_id: string;
  ward_id: string;
}

export interface Ward {
  id: string;
  ward_number: number;
  name_ta: string;
  name_en: string;
  district: string;
  zone_id: string | null;
  incharge_name: string | null;
  incharge_phone: string | null;
  secretary2_name: string | null;
  secretary2_phone: string | null;
  active: boolean;
}

export interface Complaint {
  id: string;
  ticket_no: string;
  ward_id: string;
  category: ComplaintCategory;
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
  assigned_to: string | null;
  resolved_at: string | null;
  closed_at: string | null;
  rejection_reason: string | null;
  archived_at?: string | null;
  is_duplicate_of?: string | null;
  is_spam?: boolean;
}

export interface ComplaintPhoto {
  id: string;
  complaint_id: string;
  url: string;
  kind: "issue" | "proof";
  uploaded_by: string | null;
  created_at: string;
}

export interface ComplaintUpdate {
  id: string;
  complaint_id: string;
  actor_id: string | null;
  action: string;
  note: string | null;
  created_at: string;
}

export interface TrackResult {
  ticket_no: string;
  category: ComplaintCategory;
  ward_number: number;
  ward_name_ta: string;
  status: ComplaintStatus;
  description: string;
  created_at: string;
  due_at: string;
  staff_name: string | null;
  updates: Pick<ComplaintUpdate, "action" | "note" | "created_at">[];
  proof_photos: string[];
}

export interface UserRow {
  id: string;
  email: string;
  phone: string | null;
  name: string | null;
  role: UserRole;
  ward_id: string | null;
  zone_id: string | null;
  active: boolean;
}

export interface StaffSession {
  id: string;
  email: string;
  name: string;
  role: StaffRole;
  ward_id: string | null;
  zone_id: string | null;
  active: boolean;
}
