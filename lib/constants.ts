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

export const userRoles = ["public", "ward_admin", "super_admin"] as const;
export type UserRole = (typeof userRoles)[number];

export const MAX_PHOTOS = 3;
export const MAX_PHOTO_MB = 2;
export const MAX_DESCRIPTION_LEN = 2000;
export const MIN_DESCRIPTION_LEN = 15;
export const COMPLAINTS_PER_PHONE_PER_24H = 3;
export const OTP_REQUESTS_PER_PHONE_PER_HOUR = 5;
export const OTP_RESEND_SECONDS = 60;

export const seedWards = [
  {
    ward_number: 1,
    name_ta: "அரிசிபாளையம்",
    name_en: "Arisipalayam",
    district: "Salem",
  },
] as const;