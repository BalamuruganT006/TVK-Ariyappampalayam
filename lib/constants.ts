export const SLA_HOURS = 48;

export const categories = [
  "garbage",
  "water",
  "street_light",
  "road",
  "drainage",
  "electricity",
  "other",
] as const;

export type ComplaintCategory = (typeof categories)[number];

export const complaintStatuses = [
  "NEW",
  "ASSIGNED",
  "IN_PROGRESS",
  "RESOLVED",
  "CLOSED",
  "REJECTED",
] as const;

export type ComplaintStatus = (typeof complaintStatuses)[number];

export const userRoles = [
  "public",
  "ward_admin",
  "zonal_admin",
  "super_admin",
] as const;
export type UserRole = (typeof userRoles)[number];

export const staffRoles = [
  "ward_admin",
  "zonal_admin",
  "super_admin",
] as const;
export type StaffRole = (typeof staffRoles)[number];

export const staffRoleLabels: Record<StaffRole, { ta: string; en: string }> = {
  ward_admin: { ta: "வார்டு நிர்வாகி", en: "Ward admin" },
  zonal_admin: { ta: "மண்டல நிர்வாகி", en: "Zonal admin" },
  super_admin: { ta: "முதன்மை நிர்வாகி", en: "Super admin" },
};

export const STAFF_LOGIN_PATH = "/staff-login";
export const WARD_HOME = "/admin/dashboard";
export const ZONAL_HOME = "/zonal/dashboard";
export const SUPER_HOME = "/superadmin/dashboard";

export function staffHomePath(role: StaffRole | UserRole | string): string {
  if (role === "zonal_admin") return ZONAL_HOME;
  if (role === "super_admin") return SUPER_HOME;
  if (role === "ward_admin") return WARD_HOME;
  return "/";
}

export const MAX_PHOTOS = 3;
export const MAX_PHOTO_MB = 2;
export const MAX_DESCRIPTION_LEN = 2000;
export const MIN_DESCRIPTION_LEN = 15;
export const COMPLAINTS_PER_PHONE_PER_24H = 3;
export const OTP_REQUESTS_PER_PHONE_PER_HOUR = 5;
export const OTP_RESEND_SECONDS = 60;

export const COMPLAINT_BUCKET =
  process.env.NEXT_PUBLIC_TVK_BUCKET?.trim() ||
  process.env.NEXT_PUBLIC_SUPABASE_BUCKET?.trim() ||
  "complaint-photos";

export { seedWards, seedZones, seedStaff, APP } from "@/lib/seed";
