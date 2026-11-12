import { z } from "zod";
import { categories, complaintStatuses } from "@/lib/constants";

export const phoneSchema = z
  .string()
  .trim()
  .regex(/^[6-9]\d{9}$/, "phoneInvalid")
  .max(10);

export const descriptionSchema = z
  .string()
  .trim()
  .min(15, "descriptionTooShort")
  .max(2000, "descriptionTooLong");

export const complaintDraftSchema = z.object({
  name: z.string().trim().min(1, "name").max(100),
  phone: phoneSchema,
  ward_id: z.string().trim().min(1, "wardRequired").max(64),
  category: z.enum(categories, { message: "categoryRequired" }),
  description: descriptionSchema,
  lat: z.number().min(-90).max(90).nullable(),
  lng: z.number().min(-180).max(180).nullable(),
  address_text: z.string().trim().max(300).optional().default(""),
});

export type ComplaintDraft = z.infer<typeof complaintDraftSchema>;

export const trackByTicketSchema = z.object({
  ticket_no: z.string().trim().regex(/^W-\d{4}-\d{6}$/, "invalidTicket"),
});

export const trackByPhoneSchema = z.object({
  phone: phoneSchema,
});

export const staffLoginSchema = z.object({
  email: z.string().trim().toLowerCase().email("invalidEmail").max(160),
  password: z.string().min(6, "passwordTooShort").max(128),
});

export const optionalPhoneSchema = z
  .string()
  .trim()
  .transform((value) => (value === "" ? null : value))
  .nullable()
  .refine((value) => value == null || /^[6-9]\d{9}$/.test(value), {
    message: "phoneInvalid",
  });

export const wardUpsertSchema = z.object({
  id: z.string().uuid().optional(),
  ward_number: z.coerce.number().int().min(1).max(999),
  name_ta: z.string().trim().min(1, "nameRequired").max(120),
  name_en: z.string().trim().min(1, "nameRequired").max(120),
  district: z.string().trim().min(1, "districtRequired").max(120),
  zone_id: z.string().uuid().nullable().optional(),
  incharge_name: z.string().trim().max(120).nullable().optional(),
  incharge_phone: optionalPhoneSchema.optional(),
  secretary2_name: z.string().trim().max(120).nullable().optional(),
  secretary2_phone: optionalPhoneSchema.optional(),
  active: z.boolean().optional().default(true),
});

export const zoneUpsertSchema = z.object({
  id: z.string().uuid().optional(),
  name_ta: z.string().trim().min(1, "nameRequired").max(120),
  name_en: z.string().trim().min(1, "nameRequired").max(120),
  incharge_name: z.string().trim().max(120).nullable().optional(),
  incharge_phone: optionalPhoneSchema.optional(),
  ward_ids: z.array(z.string().uuid()).max(2, "zoneWardLimit").default([]),
  active: z.boolean().optional().default(true),
});

export const statusUpdateSchema = z.object({
  complaint_id: z.string().min(1),
  status: z.enum(complaintStatuses),
  note: z.string().trim().max(1000).optional().default(""),
  rejection_reason: z.string().trim().max(1000).optional().default(""),
});

export function normalizePhone(raw: string) {
  let digits = raw.replace(/[^\d+]/g, "");
  if (digits.startsWith("+91")) digits = digits.slice(3);
  if (digits.startsWith("91") && digits.length === 12) digits = digits.slice(2);
  return digits;
}
